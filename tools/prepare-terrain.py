"""Prepare a cartographic relief map with bounded, progressive texture detail.

Optional asset-authoring step: Python + Pillow 12.3.0. The game/build uses the
prepared JPEGs and does not require Python. No creative image generation occurs.
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import shutil
import urllib.request
import zipfile
from pathlib import Path

from PIL import Image, ImageEnhance, __version__ as pillow_version


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / ".local/asset-sources/ne2-50m-lc-sr-w.zip"
SOURCE_URL = "https://naturalearth.s3.amazonaws.com/50m_raster/NE2_50M_LC_SR_W.zip"
SOURCE_SHA256 = "b365dd3b7be9b0db171f14f764e09f81a00d8bf9f294392258d2b044e5815353"
TIFF_NAME = "NE2_50M_LC_SR_W.tif"
OUTPUT = ROOT / "assets/maps/terrain"
PUBLIC = ROOT / "frontend/public/maps/terrain"


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def prepare(download: bool) -> None:
    if not SOURCE.exists():
        if not download:
            raise SystemExit("Missing Natural Earth source; rerun with --download to obtain the pinned archive.")
        SOURCE.parent.mkdir(parents=True, exist_ok=True)
        partial = SOURCE.with_suffix(".zip.partial")
        urllib.request.urlretrieve(SOURCE_URL, partial)
        if digest(partial) != SOURCE_SHA256:
            raise SystemExit("Natural Earth download checksum mismatch; partial file preserved.")
        partial.replace(SOURCE)
    if digest(SOURCE) != SOURCE_SHA256:
        raise SystemExit("Natural Earth source checksum mismatch; review provenance before changing it.")

    Image.MAX_IMAGE_PIXELS = 70_000_000
    OUTPUT.mkdir(parents=True, exist_ok=True)
    (OUTPUT / "tiles").mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(SOURCE) as archive, Image.open(io.BytesIO(archive.read(TIFF_NAME))) as source_image:
        if archive.read("NE2_50M_LC_SR_W.VERSION.txt").decode().strip() != "2.0.0":
            raise SystemExit("Unexpected Natural Earth archive version.")
        if source_image.size != (10800, 5400) or source_image.mode != "RGB":
            raise SystemExit("Unexpected Natural Earth image dimensions or color mode.")
        # A uniform cartographic color grade keeps the original relief and position
        # intact while giving the game a muted, illustrated atlas appearance.
        original = ImageEnhance.Brightness(ImageEnhance.Color(
            ImageEnhance.Contrast(source_image).enhance(1.16)).enhance(.88)).enhance(.92)
        original.load()
        base_file = OUTPUT / "base-map.jpg"
        with original.resize((2048, 1024), Image.Resampling.LANCZOS) as base:
            base.save(base_file, quality=92, subsampling=0, optimize=True)

        tiles = []
        # Twelve columns and six rows cover the full world without stretching.
        # 900 px = 30 degrees at the source's 30 pixels per degree.
        for row in range(6):
            north = 90 - row * 30
            for column in range(12):
                west = -180 + column * 30
                tile_id = f"r{row}-c{column}"
                relative = f"tiles/{tile_id}.jpg"
                destination = OUTPUT / relative
                with original.crop((column * 900, row * 900,
                                    (column + 1) * 900, (row + 1) * 900)) as tile:
                    tile.save(destination, quality=92, subsampling=0, optimize=True)
                tiles.append({"id": tile_id, "file": relative,
                              "bounds": [west, north - 30, west + 30, north],
                              "width": 900, "height": 900,
                              "sha256": digest(destination)})
        original.close()

    metadata = {
        "schemaVersion": 1, "projection": "equirectangular",
        "credit": "Made with Natural Earth; Natural Earth II, Tom Patterson",
        "sourceVersion": "Natural Earth II 2.0.0", "sourceUrl": SOURCE_URL,
        "sourceSha256": SOURCE_SHA256, "preparedWith": f"Pillow {pillow_version}",
        "colorGrade": {"contrast": 1.16, "saturation": .88, "brightness": .92},
        "base": {"file": "base-map.jpg", "bounds": [-180, -90, 180, 90],
                 "width": 2048, "height": 1024, "sha256": digest(base_file)},
        "detail": {"minZoom": 2, "maxResidentTiles": 8, "tiles": tiles},
    }
    (OUTPUT / "terrain.json").write_text(
        json.dumps(metadata, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    # Publish prepared resources only. The 10800px authoring input is never loaded
    # into the game or uploaded to the graphics device.
    shutil.copytree(OUTPUT, PUBLIC, dirs_exist_ok=True)
    # Remove only the two obsolete generated base files from the previous style.
    for obsolete in (OUTPUT / "blue-marble.jpg", PUBLIC / "blue-marble.jpg"):
        if obsolete.exists():
            obsolete.unlink()
    print(json.dumps({"base": [2048, 1024], "detailTiles": len(tiles),
                      "tileSize": [900, 900], "sourceSha256": SOURCE_SHA256,
                      "preparedBytes": sum(p.stat().st_size for p in OUTPUT.rglob("*") if p.is_file())}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--download", action="store_true", help="Download missing pinned NASA source")
    prepare(parser.parse_args().download)
