"""Picture -> grid of letters and colours. No window code here."""
import math
from functools import lru_cache

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps

CHARS = " .:-=+*#%@"      # empty to dense
CW, CH = 8, 14            # one letter at 100%
MAX_CELLS = 150_000
EDGES = "|/-\\"
SETS = {"Classic": CHARS, "Blocks": " ░▒▓█", "Binary": " 01",
        "Detailed": " .,:;i!lI?+_-~<>tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$"}
TINTS = {"White": (1.0, 1.0, 1.0), "Matrix": (0.0, 1.0, 0.25)}


def load_image(path):
    """Open a picture upright, with transparent areas on black."""
    with Image.open(path) as source:
        image = ImageOps.exif_transpose(source).convert("RGBA")
    background = Image.new("RGBA", image.size, "black")
    background.alpha_composite(image)
    return background.convert("RGB")


def grid_size(width, height, cols):
    """Return (cols, rows), lowering cols if the grid would be too big."""
    while True:
        rows = max(1, math.floor(height * cols * CW / (width * CH) + 0.5))
        if cols * rows <= MAX_CELLS or cols == 1:
            return cols, rows
        cols -= 1


def shrink(image, cols=135):
    """Average the picture down to one pixel per letter."""
    return np.asarray(image.resize(grid_size(*image.size, cols), Image.BOX))


def style(small, brightness=1.4, contrast=1.0, charset=CHARS, auto=False, edges=False, tint="Original"):
    """Return letter numbers and colours. Numbers count into charset + EDGES."""
    gray = (small.astype(int) @ np.array([299, 587, 114])) / 1000.0
    if auto:                       # stretch between the darkest and lightest 2%
        ordered = np.sort(gray, axis=None)
        low, high = (ordered[int(p * (ordered.size - 1))] for p in (0.02, 0.98))
        if high - low >= 10:
            gray = (gray - low) * 255 / (high - low)
        brightness *= 255 / max(high, 100) / 1.4
    gray = np.clip((gray - 128) * contrast + 128, 0, 255)
    n = len(charset)
    letters = np.minimum(n - 1, (gray * n // 256).astype(int)).astype(np.uint8)
    if edges and min(gray.shape) > 2:          # outline strong edges
        a, b, c = gray[:-2, :-2], gray[:-2, 1:-1], gray[:-2, 2:]
        d, f = gray[1:-1, :-2], gray[1:-1, 2:]
        p, q, r = gray[2:, :-2], gray[2:, 1:-1], gray[2:, 2:]
        gx = c + 2 * f + r - a - 2 * d - p
        gy = p + 2 * q + r - a - 2 * b - c
        angle = np.round(np.arctan2(gy / CH, gx / CW) / (np.pi / 4)).astype(int)
        inner, strong = letters[1:-1, 1:-1], np.hypot(gx, gy) > 220
        inner[strong] = n + angle[strong] % 4
    colors = (np.clip(small.astype(np.float32) * brightness, 0, 255) + 0.5).astype(np.uint8)
    if tint in TINTS:                          # colour style
        light = colors @ np.array([0.299, 0.587, 0.114])
        colors = (light[..., None] * np.array(TINTS[tint]) + 0.5).astype(np.uint8)
    return letters, colors


def make_grid(image, cols=135, brightness=1.4, contrast=1.0):
    return style(shrink(image, cols), brightness, contrast)


def load_font(size=13):
    for name in ("consolab.ttf", "DejaVuSansMono-Bold.ttf", "Menlo.ttc"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    try:
        return ImageFont.load_default(size)
    except TypeError:            # older Pillow
        return ImageFont.load_default()


@lru_cache(maxsize=8)
def make_atlas(chars):
    """Draw each letter once so it can be reused."""
    font = load_font()
    tiles = []
    for char in chars:
        tile = Image.new("L", (CW, CH), 0)
        ImageDraw.Draw(tile).text((0, 0), char, fill=255, font=font)
        tiles.append(np.array(tile))
    return np.stack(tiles)


@lru_cache(maxsize=16)
def make_zoom_masks(chars, font_size, mask_w, mask_h):
    """Cache zoomed glyph masks so panning and zooming stay smooth."""
    font = load_font(font_size)
    masks = []
    for char in chars:
        mask = Image.new("L", (mask_w, mask_h))
        ImageDraw.Draw(mask).text((0, 0), char, fill=255, font=font)
        masks.append(mask)
    return tuple(masks)


def render(letters, colors, chars=CHARS + EDGES):
    """Draw the grid as a full-size picture."""
    rows, cols = letters.shape
    mask = make_atlas(chars)[letters].transpose(0, 2, 1, 3).reshape(rows * CH, cols * CW, 1)
    big = colors.repeat(CH, axis=0).repeat(CW, axis=1).astype(np.uint16)
    return Image.fromarray((big * mask // 255).astype(np.uint8))


def render_view(letters, colors, zoom, x, y, width, height, chars=CHARS + EDGES):
    """Draw only the visible letters, at the zoomed size, so they stay sharp."""
    width, height = max(1, int(width)), max(1, int(height))
    view = Image.new("RGB", (width, height), "black")
    if zoom <= 0:
        return view
    cw, ch = CW * zoom, CH * zoom
    masks = make_zoom_masks(chars, max(1, round(13 * zoom)), math.ceil(cw) + 1, math.ceil(ch) + 1)
    rows, cols = letters.shape
    for row in range(max(0, int(-y // ch)), min(rows, int((height - y) // ch) + 1)):
        for col in range(max(0, int(-x // cw)), min(cols, int((width - x) // cw) + 1)):
            k = letters[row, col]
            if k:
                color = tuple(int(v) for v in colors[row, col])
                view.paste(color, (round(x + col * cw), round(y + row * ch)), masks[k])
    return view


def to_text(letters, chars=CHARS + EDGES):
    """One line per row, keeping trailing spaces."""
    return "".join("".join(chars[k] for k in row) + "\n" for row in letters)
