"""Derive every logo asset the site uses from design/logo-source.png.

The source is an opaque RGB image on a white background. This script keys the
white out to transparency, trims to the mark, and writes:

  public/logo.png         header mark, light theme
  public/logo-dark.png    header mark, dark theme (slate lifted to light grey)
  public/favicon.svg      tab icon, switches with the OS colour scheme
  public/pwa-192x192.png  install icons on the pearl canvas colour,
  public/pwa-512x512.png  padded for the maskable safe zone
"""

import base64
import io
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "design" / "logo-source.png"
PUBLIC = ROOT / "public"

PEARL = (247, 245, 242)
SLATE_LIGHT = (201, 196, 187)  # --line-strong in light mode; reads on the dark canvas

# Pixels whose darkest channel is at or above WHITE are background; at or below
# SOLID they are fully opaque. Between the two, alpha ramps for a clean edge.
WHITE = 246
SOLID = 190


def key_white(image: Image.Image) -> Image.Image:
    rgb = image.convert("RGB")
    out = Image.new("RGBA", rgb.size)
    src = rgb.load()
    dst = out.load()
    span = WHITE - SOLID
    for y in range(rgb.height):
        for x in range(rgb.width):
            r, g, b = src[x, y]
            low = min(r, g, b)
            if low >= WHITE:
                dst[x, y] = (0, 0, 0, 0)
                continue
            alpha = 1.0 if low <= SOLID else (WHITE - low) / span
            # Un-mix the white the anti-aliased edge was blended with.
            unmix = lambda c: max(0, min(255, round((c - 255 * (1 - alpha)) / alpha)))
            dst[x, y] = (unmix(r), unmix(g), unmix(b), round(alpha * 255))
    return out.crop(out.getchannel("A").getbbox())


def is_slate(r: int, g: int, b: int) -> bool:
    # The D is a dark blue-grey; the A is saturated red. Separate on redness.
    return r < 110 and abs(r - g) < 40 and abs(g - b) < 40


def dark_variant(mark: Image.Image) -> Image.Image:
    out = mark.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = px[x, y]
            if a and is_slate(r, g, b):
                px[x, y] = (*SLATE_LIGHT, a)
    return out


def fit(mark: Image.Image, size: int) -> Image.Image:
    scale = size / max(mark.size)
    return mark.resize((max(1, round(mark.width * scale)), max(1, round(mark.height * scale))), Image.LANCZOS)


def square(mark: Image.Image, size: int, fill: float, background=None) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), (*background, 255) if background else (0, 0, 0, 0))
    inner = fit(mark, round(size * fill))
    canvas.alpha_composite(inner, ((size - inner.width) // 2, (size - inner.height) // 2))
    return canvas


def png_data_uri(image: Image.Image) -> str:
    buffer = io.BytesIO()
    image.save(buffer, "PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode("ascii")


def main() -> None:
    mark = key_white(Image.open(SOURCE))
    dark = dark_variant(mark)

    fit(mark, 160).save(PUBLIC / "logo.png", optimize=True)
    fit(dark, 160).save(PUBLIC / "logo-dark.png", optimize=True)

    light_icon = png_data_uri(square(mark, 64, 1.0))
    dark_icon = png_data_uri(square(dark, 64, 1.0))
    (PUBLIC / "favicon.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 64 64">\n'
        "  <style>.dark{display:none}@media (prefers-color-scheme:dark){.light{display:none}.dark{display:inline}}</style>\n"
        f'  <image class="light" width="64" height="64" href="{light_icon}"/>\n'
        f'  <image class="dark" width="64" height="64" href="{dark_icon}"/>\n'
        "</svg>\n",
        encoding="utf-8",
    )

    # Maskable icons keep the mark inside the central 80% circle.
    for size in (192, 512):
        square(mark, size, 0.62, PEARL).convert("RGB").save(PUBLIC / f"pwa-{size}x{size}.png", optimize=True)

    print(f"mark {mark.size[0]}x{mark.size[1]} -> logo.png, logo-dark.png, favicon.svg, pwa-192/512")


if __name__ == "__main__":
    main()
