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
# The threshold ranks run from 0 to 15. Centring them at 7.5 balances light and dark
# adjustments so a flat tone does not drift darker.
BAYER_4X4 = (
    np.array([
        [0, 8, 2, 10],
        [12, 4, 14, 6],
        [3, 11, 1, 9],
        [15, 7, 13, 5],
    ], dtype=np.float32) / 16.0 - 7.5 / 16.0
)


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


def percentile_bounds(gray, low_pct=0.02, high_pct=0.98):
    """Return (low, high) luminance bounds using a 256-bin histogram."""
    bins = np.bincount(np.clip(gray + 0.5, 0, 255).astype(np.uint8).ravel(), minlength=256)
    total = int(bins.sum())
    if total == 0:
        return 0.0, 255.0
    low_target = int(low_pct * (total - 1))
    high_target = int(high_pct * (total - 1))
    cum = np.cumsum(bins)
    low = float(np.searchsorted(cum, low_target, side="right"))
    high = float(np.searchsorted(cum, high_target, side="right"))
    return low, high


def sharpen_gray(gray, amount):
    """Apply a fast 3x3 unsharp mask to luminance."""
    if amount <= 0 or min(gray.shape) < 3:
        return gray
    out = gray.copy()
    center = gray[1:-1, 1:-1]
    lap = 4.0 * center - gray[:-2, 1:-1] - gray[2:, 1:-1] - gray[1:-1, :-2] - gray[1:-1, 2:]
    out[1:-1, 1:-1] = np.clip(center + (amount * 0.25) * lap, 0.0, 255.0)
    return out


def floyd_steinberg(gray, n):
    """Quantize 2D luminance array to [0, n - 1] with Floyd-Steinberg dithering."""
    rows, cols = gray.shape
    # Each pixel depends on errors from earlier pixels. A list uses more memory but avoids
    # calling NumPy for every scalar read and clamp in this sequential loop.
    buf = gray.tolist()
    letters = np.empty((rows, cols), dtype=np.uint8)
    scale = 255.0 / max(1, n - 1)
    for y in range(rows):
        row = buf[y]
        next_row = buf[y + 1] if y + 1 < rows else None
        for x in range(cols):
            old = max(0.0, min(255.0, row[x]))
            # Choose the nearest shade on the same scale used for error diffusion. Unequal
            # selection and error thresholds used to push too much error into neighbouring
            # cells.
            k = min(n - 1, int(old / scale + 0.5))
            letters[y, x] = k
            err = old - k * scale
            if x + 1 < cols:
                row[x + 1] += err * (7.0 / 16.0)
            if next_row is not None:
                if x > 0:
                    next_row[x - 1] += err * (3.0 / 16.0)
                next_row[x] += err * (5.0 / 16.0)
                if x + 1 < cols:
                    next_row[x + 1] += err * (1.0 / 16.0)
    return letters


def style(
    small,
    brightness=1.4,
    contrast=1.0,
    charset=CHARS,
    auto=False,
    edges=False,
    tint="Original",
    gamma=1.0,
    sharpness=0.0,
    dither="off",
    edge_sensitivity=6,
    auto_bounds=None,
):
    """Return letter numbers and colours. Numbers count into charset + EDGES."""
    gray = (small.astype(np.float32) @ np.array([0.299, 0.587, 0.114], dtype=np.float32))
    if auto:                       # stretch between the darkest and lightest 2%
        low, high = auto_bounds if auto_bounds is not None else percentile_bounds(gray)
        if high - low >= 10:
            gray = (gray - low) * (255.0 / (high - low))
        brightness *= 255.0 / max(high, 100.0) / 1.4

    gamma = max(0.2, float(gamma))
    if abs(gamma - 1.0) > 1e-3:
        inv_gamma = 1.0 / gamma
        gray = 255.0 * np.power(np.clip(gray / 255.0, 0.0, 1.0), inv_gamma)

    gray = np.clip((gray - 128.0) * contrast + 128.0, 0.0, 255.0)
    gray = sharpen_gray(gray, float(sharpness))

    n = len(charset)
    if dither == "bayer" and n > 1:
        rows, cols = gray.shape
        tiled = np.tile(BAYER_4X4, (math.ceil(rows / 4), math.ceil(cols / 4)))[:rows, :cols]
        dithered = np.clip(gray + tiled * (255.0 / (n - 1)), 0.0, 255.0)
        # Round the adjusted brightness to the nearest available shade, keeping both ends
        # of the ramp aligned with black and white.
        letters = np.rint(dithered * ((n - 1) / 255.0)).astype(np.uint8)
    elif dither == "floyd" and n > 1:
        letters = floyd_steinberg(gray, n)
    else:
        # Brightness is already bounded to 0 through 255. Scaling by n/256 keeps the index
        # below n and avoids an extra integer array and clipping pass.
        letters = (gray * (n / 256.0)).astype(np.uint8)

    edge_mode = "overlay" if edges is True else (edges or "off")
    if edge_mode in ("overlay", "outline") and min(gray.shape) > 2:
        a, b, c = gray[:-2, :-2], gray[:-2, 1:-1], gray[:-2, 2:]
        d, f = gray[1:-1, :-2], gray[1:-1, 2:]
        p, q, r = gray[2:, :-2], gray[2:, 1:-1], gray[2:, 2:]
        gx = c + 2 * f + r - a - 2 * d - p
        gy = p + 2 * q + r - a - 2 * b - c
        threshold = max(40.0, 424.0 - float(edge_sensitivity) * 34.0)
        angle = np.round(np.arctan2(gy / CH, gx / CW) / (np.pi / 4)).astype(int)
        strong = np.hypot(gx, gy) > threshold
        if edge_mode == "outline":
            letters.fill(0)
        inner = letters[1:-1, 1:-1]
        inner[strong] = n + angle[strong] % 4

    rgb = small.astype(np.float32) * brightness
    if abs(gamma - 1.0) > 1e-3:
        rgb = 255.0 * np.power(np.clip(rgb / 255.0, 0.0, 1.0), 1.0 / gamma)
    colors = (np.clip(rgb, 0.0, 255.0) + 0.5).astype(np.uint8)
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
    size = (cols * CW, rows * CH)
    mask = make_atlas(chars)[letters].transpose(0, 2, 1, 3).reshape(size[1], size[0])
    # Nearest-neighbour expansion keeps each cell a single colour. Pillow applies the glyph
    # mask directly, avoiding a full-size 16-bit RGB array for the multiplication.
    art = Image.fromarray(colors).resize(size, Image.Resampling.NEAREST)
    return Image.composite(art, Image.new("RGB", size), Image.fromarray(mask))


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
