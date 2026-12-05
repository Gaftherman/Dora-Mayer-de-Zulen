"""Generate responsive institutional photos. Install Pillow with AVIF/WebP support."""
import argparse
import hashlib
import json
from pathlib import Path

from PIL import Image, ImageOps

def prepare(source, destination):
    destination.mkdir(parents=True, exist_ok=True)
    variants = []
    with Image.open(source) as original:
        image = ImageOps.exif_transpose(original).convert("RGB")
        for width in (480, 768, 1280, 1920):
            if width > image.width:
                continue
            scaled = image.resize((width, round(image.height * width / image.width)), Image.Resampling.LANCZOS)
            for extension, quality in (("webp", 72), ("avif", 55)):
                target = destination / f"{source.stem}-{width}.{extension}"
                scaled.save(target, quality=quality)
                variants.append(dict(file=target.name, width=width, height=scaled.height,
                                     bytes=target.stat().st_size, sha256=hashlib.sha256(target.read_bytes()).hexdigest()))
    return variants

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    print(json.dumps(prepare(args.source, args.destination), indent=2))
