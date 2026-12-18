# TermLens — Colour ASCII Art Converter

A browser-based live ASCII studio (`web/`) and Python desktop app (`python/`) that convert webcam video, photos, and videos into colour-preserving ASCII, block, and 2×4 Braille art with zero uploads.

## Project layout

- `web/index.html` — standalone browser app structure
- `web/styles.css` — responsive dark/paper theme and single-screen studio layout
- `web/app.js` — live rendering engine, styles, guided tutorial, and exporters
- `python/app.py` — Tkinter desktop app with webcam & MP4 recording
- `python/ascii_core.py` — image processing, dithering, Sobel edges, and glyph rendering
- `python/requirements.txt` — Python dependencies
- `tests/test_ascii_core.py` — automated Python core tests

## Web app features

- **Runs locally in your browser**: Starts immediately with a moving demo (no camera prompt on load) plus a first-visit guided tour (`?` replays anytime).
- **Sources**: Live webcam (front/back switch), local photos & videos, drag-and-drop, clipboard paste (`Ctrl+V`), and optional lazy-loaded MediaPipe background removal.
- **Image quality & speed**: Histogram 2nd–98th percentile auto-levels with frame smoothing, `Width`, `Brightness`, `Contrast`, `Gamma`, `Sharpness`, `Bayer 4×4` / `Floyd–Steinberg` dithering, `Sobel` edge overlay/outline with sensitivity control, `requestVideoFrameCallback`, auto-quality FPS protection, and tab-hidden pause.
- **Styles & looks**: 8 character sets (`Standard`, `Detailed`, `Blocks`, `Braille HD`, `Binary`, `Matrix`, `My text`, `Custom`), 8 one-click looks (`1`–`8`), 4 colour modes (`One colour` swatches, `Full colour`, `16 colours`, `4-shade`), 3 backgrounds (`Pure black`, `Dark terminal`, `Paper`), `Mirror`, `Invert`, `Glow`, `Scanlines`, custom saved presets, camera PiP, split compare slider, zoom/pan, and snapshot strip.
- **Save & share**: Export `PNG`, `Copy text`, `.txt` (using `U+2800` for blank Braille cells), `.html`, `ANSI`, `MP4/WebM` video recording, `3-second looping GIF`, and shareable settings URL links.

## Run the web app locally

```powershell
python -m http.server 8000
```

Then visit `http://localhost:8000/web/`.

### Deploy to Vercel

1. Import the GitHub repository in Vercel.
2. Set **Root Directory** to `web` and **Framework Preset** to `Other`.
3. Leave **Build Command** and **Output Directory** empty and deploy (HTTPS enables camera access and clipboard copy on desktop and phones).

## Run the Python desktop app

Python 3.9+ is required.

```powershell
python -m pip install -r python/requirements.txt
python python/app.py
```

Open a picture directly from the command line:

```powershell
python python/app.py path/to/image.jpg
```

On Linux, Tkinter may require `sudo apt install python3-tk`.

## Run tests

```powershell
python -m pytest -q
```
