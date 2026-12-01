"""Validação de entrada, download individual e cache verificado."""

from __future__ import annotations

import hashlib
import json
import logging
from pathlib import Path
import re
import unicodedata
from urllib.parse import parse_qs, urlsplit
import uuid

from .common import Progress, SceneBankError, atomic_json, clean_message


def slug(value: str) -> str:
    value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode()
    value = re.sub(r"[^A-Za-z0-9_-]+", "-", value).strip("-_")[:60]
    if not value or re.fullmatch(r"(?i)(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])", value):
        value = "video-" + value
    return value


def parse_source(value: str) -> dict:
    value = value.strip()
    if not value:
        raise SceneBankError("Informe um link individual do YouTube ou um arquivo de vídeo local.")
    path = Path(value).expanduser()
    if path.is_file():
        path = path.resolve()
        if path.stat().st_size == 0:
            raise SceneBankError("O arquivo local está vazio.")
        identity = hashlib.sha256(str(path).encode("utf-8")).hexdigest()[:12]
        return {"type": "local", "id": identity, "title": path.stem,
                "channel": None, "url": None, "path": str(path),
                "folder": f"{slug(path.stem)}-{identity}", "cache_folder": None}
    if value.startswith(("www.youtube.com/", "youtube.com/", "youtu.be/", "m.youtube.com/")):
        value = "https://" + value
    try:
        parsed = urlsplit(value)
        if parsed.scheme not in ("https", "http"):
            raise ValueError("não é um link HTTP")
        if parsed.username or parsed.password or parsed.port not in (None, 80, 443):
            raise ValueError("credenciais e portas personalizadas não são aceitas")
        host = (parsed.hostname or "").lower()
        parts = parsed.path.strip("/").split("/")
        video_id = None
        if host == "youtu.be" and len(parts) == 1:
            video_id = parts[0]
        elif host in ("youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"):
            if parts == ["watch"]:
                ids = parse_qs(parsed.query).get("v", [])
                video_id = ids[0] if len(ids) == 1 else None
            elif len(parts) == 2 and parts[0] in ("shorts", "embed", "live", "v"):
                video_id = parts[1]
        elif host in ("youtube-nocookie.com", "www.youtube-nocookie.com") and len(parts) == 2 and parts[0] == "embed":
            video_id = parts[1]
        if not video_id or not re.fullmatch(r"[A-Za-z0-9_-]{11}", video_id):
            raise ValueError("use um link de vídeo individual; canais e playlists não são aceitos")
    except ValueError as exc:
        raise SceneBankError(f"Entrada inválida ou arquivo inexistente: {exc}.") from exc
    # Descarta parâmetros de playlist, início/fim, rastreamento e quaisquer credenciais.
    return {"type": "youtube", "id": video_id, "title": None, "channel": None,
            "url": f"https://www.youtube.com/watch?v={video_id}", "path": None,
            "folder": f"youtube-{video_id}", "cache_folder": f"youtube-{video_id}"}


def fingerprint(path: Path, logger: logging.Logger | None = None) -> dict:
    before = path.stat()
    digest = hashlib.sha256()
    progress = Progress(logger, "Identificação da origem (bytes)") if logger else None
    read = 0
    with path.open("rb") as stream:
        while block := stream.read(4 * 1024 * 1024):
            digest.update(block)
            read += len(block)
            if progress:
                progress.update(read, before.st_size)
    after = path.stat()
    if (before.st_size, before.st_mtime_ns) != (after.st_size, after.st_mtime_ns):
        raise SceneBankError("A origem mudou durante a leitura; execute novamente com um arquivo estável.")
    return {"sha256": digest.hexdigest(), "size_bytes": after.st_size,
            "mtime_ns": after.st_mtime_ns}


class DownloadLogger:
    def __init__(self, logger: logging.Logger):
        self.logger = logger

    def debug(self, message):
        self.logger.debug("yt-dlp: %s", clean_message(message))

    def info(self, message):
        self.logger.info("yt-dlp: %s", clean_message(message))

    def warning(self, message):
        self.logger.warning("yt-dlp: %s", clean_message(message))

    def error(self, message):
        self.logger.error("yt-dlp: %s", clean_message(message))


