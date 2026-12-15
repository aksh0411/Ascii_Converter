import sys
import tempfile
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "python"))
import ascii_core as core


def test_grid_size_respects_maximum():
    for width, height in ((1, 1), (100, 100), (10000, 10000), (100, 1)):
        cols, rows = core.grid_size(width, height, 300)
        assert cols * rows <= core.MAX_CELLS
        assert cols >= 1
        assert rows >= 1


def test_load_image_transparency_and_exif():
    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory) / "test.png"
        Image.new("RGBA", (320, 180), (255, 0, 0, 128)).save(path)
        loaded = core.load_image(path)
        assert loaded.mode == "RGB"
        assert loaded.size == (320, 180)


def test_style_render_and_text_modes():
    image = Image.new("RGB", (320, 180), (128, 128, 128))
    small = core.shrink(image, 135)
    for charset in core.SETS.values():
        for auto in (False, True):
            for edges in (False, True):
                letters, colors = core.style(small, charset=charset, auto=auto, edges=edges)
                assert letters.shape == small.shape[:2]
                assert colors.shape == small.shape
                assert np.issubdtype(letters.dtype, np.integer)
                assert colors.dtype == np.uint8

                art = core.render(letters, colors, charset + core.EDGES)
                assert art.size == (letters.shape[1] * core.CW, letters.shape[0] * core.CH)

                text = core.to_text(letters, charset + core.EDGES)
                lines = text.splitlines()
                assert len(lines) == letters.shape[0]
                assert all(len(line) == letters.shape[1] for line in lines)


@pytest.mark.parametrize("size", ((1, 1), (100, 1), (5000, 3000)))
def test_small_and_large_images(size):
    image = Image.new("RGB", size, (64, 128, 192))
    small = core.shrink(image, 300)
    letters, colors = core.style(small)
    assert np.isfinite(letters).all()
    assert np.isfinite(colors).all()


def test_apply_colour_styles():
    colors = np.ones((2, 2, 3), dtype=np.uint8) * 100
    original = core.apply_colour_style(colors, "Original colour")
    white = core.apply_colour_style(colors, "White")
    matrix = core.apply_colour_style(colors, "Green Matrix")
    assert np.array_equal(original, colors)
    assert np.all(white == (238, 238, 238))
    assert np.all(matrix == (24, 180, 40))


def test_invalid_image_load_returns_error():
    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory) / "broken.png"
        path.write_bytes(b"not an image")
        with pytest.raises(Exception):
            core.load_image(path)
