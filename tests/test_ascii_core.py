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
@pytest.mark.parametrize("edges", ("off", "overlay", "outline"))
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


def test_gamma_lifts_dark_midtones_in_letters_and_colors():
    small = np.full((2, 2, 3), 64, dtype=np.uint8)
    letters_1, colors_1 = core.style(small, brightness=1.0, gamma=1.0)
    letters_2, colors_2 = core.style(small, brightness=1.0, gamma=1.8)
    assert int(letters_2[0, 0]) > int(letters_1[0, 0])
    assert int(colors_2[0, 0, 0]) > int(colors_1[0, 0, 0])


def test_sharpness_increases_local_contrast_near_edges():
    small = np.full((5, 5, 3), 100, dtype=np.uint8)
    small[:, 3:] = 150
    letters_flat, _ = core.style(small, brightness=1.0, sharpness=0.0)
    letters_sharp, _ = core.style(small, brightness=1.0, sharpness=2.0)
    assert int(letters_sharp[:, 3].max()) >= int(letters_flat[:, 3].max())
    assert int(letters_sharp[:, 2].min()) <= int(letters_flat[:, 2].min())


@pytest.mark.parametrize("dither", ("bayer", "floyd"))
def test_dithering_distributes_midtone_across_multiple_levels(dither):
    small = np.full((8, 8, 3), 120, dtype=np.uint8)
    letters, _ = core.style(small, brightness=1.0, dither=dither)
    assert letters.shape == (8, 8)
    assert len(np.unique(letters)) >= 2


def test_histogram_bounds_and_auto_contrast_expands_low_contrast_image():
    small = np.linspace(100, 140, 20, dtype=np.uint8).reshape(4, 5, 1).repeat(3, axis=2)
    low, high = core.percentile_bounds(small[..., 0])
    assert 98 <= low <= 105
    assert 135 <= high <= 142
    letters, colors = core.style(small, auto=True)
    assert int(letters.min()) == 0
    assert int(letters.max()) == len(core.CHARS) - 1
    assert np.isfinite(colors).all()


def test_edges_overlay_outline_and_sensitivity():
    vertical = np.zeros((6, 6, 3), dtype=np.uint8)
    vertical[:, 3:] = 255
    letters_v, _ = core.style(vertical, brightness=1.0, edges=True)
    assert int(letters_v[2, 2]) == len(core.CHARS)  # '|'

    outline_v, _ = core.style(vertical, brightness=1.0, edges="outline")
    assert int(outline_v[2, 2]) == len(core.CHARS)
    assert int(outline_v[0, 5]) == 0  # background cleared in outline mode

    subtle = np.zeros((6, 6, 3), dtype=np.uint8)
    subtle[:, 3:] = 40
    low_sens, _ = core.style(subtle, brightness=1.0, edges="outline", edge_sensitivity=1)
    high_sens, _ = core.style(subtle, brightness=1.0, edges="outline", edge_sensitivity=10)
    assert np.all(low_sens == 0)
    assert np.any(high_sens >= len(core.CHARS))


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


# With two symbols, the fraction of filled cells measures the average tone. Test the
# endpoints separately because a single stray dot can hide in an acceptable average.
@pytest.mark.parametrize("dither", ["bayer", "floyd"])
@pytest.mark.parametrize("value", [0, 64, 128, 192, 255])
def test_dither_preserves_tone_and_endpoints(dither, value):
    small = np.full((64, 64, 3), value, dtype=np.uint8)
    letters, _ = core.style(small, charset=" #", dither=dither)
    assert abs(letters.mean() * 255 - value) < 4
    if value in (0, 255):
        assert np.all(letters == value // 255)


# Compare each rendered tile with its own glyph mask and RGB value. Allow half a channel
# step for rounding so the test catches misplaced colours without requiring truncation.
def test_render_matches_glyph_coverage_and_cell_colours():
    rng = np.random.default_rng(42)
    chars = core.CHARS + core.EDGES
    letters = rng.integers(len(chars), size=(5, 9), dtype=np.uint8)
    colors = rng.integers(256, size=(5, 9, 3), dtype=np.uint8)
    actual = np.asarray(core.render(letters, colors, chars))
    atlas = core.make_atlas(chars)
    for (row, col), letter in np.ndenumerate(letters):
        y, x = row * core.CH, col * core.CW
        expected = atlas[letter, :, :, None] * colors[row, col].astype(float) / 255
        np.testing.assert_allclose(actual[y:y+core.CH, x:x+core.CW], expected, atol=0.51)
