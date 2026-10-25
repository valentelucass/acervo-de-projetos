"""Nomes legíveis e retenção limitada das bibliotecas de vídeo."""

from __future__ import annotations

import json
from pathlib import Path
import shutil

from .source import slug


MAX_LIBRARIES = 5
RESERVED_DIRECTORIES = {"demonstracao"}


def cache_folder(source: dict) -> str:
    return source.get("cache_folder", source["folder"])


def titled_folder(source: dict) -> str:
    """Título sanitizado mais identificador imutável, para evitar colisões."""
    if source["type"] != "youtube" or not source.get("title"):
        return source["folder"]
    return f"{slug(source['title'])}-{source['id']}"


def _cached_title(base: Path, source: dict) -> str | None:
    if source["type"] != "youtube":
        return None
    index = base / "_cache" / cache_folder(source) / "source.json"
    try:
        data = json.loads(index.read_text(encoding="utf-8"))
        if data.get("id") == source["id"] and isinstance(data.get("title"), str) and data["title"].strip():
            return data["title"]
    except (OSError, ValueError, TypeError):
        pass
    return None


def output_folder(base: Path, source: dict) -> str:
    """Reutiliza uma biblioteca existente ou prepara o nome de uma nova."""
    if source["type"] != "youtube":
        return source["folder"]
    title = _cached_title(base, source)
    if title:
        source["title"] = title
        expected = f"{slug(title)}-{source['id']}"
        if (base / expected).is_dir():
            return expected
    suffix = "-" + source["id"]
    candidates = [path for path in base.iterdir() if path.is_dir() and not path.is_symlink()
                  and not path.name.startswith("_") and path.name.endswith(suffix)] if base.is_dir() else []
    if candidates:
        return max(candidates, key=lambda path: path.stat().st_mtime_ns).name
    return f"{slug(title)}-{source['id']}" if title else source["folder"]


def rename_library(library: Path, source: dict) -> Path:
    """Renomeia uma biblioteca nova depois que o título foi confirmado."""
    target = library.parent / titled_folder(source)
    if target == library or target.exists():
        return library
    library.rename(target)
    return target


def _manifest_data(library: Path) -> tuple[int, dict] | None:
    manifests = [path for path in library.glob("*/manifest.json") if path.is_file()]
    if not manifests:
        return None
    newest = max(manifests, key=lambda path: path.stat().st_mtime_ns)
    try:
        return newest.stat().st_mtime_ns, json.loads(newest.read_text(encoding="utf-8"))
    except (OSError, ValueError, TypeError):
        return newest.stat().st_mtime_ns, {}


def prune_libraries(base: Path, *, protected: Path | None = None, limit: int = MAX_LIBRARIES) -> list[str]:
    """Mantém as bibliotecas mais recentes e remove imagens e cache das antigas."""
    if limit < 1 or not base.is_dir():
        return []
    resolved_base = base.resolve()
    protected = protected.resolve() if protected else None
    libraries = []
    for path in base.iterdir():
        if not path.is_dir() or path.is_symlink() or path.name.startswith("_") or path.name in RESERVED_DIRECTORIES:
            continue
        item = _manifest_data(path)
        if item:
            libraries.append((item[0], path, item[1]))
    libraries.sort(key=lambda item: item[0], reverse=True)
    retained = libraries[:limit]
    removed = []
    retained_ids = {item[2].get("source", {}).get("id") for item in retained}
    for _, library, manifest in libraries[limit:]:
        resolved = library.resolve()
        if protected and resolved == protected:
            continue
        if resolved.parent != resolved_base:
            continue
        source = manifest.get("source", {})
        identifier = source.get("id")
        shutil.rmtree(resolved)
        removed.append(library.name)
        if source.get("type") == "youtube" and identifier not in retained_ids:
            cache = base / "_cache" / source.get("cache_folder", f"youtube-{identifier}")
            if cache.is_dir() and not cache.is_symlink() and cache.resolve().parent == (base / "_cache").resolve():
                shutil.rmtree(cache.resolve())
    return removed
