"""Exercise the desktop controls with a generated image and a simulated webcam."""
import sys
from pathlib import Path
from unittest.mock import Mock

import numpy as np
import pytest
from PIL import Image

tk = pytest.importorskip("tkinter")
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "python"))
from app import App


def test_desktop_source_defaults(tmp_path, monkeypatch):
    try:
        root = tk.Tk()
    except tk.TclError:
        pytest.skip("Tk display unavailable")
    root.withdraw()
    app = App(root)
    try:
        path = tmp_path / "gradient.png"
        Image.linear_gradient("L").save(path)
        app.open(path)
        assert app.letters.shape[1] == app.cols.get() == 250
        assert app.sharpness.get() == 0.7
        assert app.dither.get() == "Floyd-Steinberg"
        assert app.auto.get() and app.contrast.get() == 1.1
        app.cols.set(70)
        app.reset()
        assert app.cols.get() == 250

        # Feed the desktop app a predictable frame so the test exercises real source
        # changes and freeze controls without opening a physical camera.
        cv2 = Mock()
        cv2.VideoCapture.return_value.read.return_value = (True, np.zeros((180, 320, 3), np.uint8))
        monkeypatch.setitem(sys.modules, "cv2", cv2)
        app.toggle_camera()
        assert app.letters.shape[1] == app.cols.get() == 135
        assert app.sharpness.get() == 0.5 and app.dither.get() == "Off"
        app.sharpness.set(1.3)
        app.toggle_freeze()
        app.toggle_freeze()
        assert app.sharpness.get() == 1.3
        app.reset()
        assert app.sharpness.get() == 0.5
    finally:
        app.close()