def obtain_source(source: dict, base: Path, env: dict, logger: logging.Logger) -> Path:
    if source["type"] == "local":
        path = Path(source["path"])
        source["fingerprint"] = fingerprint(path, logger)
        source["cache_reused"] = False
        return path
    cache = base / "_cache" / source["cache_folder"]
    index = cache / "source.json"
    if index.is_file():
        try:
            saved = json.loads(index.read_text(encoding="utf-8"))
            path = (cache / saved["file"]).resolve()
            if not path.is_relative_to(cache.resolve()) or saved["id"] != source["id"]:
                raise ValueError("referência de cache inválida")
            actual = fingerprint(path, logger)
            if actual["sha256"] != saved["fingerprint"]["sha256"]:
                raise ValueError("conteúdo do cache alterado")
            source.update({key: saved.get(key) for key in ("title", "channel", "download_metadata")})
            source.update(path=str(path), fingerprint=actual, cache_reused=True,
                          cache_metadata_path=str(index.resolve()))
            logger.info("Origem reutilizada do cache; a integridade temporal será verificada novamente.")
            return path
        except (OSError, ValueError, KeyError, TypeError) as exc:
            logger.warning("Cache não reutilizado: %s", exc)
    errors = env["errors_youtube"]
    if errors:
        raise SceneBankError(" ".join(errors) + " A entrada por arquivo local continua disponível.")
    import yt_dlp

    # Cada tentativa possui sua própria pasta: não conflita com cache anterior/incompleto.
    download_dir = cache / ("download-" + uuid.uuid4().hex[:12])
    download_dir.mkdir(parents=True)
    progress = Progress(logger, "Download (bytes)")

    def hook(status):
        if status["status"] == "downloading":
            progress.update(status.get("downloaded_bytes", 0),
                            status.get("total_bytes") or status.get("total_bytes_estimate"))

    def finite_only(info, *, incomplete=False):
        if info.get("is_live") or info.get("live_status") in ("is_live", "is_upcoming", "post_live"):
            return "Transmissão ao vivo ou ainda não finalizada; aguarde um vídeo finito publicado."
        return None

    options = {
        "noplaylist": True, "playlist_items": "1", "quiet": True, "no_warnings": False,
        "logger": DownloadLogger(logger), "progress_hooks": [hook],
        "outtmpl": str(download_dir).replace("%", "%%") + "/video.%(ext)s",
        "format": "bv[height<=1080][ext=mp4][vcodec^=avc1]+ba[ext=m4a]/b[height<=1080][ext=mp4]/bv[height<=1080]+ba/b[height<=1080]/bv[height<=1080]",
        "merge_output_format": "mkv", "ffmpeg_location": str(Path(env["executables"]["ffmpeg"]["path"]).parent),
        "js_runtimes": env["js_runtimes"], "remote_components": set(),
        "cachedir": str(cache / "yt-dlp-cache"), "socket_timeout": 30, "retries": 3,
        "fragment_retries": 3, "skip_unavailable_fragments": False,
        "overwrites": False, "match_filter": finite_only,
        # API Python não lê configurações CLI, cookies ou perfis do navegador.
    }
    try:
        with yt_dlp.YoutubeDL(options) as downloader:
            info = downloader.extract_info(source["url"], download=False)
            if not info or info.get("_type", "video") not in ("video",) or info.get("id") != source["id"]:
                raise SceneBankError("A URL não resolveu para o vídeo individual solicitado.")
            reason = finite_only(info)
            if reason:
                raise SceneBankError(reason)
            if not info.get("duration") or info["duration"] <= 0:
                raise SceneBankError("Não foi possível confirmar que o vídeo possui duração finita.")
            result = downloader.process_ie_result(info, download=True)
        candidates = [path for path in download_dir.glob("video.*")
                      if path.suffix.lower() in (".mp4", ".mkv", ".webm", ".mov")]
        if len(candidates) != 1 or not candidates[0].stat().st_size:
            raise SceneBankError("Download não produziu uma única origem final utilizável.")
        path = candidates[0].resolve()
        actual = fingerprint(path, logger)
        metadata = {key: result.get(key) for key in
                    ("duration", "upload_date", "timestamp", "live_status", "format_id", "ext")}
        saved = {"id": source["id"], "url": source["url"], "title": result.get("title"),
                 "channel": result.get("channel") or result.get("uploader"),
                 "file": path.relative_to(cache.resolve()).as_posix(),
                 "fingerprint": actual, "download_metadata": metadata}
        atomic_json(index, saved)
        source.update(title=saved["title"], channel=saved["channel"], path=str(path),
                      fingerprint=actual, download_metadata=metadata, cache_reused=False,
                      cache_metadata_path=str(index.resolve()))
        return path
    except yt_dlp.utils.DownloadError as exc:
        raise SceneBankError(f"Não foi possível obter o vídeo: {clean_message(exc)} "
                             "Você pode processar um arquivo local disponível.") from exc
