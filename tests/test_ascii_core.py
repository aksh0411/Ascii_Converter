import sys
import tempfile
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "python"))
import ascii_core as core


def test_load_image_composites_transparency_on_black_and_applies_orientation():
    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory) / "transparent.png"
        Image.new("RGBA", (20, 10), (255, 0, 0, 128)).save(path)

        loaded = core.load_image(path)

        assert loaded.mode == "RGB"
        assert loaded.size == (20, 10)
        assert loaded.getpixel((0, 0)) == (128, 0, 0)

        exif_path = Path(directory) / "rotated.jpg"
        exif = Image.Exif()
        exif[274] = 6  # Orientation: rotate 270° (displayed as 10x20)
        Image.new("RGB", (20, 10), (10, 20, 30)).save(exif_path, exif=exif)

        rotated = core.load_image(exif_path)
        assert rotated.size == (10, 20)


def test_load_image_rejects_invalid_file():
    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory) / "broken.png"
        path.write_bytes(b"not an image")
        with pytest.raises(Exception):
            core.load_image(path)


@pytest.mark.parametrize("width,height", [(1, 1), (100, 1), (100, 100), (10000, 10000)])
def test_grid_size_is_valid_and_never_exceeds_budget(width, height):
    cols, rows = core.grid_size(width, height, 300)
    assert cols >= 1
    assert rows >= 1
    assert cols * rows <= core.MAX_CELLS


def test_grid_size_preserves_requested_detail_for_small_images():
    cols, rows = core.grid_size(800, 600, 135)
    assert (cols, rows) == (135, 58)


def test_shrink_output_shape_matches_grid_and_is_rgb():
    image = Image.new("RGB", (800, 600), (64, 128, 192))
    small = core.shrink(image, 135)
    assert small.shape == (58, 135, 3)
    assert small.dtype == np.uint8


@pytest.mark.parametrize("charset", list(core.SETS.values()))
@pytest.mark.parametrize("auto", (False, True))
@pytest.mark.parametrize("edges", (False, True))
def test_style_returns_valid_letters_and_colors(charset, auto, edges):
    small = np.zeros((20, 30, 3), dtype=np.uint8)
    small[..., 0] = np.arange(30 * 20).reshape(20, 30) % 256

    letters, colors = core.style(small, charset=charset, auto=auto, edges=edges)

    assert letters.shape == (20, 30)
    assert colors.shape == (20, 30, 3)
    assert letters.dtype == np.uint8
    assert colors.dtype == np.uint8
    assert int(letters.min()) >= 0
    assert int(letters.max()) < len(charset) + len(core.EDGES)


@pytest.mark.parametrize("tint,expected", [
    ("Original", (100, 120, 140)),
    ("White", (116, 116, 116)),
    ("Matrix", (0, 116, 29)),
    ("Unknown", (100, 120, 140)),
])
def test_style_colour_modes(tint, expected):
    small = np.full((1, 1, 3), (100, 120, 140), dtype=np.uint8)
    _, colors = core.style(small, brightness=1.0, tint=tint)
    assert tuple(colors[0, 0]) == expected


def test_auto_contrast_expands_low_contrast_image():
    small = np.linspace(100, 140, 20, dtype=np.uint8).reshape(4, 5, 1).repeat(3, axis=2)
    letters, colors = core.style(small, auto=True)
    assert int(letters.min()) == 0
    assert int(letters.max()) == len(core.CHARS) - 1
    assert np.isfinite(colors).all()


def test_edges_outlines_strong_vertical_and_horizontal_steps():
    vertical = np.zeros((6, 6, 3), dtype=np.uint8)
    vertical[:, 3:] = 255
    letters_v, _ = core.style(vertical, brightness=1.0, edges=True)
    assert int(letters_v[2, 2]) == len(core.CHARS)  # '|'

    horizontal = np.zeros((6, 6, 3), dtype=np.uint8)
    horizontal[3:, :] = 255
    letters_h, _ = core.style(horizontal, brightness=1.0, edges=True)
    assert int(letters_h[2, 2]) == len(core.CHARS) + 2  # '-'


def test_render_and_render_view_are_visible_and_stay_within_canvas():
    letters = np.array([[0, 1], [2, 3]], dtype=np.uint8)
    colors = np.array([[[255, 0, 0], [0, 255, 0]], [[0, 0, 255], [255, 255, 255]]], dtype=np.uint8)

    art = core.render(letters, colors, core.CHARS + core.EDGES)
    view = core.render_view(letters, colors, 2.0, 0, 0, 100, 100, core.CHARS + core.EDGES)
    panned = core.render_view(letters, colors, 2.0, -5, -5, 50, 50, core.CHARS + core.EDGES)

    assert art.mode == "RGB"
    assert art.size == (2 * core.CW, 2 * core.CH)
    assert view.mode == "RGB"
    assert view.size == (100, 100)
    assert panned.size == (50, 50)
    assert core.render_view(letters, colors, 0.0, 0, 0, 0, 0).size == (1, 1)


def test_to_text_keeps_rows_and_trailing_spaces():
    letters = np.array([[0, 1, 2], [3, 0, 4]], dtype=np.uint8)
    chars = core.CHARS + core.EDGES
    text = core.to_text(letters, chars)
    lines = text.splitlines()
    assert len(lines) == 2
    assert all(len(line) == 3 for line in lines)
    assert text.endswith("\n")


def test_make_grid_alias_returns_style_output():
    image = Image.new("RGB", (80, 40), (128, 128, 128))
    letters, colors = core.make_grid(image, cols=20)
    assert letters.shape[1] == 20
    assert letters.shape == colors.shape[:2]
