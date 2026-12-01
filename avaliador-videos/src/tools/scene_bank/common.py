"""Utilidades de arquivos, diagnóstico e execução sem shell."""

from __future__ import annotations

import importlib
import importlib.metadata
import json
import logging
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[3]
PACKAGES = {
    "scenedetect": "scenedetect", "opencv-python": "cv2", "numpy": "numpy",
    "Pillow": "PIL.Image", "packaging": "packaging", "yt-dlp": "yt_dlp", "yt-dlp-ejs": "yt_dlp_ejs",
}


class SceneBankError(Exception):
    """Erro operacional cuja mensagem pode ser apresentada ao usuário."""


def executable(name: str) -> str | None:
    suffix = ".exe" if os.name == "nt" else ""
    # Instalação portátil desta ferramenta; não procura em outros aplicativos.
    for directory in (ROOT / "temp" / "scene-bank-runtime" / "bin", Path(sys.executable).parent):
        candidate = directory / (name + suffix)
        if candidate.is_file():
            return str(candidate)
    return shutil.which(name)


def subprocess_options() -> dict:
    return {"creationflags": subprocess.CREATE_NO_WINDOW} if os.name == "nt" else {}


def command(args: list[str], timeout: float = 30) -> subprocess.CompletedProcess:
    return subprocess.run(args, capture_output=True, text=True, encoding="utf-8",
                          errors="replace", timeout=timeout, **subprocess_options())


def clean_message(value: object) -> str:
    text = re.sub(r"\x1b\[[0-9;]*[A-Za-z]", "", str(value))
    # Mensagens do downloader podem incluir URLs temporárias assinadas.
    text = re.sub(r"https?://[^\s\]\)<>]+", "[URL omitida]", text)
    return re.sub(r"[\x00-\x08\x0b-\x1f\x7f]", "", text)


class SafeFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        return clean_message(super().format(record))


def make_logger(run_dir: Path) -> logging.Logger:
    logger = logging.getLogger(f"scene_bank.{run_dir.name}")
    logger.setLevel(logging.DEBUG)
    logger.propagate = False
    file_handler = logging.FileHandler(run_dir / "processamento.log", encoding="utf-8")
    file_handler.setFormatter(SafeFormatter("%(asctime)s %(levelname)s %(message)s"))
    terminal = logging.StreamHandler()
    terminal.setLevel(logging.INFO)
    terminal.setFormatter(SafeFormatter("%(message)s"))
    logger.handlers = [file_handler, terminal]
    return logger


def atomic_json(path: Path, data: dict) -> None:
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False)
                         + "\n", encoding="utf-8")
    temporary.replace(path)


def timecode(seconds: float) -> str:
    milliseconds = round(seconds * 1000)
    hours, milliseconds = divmod(milliseconds, 3_600_000)
    minutes, milliseconds = divmod(milliseconds, 60_000)
    secs, milliseconds = divmod(milliseconds, 1000)
    return f"{hours:02}:{minutes:02}:{secs:02}.{milliseconds:03}"


class Progress:
    def __init__(self, logger: logging.Logger, label: str):
        self.logger, self.label, self.last = logger, label, 0.0

    def update(self, count: int, total: int | None = None, *, final: bool = False):
        now = time.monotonic()
        if final or now - self.last >= 5:
            suffix = f"/{total} ({100 * count / total:.1f}%)" if total else ""
            self.logger.info("%s: %s%s", self.label, count, suffix)
            self.last = now


def environment() -> dict:
    report = {"python": sys.version.split()[0], "python_path": sys.executable,
              "virtualenv": sys.prefix != sys.base_prefix, "packages": {},
              "executables": {}, "errors_local": [], "errors_youtube": [],
              "js_runtimes": {}}
    if sys.version_info < (3, 11):
        report["errors_local"].append("Use Python 3.11 ou superior (testado com 3.12).")
    for distribution, module in PACKAGES.items():
        try:
            version = importlib.metadata.version(distribution)
            importlib.import_module(module)
            report["packages"][distribution] = version
        except Exception as exc:
            report["packages"][distribution] = None
            target = "errors_youtube" if distribution.startswith("yt-") else "errors_local"
            report[target].append(f"Dependência {distribution} ausente ou inválida: {clean_message(exc)}")
    version = report["packages"].get("scenedetect")
    if version and not version.startswith("0.7."):
        report["errors_local"].append("Esta integração requer PySceneDetect >=0.7,<0.8; reinstale requirements.txt.")
    for name in ("ffmpeg", "ffprobe", "deno", "node"):
        path = executable(name)
        details = {"path": path, "version": None}
        if path:
            try:
                result = command([path, "-version" if name.startswith("ff") else "--version"])
                if result.returncode:
                    raise SceneBankError("o executável retornou erro")
                details["version"] = result.stdout.strip().splitlines()[0]
            except Exception as exc:
                details["error"] = clean_message(exc)
        report["executables"][name] = details
        if name in ("ffmpeg", "ffprobe") and not details["version"]:
            report["errors_local"].append(f"Executável {name} ausente ou inválido; veja o README de instalação.")
    for name, minimum in (("deno", (2, 6, 6)), ("node", (22, 0, 0))):
        info = report["executables"][name]
        match = re.search(r"(\d+)\.(\d+)\.(\d+)", info["version"] or "")
        if match and tuple(map(int, match.groups())) >= minimum:
            report["js_runtimes"][name] = {"path": info["path"]}
            break
    if not report["js_runtimes"]:
        report["errors_youtube"].append("YouTube requer Deno >=2.6.6 ou Node >=22; reinstale requirements.txt para obter Deno.")
    if all(report["packages"].get(name) for name in ("yt-dlp", "yt-dlp-ejs", "packaging")):
        from packaging.requirements import Requirement
        for value in importlib.metadata.requires("yt-dlp") or []:
            requirement = Requirement(value)
            if requirement.name == "yt-dlp-ejs" and report["packages"]["yt-dlp-ejs"] not in requirement.specifier:
                report["errors_youtube"].append("yt-dlp-ejs incompatível com o yt-dlp instalado; atualize ambos juntos.")
    return report
