"""ASCII art window. Open a picture or use the webcam.

python app.py            or    python app.py photo.jpg
"""
import sys
import time
import tkinter as tk
from pathlib import Path
from tkinter import filedialog, messagebox

import numpy as np
from PIL import Image, ImageTk

import ascii_core as core

FPS = 20    # frame rate of recorded video
DITHER_MODES = {"Off": "off", "Bayer 4x4": "bayer", "Floyd-Steinberg": "floyd"}
EDGE_MODES = {"Off": "off", "Overlay": "overlay", "Outline": "outline"}


class App:
    def __init__(self, root, path=None):
        self.root = root
        self.art = None          # full-size ASCII picture
        self.camera = None
        self.job = None
        self.source = None       # picture being converted
        self.small = None        # one pixel per letter
        self.pending = None      # waiting slider redraw
        self.need_resize = False
        self.zoom, self.x, self.y = 1.0, 0.0, 0.0
        self.fitted = True
        self.redraw_job = None
        self.paused = False
        self.writer = None       # video being recorded
        self.pause_start = None
        self.source_kind = "idle"
        self.name = "webcam"     # used for saved file names
        self.camera_index = 0
        self.mirror_camera = True
        self.smooth_bounds = None
        bar = tk.Frame(root)
        bar.pack(fill="x")
        tk.Button(bar, text="Open image", command=self.open_dialog).pack(side="left", padx=4, pady=4)
        self.cam_button = tk.Button(bar, text="Start webcam", command=self.toggle_camera)
        self.cam_button.pack(side="left")
        self.freeze_button = tk.Button(bar, text="Freeze", command=self.toggle_freeze, state="disabled")
        self.freeze_button.pack(side="left", padx=2)
        self.switch_button = tk.Button(bar, text="Use camera 1", command=self.switch_camera)
        self.switch_button.pack(side="left", padx=2)
        self.record_button = tk.Button(bar, text="Record", command=self.toggle_record, state="disabled")
        self.record_button.pack(side="left", padx=2)
        for text, action in (("−", lambda: self.zoom_centre(0.8)),
                             ("+", lambda: self.zoom_centre(1.25)), ("Fit", self.fit_view)):
            tk.Button(bar, text=text, width=3, command=action).pack(side="left", padx=2)
        self.zoom_label = tk.Label(bar, width=6)
        self.zoom_label.pack(side="left")
        self.save_buttons = []
        for text, action in (("Save PNG", self.save_png), ("Save TXT", self.save_txt), ("Copy text", self.copy_text)):
            button = tk.Button(bar, text=text, command=action, state="disabled")
            button.pack(side="left", padx=2)
            self.save_buttons.append(button)
        self.status = tk.Label(bar, text="Open an image to start.")
        self.status.pack(side="left", padx=8)
        panel = tk.Frame(root)
        panel.pack(fill="x")
        self.cols = self.slider(panel, "Width", 60, 300, 5, 150, resize=True)
        self.brightness = self.slider(panel, "Brightness", 0.5, 2.5, 0.1, 1.4)
        self.contrast = self.slider(panel, "Contrast", 0.5, 2.0, 0.1, 1.1)
        self.gamma = self.slider(panel, "Gamma", 0.5, 2.2, 0.05, 1.2)
        self.sharpness = self.slider(panel, "Sharpness", 0.0, 2.0, 0.1, 0.5)
        panel2 = tk.Frame(root)
        panel2.pack(fill="x", pady=(0, 4))
        self.charset = tk.StringVar(value="Classic")
        self.tint = tk.StringVar(value="Original")
        self.dither = tk.StringVar(value="Off")
        self.edges_mode = tk.StringVar(value="Off")
        self.auto = tk.BooleanVar(value=True)
        tk.OptionMenu(panel2, self.charset, *core.SETS,
                      command=lambda _: self.schedule(False)).pack(side="left", padx=4)
        tk.OptionMenu(panel2, self.tint, "Original", "White", "Matrix",
                      command=lambda _: self.schedule(False)).pack(side="left", padx=4)
        tk.Label(panel2, text="Dither:").pack(side="left", padx=(4, 0))
        tk.OptionMenu(panel2, self.dither, *DITHER_MODES,
                      command=lambda _: self.schedule(False)).pack(side="left", padx=2)
        tk.Label(panel2, text="Edges:").pack(side="left", padx=(4, 0))
        tk.OptionMenu(panel2, self.edges_mode, *EDGE_MODES,
                      command=lambda _: self.schedule(False)).pack(side="left", padx=2)
        self.edge_sens = self.slider(panel2, "Edge sens", 1, 10, 1, 6, length=120)
        tk.Checkbutton(panel2, text="Auto", variable=self.auto,
                       command=lambda: self.schedule(False)).pack(side="left")
        tk.Button(panel2, text="Reset", command=self.reset).pack(side="left", padx=4)
        self.view = tk.Canvas(root, bg="black", highlightthickness=0)
        self.view.pack(fill="both", expand=True)
        self.view.bind("<Configure>", lambda event: self.show())
        self.view.bind("<MouseWheel>", lambda e: self.zoom_at(e.x, e.y, 1.2 if e.delta > 0 else 1 / 1.2))
        self.view.bind("<Button-4>", lambda e: self.zoom_at(e.x, e.y, 1.2))      # Linux wheel
        self.view.bind("<Button-5>", lambda e: self.zoom_at(e.x, e.y, 1 / 1.2))
        self.view.bind("<ButtonPress-1>", self.start_drag)
        self.view.bind("<B1-Motion>", self.drag)
        for key in ("<plus>", "<equal>"):
            root.bind(key, lambda e: self.zoom_centre(1.25))
        root.bind("<minus>", lambda e: self.zoom_centre(0.8))
        root.bind("<Key-0>", lambda e: self.fit_view())
        for key, dx, dy in (("Left", 60, 0), ("Right", -60, 0), ("Up", 0, 60), ("Down", 0, -60)):
            root.bind(f"<{key}>", lambda e, dx=dx, dy=dy: self.pan(dx, dy))
        root.protocol("WM_DELETE_WINDOW", self.close)
        if path:
            self.open(path)

    def open_dialog(self):
        types = [("Images", "*.png *.jpg *.jpeg *.webp *.bmp *.gif"), ("All files", "*.*")]
        path = filedialog.askopenfilename(filetypes=types)
        if path:
            self.open(path)

    def open(self, path):
        try:
            image = core.load_image(path)
        except Exception:
            messagebox.showerror("Cannot open", "That file could not be read as an image.")
            return               # the current picture stays
        self.stop_camera()
        self.smooth_bounds = None
        self.fitted = True
        self.source_kind = "image"
        self.apply_source_defaults()
        self.name = Path(path).stem
        self.convert(image)

    def slider(self, parent, label, low, high, step, default, resize=False, length=140):
        scale = tk.Scale(parent, label=label, from_=low, to=high, resolution=step,
                         orient="horizontal", length=length)
        scale.set(default)
        scale.default = default
        scale.config(command=lambda value: self.schedule(resize))
        scale.pack(side="left", padx=4)
        return scale

    # Use the same source profiles for opening and resetting. Photos get more detail and
    # dithering, while the webcam uses fewer columns to keep frame times down.
    def apply_source_defaults(self):
        photo = self.source_kind == "image"
        # An open video writer expects the dimensions it started with. Reset can still
        # adjust the look without resizing the recording.
        if self.writer is None:
            self.cols.set({"image": 250, "camera": 135}.get(self.source_kind, self.cols.default))
        self.sharpness.set(0.7 if photo else self.sharpness.default)
        for scale in (self.brightness, self.contrast, self.gamma, self.edge_sens):
            scale.set(scale.default)
        self.charset.set("Classic")
        self.auto.set(True)
        self.edges_mode.set("Off")
        self.dither.set("Floyd-Steinberg" if photo else "Off")
        self.tint.set("Original")
        self.smooth_bounds = None

    def reset(self):
        self.apply_source_defaults()
        self.schedule(True)

    def schedule(self, resize):
        """Redraw at most once every 60 ms while a slider moves."""
        self.need_resize = self.need_resize or resize
        if self.pending is None:
            self.pending = self.root.after(60, self.run_pending)

    def run_pending(self):
        self.pending = None
        self.refresh()

    def convert(self, image):
        self.source = image
        self.need_resize = True
        self.refresh()

    def _next_auto_bounds(self):
        gray = self.small.astype(np.float32) @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
        low, high = core.percentile_bounds(gray)
        if self.camera is not None and not self.paused and self.smooth_bounds is not None:
            # Smooth small fluctuations to prevent flicker. If either percentile jumps by a
            # quarter of the brightness range, apply the new exposure immediately so the
            # old scene does not linger.
            prev_low, prev_high = self.smooth_bounds
            if max(abs(low - prev_low), abs(high - prev_high)) < 64:
                low = prev_low * 0.8 + low * 0.2
                high = prev_high * 0.8 + high * 0.2
        self.smooth_bounds = (low, high)
        return self.smooth_bounds

    def refresh(self):
        if self.source is None:
            return
        wanted = int(self.cols.get())
        if self.need_resize:
            self.small = core.shrink(self.source, wanted)
            self.need_resize = False
        charset = core.SETS[self.charset.get()]
        self.chars = charset + core.EDGES
        bounds = self._next_auto_bounds() if self.auto.get() else None
        if not self.auto.get():
            self.smooth_bounds = None
        letters, colors = core.style(
            self.small,
            self.brightness.get(),
            self.contrast.get(),
            charset,
            self.auto.get(),
            EDGE_MODES[self.edges_mode.get()],
            self.tint.get(),
            gamma=self.gamma.get(),
            sharpness=self.sharpness.get(),
            dither=DITHER_MODES[self.dither.get()],
            edge_sensitivity=self.edge_sens.get(),
            auto_bounds=bounds,
        )
        old = self.art
        self.art = core.render(letters, colors, self.chars)
        self.letters, self.colors = letters, colors
        for button in self.save_buttons:
            button.config(state="normal")
        if old and not self.fitted and old.size != self.art.size:   # keep the centre
            width, height = self.view.winfo_width(), self.view.winfo_height()
            self.x = width / 2 - (width / 2 - self.x) / old.width * self.art.width
            self.y = height / 2 - (height / 2 - self.y) / old.height * self.art.height
        rows, cols = letters.shape
        note = " (detail lowered: picture too large)" if cols < wanted else ""
        self.status.config(text=f"{cols} x {rows} letters{note}")
        self.show()

    def fit_zoom(self):
        width = max(1, self.view.winfo_width())
        height = max(1, self.view.winfo_height())
        return min(width / self.art.width, height / self.art.height)

    def clamp(self):
        """Keep the picture from being dragged out of view."""
        def inside(offset, size, room):
            if size <= room:
                return (room - size) / 2
            return min(0, max(room - size, offset))
        self.x = inside(self.x, self.art.width * self.zoom, self.view.winfo_width())
        self.y = inside(self.y, self.art.height * self.zoom, self.view.winfo_height())

    def show(self):
        self.redraw_job = None
        if self.art is None:
            return
        width, height = self.view.winfo_width(), self.view.winfo_height()
        if width <= 0 or height <= 0:
            return
        if self.fitted:
            self.zoom = self.fit_zoom()
        self.clamp()
        if self.zoom <= 1:           # zoomed out: shrink the full picture
            size = (max(1, round(self.art.width * self.zoom)),
                    max(1, round(self.art.height * self.zoom)))
            picture, corner = self.art.resize(size, Image.BOX), (round(self.x), round(self.y))
        else:                        # zoomed in: draw real letters
            picture = core.render_view(self.letters, self.colors, self.zoom,
                                       self.x, self.y, width, height, self.chars)
            corner = (0, 0)
        self.photo = ImageTk.PhotoImage(picture)
        self.view.delete("all")
        self.view.create_image(*corner, anchor="nw", image=self.photo)
        self.zoom_label.config(text=f"{self.zoom:.0%}")

    def show_soon(self):
        if self.art is None:
            return
        self.clamp()
        if self.redraw_job is None:
            self.redraw_job = self.root.after(15, self.show)

    def zoom_at(self, px, py, factor):
        """Zoom so the letter under (px, py) stays there."""
        if self.art is None:
            return
        fit = self.fit_zoom()
        current = self.zoom or fit
        new = min(max(8.0, fit), max(fit, current * factor))
        self.x = px - (px - self.x) / current * new
        self.y = py - (py - self.y) / current * new
        self.zoom = new
        self.fitted = new <= fit
        self.show_soon()

    def zoom_centre(self, factor):
        self.zoom_at(self.view.winfo_width() / 2, self.view.winfo_height() / 2, factor)

    def pan(self, dx, dy):
        self.x += dx
        self.y += dy
        self.show_soon()

    def start_drag(self, event):
        self.last = (event.x, event.y)

    def drag(self, event):
        self.pan(event.x - self.last[0], event.y - self.last[1])
        self.last = (event.x, event.y)

    def fit_view(self):
        self.fitted = True
        self.show()

    def ask_path(self, ext):
        return filedialog.asksaveasfilename(
            initialfile=f"{self.name}_ascii.{ext}", defaultextension=f".{ext}",
            filetypes=[(ext.upper(), f"*.{ext}")])

    def save_png(self):
        picture = self.art      # keep this frame, even if the webcam moves on
        path = self.ask_path("png")
        if not path:
            return
        try:
            picture.save(path, "PNG")
        except OSError as error:
            messagebox.showerror("Could not save", str(error))

    def save_txt(self):
        text = core.to_text(self.letters, self.chars)
        path = self.ask_path("txt")
        if not path:
            return
        try:
            with open(path, "w", encoding="utf-8", newline="\n") as file:
                file.write(text)
        except OSError as error:
            messagebox.showerror("Could not save", str(error))

    def toggle_camera(self, switching=False):
        if self.camera:
            self.stop_camera()
            return
        try:
            import cv2
        except ImportError:
            messagebox.showerror("Webcam", "OpenCV is not installed. Run pip install -r python/requirements.txt.")
            return
        camera = cv2.VideoCapture(self.camera_index)
        if not camera.isOpened():
            camera.release()
            messagebox.showerror("Webcam", "Could not open the webcam. Check camera access and close apps using it.")
            return
        self.camera = camera
        # Starting the webcam selects its profile. Switching lenses keeps the edits already
        # made to that camera session.
        self.source_kind = "camera"
        if not switching:
            self.apply_source_defaults()
        self.smooth_bounds = None
        self.cam_button.config(text="Stop webcam")
        self.freeze_button.config(state="normal")
        self.record_button.config(state="normal")
        self.name = "webcam"
        self.fitted = True
        self.next_frame()

    def next_frame(self):
        if not self.camera:
            return
        started = time.monotonic()
        ok, frame = self.camera.read()
        if not ok:
            self.stop_camera()
            return
        rgb = frame[:, ::-1, ::-1].copy() if self.mirror_camera else frame[:, :, ::-1].copy()
        self.convert(Image.fromarray(rgb))
        self.record_frame()
        # The old fixed delay added 15 ms even after a slow frame. Subtract capture and
        # rendering time from the 30 Hz preview budget, leaving Tk at least 1 ms for
        # events.
        elapsed = time.monotonic() - started
        delay = max(1, round((1 / 30 - elapsed) * 1000))
        self.job = self.root.after(delay, self.next_frame)

    def toggle_record(self):
        if self.writer:
            self.stop_record()
            return
        if not self.camera or self.art is None:
            return
        path = filedialog.asksaveasfilename(initialfile="webcam_ascii.mp4", defaultextension=".mp4",
                                            filetypes=[("MP4 video", "*.mp4")])
        if not path or not self.camera:
            return
        try:
            import cv2
        except ImportError:
            messagebox.showerror("Record", "OpenCV is not installed. Run pip install -r python/requirements.txt.")
            return
        writer = cv2.VideoWriter(path, cv2.VideoWriter_fourcc(*"mp4v"), FPS, self.art.size)
        if not writer.isOpened():
            writer.release()
            messagebox.showerror("Record", "Could not create the video file.")
            return
        now = time.monotonic()
        self.writer, self.record_size = writer, self.art.size
        self.record_start, self.record_count = now, 0
        self.pause_start = now if self.paused else None
        self.record_button.config(text="Stop recording")

    def record_frame(self):
        """Write enough copies of this frame to keep the video at real speed."""
        if not self.writer or self.paused:
            return
        picture = self.art if self.art.size == self.record_size else self.art.resize(self.record_size)
        frame = np.ascontiguousarray(np.asarray(picture)[:, :, ::-1])     # RGB to BGR
        due = int((time.monotonic() - self.record_start) * FPS) + 1
        while self.record_count < due:
            self.writer.write(frame)
            self.record_count += 1

    def stop_record(self):
        if not self.writer:
            return
        self.writer.release()
        self.writer = None
        self.pause_start = None
        self.record_button.config(text="Record")
        self.status.config(text="Video saved.")

    def copy_text(self):
        self.root.clipboard_clear()
        self.root.clipboard_append(core.to_text(self.letters, self.chars))
        self.status.config(text="Text copied.")

    def toggle_freeze(self):
        """Pause on the current frame, or carry on with the live view."""
        self.paused = not self.paused
        self.freeze_button.config(text="Resume" if self.paused else "Freeze")
        if not self.paused:
            if self.writer and self.pause_start is not None:
                self.record_start += time.monotonic() - self.pause_start
            self.pause_start = None
            self.next_frame()
        else:
            if self.writer:
                self.pause_start = time.monotonic()
            if self.job:
                self.root.after_cancel(self.job)
                self.job = None

    def stop_camera(self):
        if not self.camera:
            return
        self.stop_record()
        self.record_button.config(state="disabled")
        if self.job:
            self.root.after_cancel(self.job)
            self.job = None
        self.camera.release()
        self.camera = None
        self.smooth_bounds = None
        self.cam_button.config(text="Start webcam")
        self.paused = False
        self.pause_start = None
        self.freeze_button.config(text="Freeze", state="disabled")

    def switch_camera(self):
        was_running = self.camera is not None
        if was_running:
            self.stop_camera()
        self.camera_index = 1 if self.camera_index == 0 else 0
        self.mirror_camera = self.camera_index == 0
        self.switch_button.config(text="Use camera 0" if self.camera_index == 1 else "Use camera 1")
        if was_running:
            self.toggle_camera(switching=True)

    def close(self):
        self.stop_camera()
        self.root.destroy()


if __name__ == "__main__":
    window = tk.Tk()
    window.title("Colour ASCII")
    window.geometry("1100x750")
    App(window, sys.argv[1] if len(sys.argv) > 1 else None)
    window.mainloop()
