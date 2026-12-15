# Colour ASCII Art

A browser and Python desktop implementation of colour-preserving ASCII art.

## Project layout

- `web/index.html` — standalone browser app
- `python/app.py` — Tkinter desktop app
- `python/ascii_core.py` — image and rendering logic
- `python/requirements.txt` — Python dependencies
- `tests/test_ascii_core.py` — automated core tests

## Run the web app

Open `web/index.html` directly, or serve the folder locally:

```powershell
python -m http.server 8000
```

Then visit `http://localhost:8000/web/`.

## Run the Python app

Python 3.9+ is required.

```powershell
python -m pip install -r python/requirements.txt
python python/app.py
```

A picture can also be opened from the command line:

```powershell
python python/app.py path/to/image.jpg
```

On Linux, Tkinter may require `sudo apt install python3-tk`.

## Run tests

```powershell
python -m pytest -q
```
