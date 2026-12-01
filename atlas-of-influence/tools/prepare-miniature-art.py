"""Validate an unchanged generated PNG and describe its six transparent frames.

Optional authoring tool: Pillow reads alpha for bounds; it does not paint, resize,
remove backgrounds or otherwise edit the generated image. Runtime uses the PNG
and JSON prepared here, without Python or image generation.
"""
from __future__ import annotations

import hashlib
import json
import shutil
import argparse
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "assets/art/miniatures"
PUBLIC = ROOT / "frontend/public/art"
NAMES = ["tree", "mountain", "houses", "towers", "industry", "ship"]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--version", choices=["v1", "v2"], default="v2")
    args = parser.parse_args()
    image_path = ART / f"miniature-world-{args.version}.png"
    with Image.open(image_path) as image:
        if image.mode != "RGBA" or image.width % 3 or image.height % 2:
            raise SystemExit("Expected an RGBA atlas on an exact 3x2 grid.")
        alpha = image.getchannel("A")
        histogram = alpha.histogram()
        total = image.width * image.height
        if histogram[0] < total * .4 or sum(histogram[240:]) < total * .08:
            raise SystemExit("Atlas must have substantial empty alpha and opaque artwork.")
        width, height = image.width // 3, image.height // 2
        # V2 was composed with an elongated warehouse. Its empty gutter sits
        # farther right, so describe that unchanged layout instead of cutting it.
        windows = [(index % 3 * width, index // 3 * height,
                    (index % 3 + 1) * width, (index // 3 + 1) * height)
                   for index in range(6)]
        if args.version == "v2":
            divider = round(image.width * 35 / 48)
            windows[4] = (width, height, divider, image.height)
            windows[5] = (divider, height, image.width, image.height)
        sprites = {}
        for index, name in enumerate(NAMES):
            left, top, right, bottom = windows[index]
            # Ignore almost invisible contact-shadow fringe when choosing frames.
            # This changes only texture coordinates; original PNG bytes are kept.
            cell = alpha.crop((left, top, right, bottom))
            bounds = cell.point(lambda value: 255 if value > 24 else 0).getbbox()
            if not bounds:
                raise SystemExit(f"Missing artwork: {name}")
            x1, y1, x2, y2 = bounds
            if min(x1, y1, right - left - x2, bottom - top - y2) < 3:
                raise SystemExit(f"Artwork touches its frame boundary: {name}")
            padding = 3
            sprites[name] = {"x": left + x1 - padding, "y": top + y1 - padding,
                             "width": x2 - x1 + padding * 2,
                             "height": y2 - y1 + padding * 2,
                             "anchor": [.5, .9]}
        metadata = {"schemaVersion": 1, "image": image_path.name,
                    "width": image.width, "height": image.height, "sprites": sprites,
                    "sha256": hashlib.sha256(image_path.read_bytes()).hexdigest(),
                    "credit": "Original Atlas of Influence artwork, generated with image_gen",
                    "alpha": {"transparentPixels": histogram[0], "totalPixels": total,
                              "opaquePixelsAtLeast240": sum(histogram[240:])},
                    "transform": "Unchanged PNG; alpha frame bounds within six separated object windows",
                    "frameWindows": dict(zip(NAMES, windows))}
    destination = ART / f"miniature-world-{args.version}.json"
    destination.write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    PUBLIC.mkdir(parents=True, exist_ok=True)
    cloud = ART / "cloud-v1.png"
    with Image.open(cloud) as cloud_image:
        if cloud_image.mode != "RGBA" or cloud_image.getchannel("A").histogram()[0] == 0:
            raise SystemExit("Cloud art must include actual transparent alpha.")
    for source in [image_path, destination, cloud]:
        shutil.copyfile(source, PUBLIC / source.name)
    print(json.dumps({"image": metadata["image"], "dimensions": [metadata["width"], metadata["height"]],
                      "frames": list(sprites), "alpha": metadata["alpha"], "sha256": metadata["sha256"]}))


if __name__ == "__main__":
    main()
