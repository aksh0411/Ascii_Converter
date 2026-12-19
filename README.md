# TermLens — Colour ASCII Art Converter

A browser-based live ASCII studio (`web/`) and Python desktop app (`python/`) that convert webcam video, photos, and videos into colour-preserving ASCII, block, and 2×4 Braille art with zero uploads.

![TermLens live studio demo](assets/demo.gif)

## Project layout

- `web/index.html` — standalone browser app structure
- `web/styles.css` — commented glacier blue and slate navy palette with an independently scrolling control panel
- `web/tour.js` — guided tour with arrows, step navigation and keyboard controls
- `web/app.js` — live rendering engine, styles and exporters
- `python/app.py` — Tkinter desktop app with webcam & MP4 recording
- `python/ascii_core.py` — image processing, dithering, Sobel edges, and glyph rendering
- `python/requirements.txt` — Python dependencies
- `tests/test_ascii_core.py` — automated Python core tests
- `tests/test_source_defaults.py` — desktop source and reset tests
- `tests/web_smoke.cjs` — browser rendering, recording and export checks
- `tests/web_mobile.cjs` — touch gestures and responsive layout checks
- `assets/demo.gif` — live browser studio demo animation

## Local exports

Save personal renders and recordings in `exports/` to keep them out of Git. The root-level Braille renders and default export filenames such as `photo_ascii.png` and `demo_3s.gif` are also ignored. Put examples intended for the repository in `assets/`.

## Web app features

The studio opens on a moving demo without requesting camera access. The highlighted source follows the current preview. Select **?** in the top-right corner or press the question mark key for a guided tour. Use Back and Next or the arrow keys to move between steps. Skip and Escape close the tour without changing your settings.

- **Sources** include a built-in animated demo, webcam, local photos and videos, drag-and-drop and clipboard paste. Camera access starts only when requested.
- **Image controls** include percentile auto levels, brightness, contrast, sharpness, Sobel edges and Bayer or Floyd-Steinberg dithering. Try Bayer for motion and Floyd-Steinberg for still photos.
- **Live performance** shows rendered frames per second and average processing time. The demo targets 30 fps. Video follows decoded frames when supported. Rendering pauses in hidden tabs.
- **Auto quality** temporarily reduces live detail after two slow seconds and restores it gradually after sustained faster rendering. The Detailing slider keeps your preference. Freeze before exporting a high-detail still. Recording locks the active width.
- **Styles and tools** include eight character sets, four colour modes, mirror, invert, glow, scanlines, saved presets, camera preview, split comparison, zoom, pan and snapshots.
- **Save & share**: Export `PNG`, `Copy text`, `.txt` (using `U+2800` for blank Braille cells), `.html`, `ANSI`, `WebM/MP4` video recording, `3-second looping GIF`, and shareable settings URL links.

### Editing tips

Four filter edits within 15 seconds bring up a short tip. Freeze holds a live frame for editing. Compare shows the original alongside an edited still. Each tip can be dismissed and is shown at most once per source type for live previews and once for stills per page load. Neither tip appears in exports.

Blocks uses full-cell shading to avoid gaps between font glyphs. In this mode Edges sharpens contours while keeping the block characters intact.

### Phone controls

In portrait the preview stays at the top while the controls below it scroll. In landscape the controls sit alongside the preview. Drag the split handle to compare, pinch to zoom and tap **Fit** to return to the full image. **More** opens the additional exports, settings link and Reset. Snapshots appear below the source controls.

### Automatic source defaults

| Source | Columns | Sharpness | Dithering | Web auto quality |
| --- | ---: | ---: | --- | --- |
| Webcam | 135 | 0.5 | Off | On |
| Video or demo | 150 | 0.5 | Off | On |
| Photo | 250 | 0.7 | Floyd-Steinberg | Off |

All sources start with brightness 1.4, contrast 1.1, auto levels, standard characters and original colours. Freeze and resume keep manual edits. Reset restores the current source defaults. A shared settings link applies to the opening demo and the first source you choose.

The desktop app uses the photo and webcam profiles. Adaptive quality and local video input are browser features.

## Run the web app locally

```powershell
python -m http.server 8000 --bind 127.0.0.1 --directory web
```

Then visit [http://127.0.0.1:8000/](http://127.0.0.1:8000/). This serves only the web app on your computer.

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

### Browser smoke test

With Node.js and Google Chrome installed, run these commands from the project root.

```powershell
npm install --no-save --package-lock=false playwright-core
node tests/web_smoke.cjs
node tests/web_mobile.cjs
```

The mobile test uses Chrome touch emulation to check scrolling, slider gestures, split comparison, camera controls, orientation changes, a reduced keyboard viewport and exports. The studio test uses a simulated camera and generated image. It checks FPS accounting, adaptive detail, character sets, dithering, exports, recording and playback. Chrome uses a temporary profile. The printed demo FPS depends on machine load and display refresh rate.
