const CW = 8, CH = 14, MAX_CELLS = 150000, EDGES = '|/-\\';
const PRESET_KEY = 'termlens_presets_v1';

const CHAR_MODES = [
  { id: 'standard', label: 'Standard', sample: '.:-=+*#%@', ramp: ' .:-=+*#%@' },
  { id: 'detailed', label: 'Detailed', sample: '.:-=+#%@$', ramp: ' .,:;i!lI?+_-~<>tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$' },
  { id: 'blocks', label: 'Blocks', sample: ' ░▒▓█', ramp: ' ░▒▓█' },
  { id: 'braille', label: 'Braille HD', sample: '⠁⠃⠇⡇⣇⣧⣷⣿', ramp: null },
  { id: 'binary', label: 'Binary', sample: '0 1 0 1', ramp: ' 01' },
  { id: 'matrix', label: 'Matrix', sample: 'ｱｶｻﾀﾅ012', ramp: ' ｱｶｻﾀﾅﾊﾏﾔﾗﾜ0123456789' },
  { id: 'mytext', label: 'My text', sample: 'HELLO', ramp: null },
  { id: 'custom', label: 'Custom', sample: 'your ramp', ramp: null }
];

const SWATCHES = [
  { name: 'Green', hex: '#33ff77', rgb: [51, 255, 119] },
  { name: 'Amber', hex: '#ffb000', rgb: [255, 176, 0] },
  { name: 'Cyan', hex: '#00e5ff', rgb: [0, 229, 255] },
  { name: 'White', hex: '#f0f2f5', rgb: [240, 242, 245] },
  { name: 'Magenta', hex: '#ff4fd8', rgb: [255, 79, 216] },
  { name: 'Violet', hex: '#a78bfa', rgb: [167, 139, 250] },
  { name: 'Red', hex: '#ff5252', rgb: [255, 82, 82] },
  { name: 'Gold', hex: '#ffd600', rgb: [255, 214, 0] }
];

const ANSI_16 = [
  [0, 0, 0], [128, 0, 0], [0, 128, 0], [128, 128, 0],
  [0, 0, 128], [128, 0, 128], [0, 128, 128], [192, 192, 192],
  [128, 128, 128], [255, 0, 0], [0, 255, 0], [255, 255, 0],
  [0, 0, 255], [255, 0, 255], [0, 255, 255], [255, 255, 255]
];

// The 16 Bayer thresholds average 7.5. Subtracting 8 gave the whole image a slight dark
// bias, so centre the offsets on their actual mean.
const BAYER_4X4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5
].map(value => (value - 7.5) / 16);
const BRAILLE_BITS = [0x01, 0x08, 0x02, 0x10, 0x04, 0x20, 0x40, 0x80];

const $ = id => document.getElementById(id);
const makeCanvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const resizeCanvas = (c, w, h) => { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return c; };

const out = $('out'), vctx = out.getContext('2d');
const art = makeCanvas(1, 1), ctx = art.getContext('2d');
const pip = $('pip'), pipCtx = pip.getContext('2d');
const FONT = 'bold 13px Consolas, "DejaVu Sans Mono", Menlo, monospace';
const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true });

// Camera permission and image decoding can finish out of order. Each new choice gets a
// request number so a late result cannot replace a more recent source.
let sourceRequest = 0;
let image = null, grid = null, stream = null, videoFileUrl = null;
let vfcHandle = 0, rafHandle = 0, demoRaf = 0, demoLast = 0, demoTime = 0;
let fileName = 'image', sourceKind = 'idle'; // 'idle' | 'demo' | 'image' | 'video' | 'camera'
let facing = 'user', mirrored = true, recorder = null;
let still = null, stillFromCamera = false, paused = false, artDirty = false;
let comparing = false, splitRatio = 0.5, gifRecording = false;
const demoCanvas = makeCanvas(320, 200), demoCtx = demoCanvas.getContext('2d', { willReadFrequently: true });

// Style state
let charMode = 'standard';
let colourMode = 'full';
let swatchRgb = [51, 255, 119];
let swatchHex = '#33ff77';
let edgesOn = false;

// Performance telemetry & smoothing
let smoothLow = null, smoothHigh = null;
const FRAME_MS = 1000 / 30;
let fpsCount, fpsLast, drawTimeAcc, slowStreak, fastStreak;
let liveLimit = Infinity, demoDue = 0, lastVideoTime = -1;

// Start a fresh measurement window after a source change or pause. Counting time spent in
// a hidden tab would make a healthy preview appear slow.
function resetTiming() {
  fpsLast = null;
  fpsCount = drawTimeAcc = slowStreak = fastStreak = 0;
  demoDue = demoLast = 0;
  lastVideoTime = -1;
}
resetTiming();

// Reuse working arrays and canvases across frames to reduce garbage collection. Canvas
// readback still creates fresh pixel data.
const origCanvas = makeCanvas(1, 1), origCtx = origCanvas.getContext('2d');
const smallCanvas = makeCanvas(1, 1), smallCtx = smallCanvas.getContext('2d', { willReadFrequently: true });
const brailleCanvas = makeCanvas(1, 1), brailleCtx = brailleCanvas.getContext('2d', { willReadFrequently: true });
const stepCanvases = [];

let grayBuf = new Float32Array(0), workBuf = new Float32Array(0), subBuf = new Float32Array(0);
let lettersBuf = new Uint8Array(0), colorsBuf = new Uint8ClampedArray(0), ansiBuf = new Uint8Array(0);
const histBuf = new Uint32Array(256);
let artImgData = null, artImg32 = null, artImgW = 0, artImgH = 0;
const IS_LE = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;

// Cache the opacity of each glyph separately from its colour. This lets every cell reuse
// the same shape even when the camera colours change each frame.
const glyphAtlasCache = new Map();
let activeAtlas, activeAtlasKey = '';

function buildGlyphAlpha(key, mode, chars) {
  // Count Unicode code points just as the drawing loop does. A character encoded by two
  // UTF-16 units should occupy only one slot in the sheet.
  const count = mode === 'braille' ? 256 : [...chars].length;
  const sheet = makeCanvas(CW * count, CH);
  const a = sheet.getContext('2d');
  if (mode === 'blocks') {
    // Font side bearings and line spacing leave seams around Unicode blocks.
    // Tile a small, low-contrast stipple all the way to each cell boundary.
    const order = [0, 2, 3, 1];
    for (let level = 1; level <= 4; level++) {
      const coverage = level / 4;
      for (let y = 0; y < CH; y++) {
        for (let x = 0; x < CW; x++) {
          const ink = order[(y % 2) * 2 + x % 2] < level ? 1 : 0;
          a.globalAlpha = coverage * 0.8 + ink * 0.2;
          a.fillRect(level * CW + x, y, 1, 1);
        }
      }
    }
  } else if (mode === 'braille') {
    a.fillStyle = '#fff';
    for (let mask = 1; mask < 256; mask++) {
      const gx = mask * CW;
      for (let bitIdx = 0; bitIdx < 8; bitIdx++) {
        if (mask & BRAILLE_BITS[bitIdx]) {
          const col = bitIdx % 2, row = (bitIdx / 2) | 0;
          a.fillRect(gx + col * 4 + 1, row * 3 + 1, 2, 2);
        }
      }
    }
  } else {
    a.font = FONT;
    a.textBaseline = 'top';
    a.fillStyle = '#fff';
    [...chars].forEach((c, i) => a.fillText(c, i * CW, 0, CW));
  }
  const rgba = a.getImageData(0, 0, CW * count, CH).data;
  // Skip transparent pixels when building the atlas. A sparse glyph like a period then
  // costs only a few writes per cell instead of 112 pixel checks on every frame.
  const alpha = [], positions = [], starts = new Uint32Array(count + 1);
  for (let k = 0; k < count; k++) {
    starts[k] = alpha.length;
    for (let y = 0; y < CH; y++) {
      for (let x = 0; x < CW; x++) {
        const value = rgba[((y * count + k) * CW + x) * 4 + 3];
        if (!value) continue;
        positions.push(y * CW + x);
        alpha.push(value);
      }
    }
  }
  starts[count] = alpha.length;
  const entry = {
    starts, alpha: Uint8Array.from(alpha), positions: Uint8Array.from(positions),
    offsets: new Uint32Array(alpha.length), width: 0
  };
  // Each change to a custom ramp can create a new atlas. Evict the oldest entry to bound
  // memory use during long editing sessions.
  if (glyphAtlasCache.size >= 16) glyphAtlasCache.delete(glyphAtlasCache.keys().next().value);
  glyphAtlasCache.set(key, entry);
  return entry;
}

function useAtlas(mode, chars) {
  const key = mode === 'braille' || mode === 'blocks' ? mode : chars;
  if (key === activeAtlasKey) return;
  activeAtlasKey = key;
  activeAtlas = glyphAtlasCache.get(key) || buildGlyphAlpha(key, mode, chars);
}

// The cell count alone misses very tall, narrow images. Cap pixel height too so the export
// canvas stays within the chosen 16,384-pixel limit.
function gridSize(w, h, cols) {
  for (;;) {
    const rows = Math.max(1, Math.floor(h * cols * CW / (w * CH) + 0.5));
    if (cols * rows <= MAX_CELLS && rows * CH <= 16384) return [cols, rows];
    if (cols === 1) return [1, Math.floor(16384 / CH)];
    cols--;
  }
}

function drawSourceTo(canvas, cctx, src, w, h, mirror) {
  resizeCanvas(canvas, w, h);
  cctx.setTransform(1, 0, 0, 1, 0, 0);
  cctx.fillStyle = '#000';
  cctx.fillRect(0, 0, w, h);
  if (mirror) { cctx.translate(w, 0); cctx.scale(-1, 1); }
  cctx.drawImage(src, 0, 0, w, h);
}

function shrink(src, sw, sh, cols, rows, mirror, isLiveVideo) {
  const maxStartW = isLiveVideo ? Math.min(sw, Math.max(cols * 4, 240)) : Math.max(1, Math.round(sw * Math.min(1, Math.sqrt(16e6 / (sw * sh)))));
  const maxStartH = isLiveVideo ? Math.min(sh, Math.max(rows * 4, 180)) : Math.max(1, Math.round(sh * Math.min(1, Math.sqrt(16e6 / (sw * sh)))));
  let c;
  // The demo already lives in a small canvas. Read it directly and only copy the original
  // when split comparison needs a second view.
  if (isLiveVideo && src === demoCanvas) {
    c = demoCanvas;
    if (comparing) drawSourceTo(origCanvas, origCtx, src, sw, sh, false);
  } else if (isLiveVideo) {
    const base = resizeCanvas(stepCanvases[0] || (stepCanvases[0] = makeCanvas(maxStartW, maxStartH)), maxStartW, maxStartH);
    drawSourceTo(base, base.getContext('2d'), src, maxStartW, maxStartH, mirror);
    c = base;
    if (comparing) drawSourceTo(origCanvas, origCtx, src, sw, sh, mirror);
  } else {
    drawSourceTo(origCanvas, origCtx, src, maxStartW, maxStartH, mirror);
    c = origCanvas;
  }

  let brailleData = null;
  if (charMode === 'braille') {
    const bw = cols * 2, bh = rows * 4;
    resizeCanvas(brailleCanvas, bw, bh);
    brailleCtx.imageSmoothingQuality = 'high';
    brailleCtx.drawImage(c, 0, 0, bw, bh);
    brailleData = brailleCtx.getImageData(0, 0, bw, bh).data;
  }

  let step = isLiveVideo ? 1 : 0;
  while (c.width > cols * 2 || c.height > rows * 2) {
    const nw = c.width > cols * 2 ? Math.ceil(c.width / 2) : c.width;
    const nh = c.height > rows * 2 ? Math.ceil(c.height / 2) : c.height;
    const n = resizeCanvas(stepCanvases[step] || (stepCanvases[step] = makeCanvas(nw, nh)), nw, nh);
    n.getContext('2d', { willReadFrequently: true }).drawImage(c, 0, 0, nw, nh);
    c = n;
    step++;
  }
  resizeCanvas(smallCanvas, cols, rows);
  smallCtx.imageSmoothingQuality = 'high';
  smallCtx.drawImage(c, 0, 0, cols, rows);
  return { rgb: smallCtx.getImageData(0, 0, cols, rows).data, brailleData, original: origCanvas, isLiveVideo };
}

function histogramBounds(gray, n) {
  histBuf.fill(0);
  for (let i = 0; i < n; i++) {
    const b = gray[i] < 0 ? 0 : gray[i] > 255 ? 255 : (gray[i] + 0.5) | 0;
    histBuf[b]++;
  }
  const lowTarget = Math.floor(0.02 * (n - 1));
  const highTarget = Math.floor(0.98 * (n - 1));
  let cum = 0, low = 0, high = 255, foundLow = false;
  for (let b = 0; b < 256; b++) {
    cum += histBuf[b];
    if (!foundLow && cum > lowTarget) { low = b; foundLow = true; }
    if (cum > highTarget) { high = b; break; }
  }
  return [low, high];
}

function nearestAnsi16(r, g, b) {
  let bestIdx = 0, bestDist = 1e9;
  for (let i = 0; i < 16; i++) {
    const dr = r - ANSI_16[i][0], dg = g - ANSI_16[i][1], db = b - ANSI_16[i][2];
    const d = dr * dr + dg * dg + db * db;
    if (d < bestDist) { bestDist = d; bestIdx = i; }
  }
  return bestIdx;
}

// Index zero is reserved for blank cells. Give custom ramps a leading space so the
// renderer and text export agree on the first visible character. Enforce the input limits
// here too because settings links bypass HTML maxlength.
function getActiveRamp() {
  if (charMode === 'mytext') {
    const phrase = $('mytext').value.slice(0, 64).trim() || 'HELLO WORLD';
    return ' ' + phrase;
  }
  if (charMode === 'custom') {
    const raw = $('customramp').value.slice(0, 96);
    if (!raw) return ' .:-=+*#%@';
    return raw.startsWith(' ') ? raw : ' ' + raw;
  }
  const found = CHAR_MODES.find(m => m.id === charMode);
  return (found && found.ramp) ? found.ramp : ' .:-=+*#%@';
}

// Keep the slider as the requested width. Only the live preview uses the temporary quality
// limit, and an active recorder keeps its current frame width.
function makeGrid(src, sw, sh, mirror, isLiveVideo = false) {
  const wanted = +$('cols').value;
  const recording = recorder && recorder.state !== 'inactive';
  const limit = recording ? grid.cols : isLiveVideo && $('autoq').checked ? liveLimit : Infinity;
  const [cols, rows] = gridSize(sw, sh, Math.min(limit, wanted));
  grid = {
    cols, rows, ...shrink(src, sw, sh, cols, rows, mirror && mirrored, isLiveVideo),
    name: (sourceKind === 'camera' || stillFromCamera) ? 'webcam' : fileName
  };
  updateStageInfo(cols, rows, wanted);
  draw();
}

// Update the label only when its contents change. Rewriting the same text on every camera
// frame can trigger unnecessary layout work.
function updateStageInfo(cols, rows, wanted) {
  const label = charMode === 'braille'
    ? `${cols}×${rows} · ${(cols * rows * 8).toLocaleString()} dots`
    : `${cols}×${rows} letters`;
  const note = (cols < wanted) ? ' (detail lowered)' : '';
  const prefix = sourceKind === 'camera'
    ? (paused ? 'PAUSED · ' : 'LIVE · ')
    : sourceKind === 'demo' ? (paused ? 'DEMO PAUSED · ' : 'DEMO · ') : '';
  const info = prefix + label + note;
  const status = $('gridinfo');
  if (status.textContent !== info) {
    status.textContent = info;
    status.dataset.short = cols + '×' + rows;
    status.title = info;
  }
}

// Pack each visible pixel into one 32-bit write. Channel order depends on the machine, so
// the same bytes must reach the canvas on either byte order.
function renderArtCanvas() {
  if (!grid) return;
  const { cols, rows, letters, chars, colors, mode } = grid;
  const w = cols * CW, h = rows * CH;
  useAtlas(mode, chars);
  resizeCanvas(art, w, h);
  if (!artImgData || artImgW !== w || artImgH !== h) {
    artImgData = ctx.createImageData(w, h);
    artImg32 = new Uint32Array(artImgData.data.buffer);
    artImgW = w; artImgH = h;
  }
  const black32 = IS_LE ? 0xff000000 : 0x000000ff;
  artImg32.fill(black32);

  const { starts, offsets, alpha, positions } = activeAtlas;
  if (activeAtlas.width !== w) {
    for (let j = 0; j < positions.length; j++) {
      offsets[j] = Math.floor(positions[j] / CW) * w + positions[j] % CW;
    }
    activeAtlas.width = w;
  }
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x, k = letters[i];
      if (!k) continue;
      const base = y * CH * w + x * CW;
      const r = colors[i * 4], g = colors[i * 4 + 1], b = colors[i * 4 + 2];
      const end = starts[k + 1];
      for (let j = starts[k]; j < end; j++) {
        const a = alpha[j];
        const red = (r * a + 127) / 255 | 0;
        const green = (g * a + 127) / 255 | 0;
        const blue = (b * a + 127) / 255 | 0;
        artImg32[base + offsets[j]] = IS_LE
          ? black32 | (blue << 16) | (green << 8) | red
          : black32 | (red << 24) | (green << 16) | (blue << 8);
      }
    }
  }
  ctx.putImageData(artImgData, 0, 0);
  artDirty = false;
}

// Apply levels and contrast to luminance before choosing symbols. Keeping the colour
// calculation separate lets brightness change the ink without changing the character ramp.
function processLuminanceArray(srcBuf, count, low, invRange, contrast, invert) {
  for (let i = 0; i < count; i++) {
    let v = ((srcBuf[i] - low) * invRange - 128) * contrast + 128;
    v = v < 0 ? 0 : v > 255 ? 255 : v;
    srcBuf[i] = invert ? 255 - v : v;
  }
}

// Read neighbouring values from a copy so earlier edits cannot affect later pixels.
// Braille uses this same filter on its individual dots, where the fine detail lives.
function sharpen(values, cols, rows, amount) {
  if (!amount || cols < 3 || rows < 3) return;
  const count = cols * rows;
  if (grayBuf.length < count) grayBuf = new Float32Array(count);
  grayBuf.set(values.subarray(0, count));
  const scale = amount * 0.25;
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      const i = y * cols + x;
      const lap = 4 * grayBuf[i] - grayBuf[i - 1] - grayBuf[i + 1] - grayBuf[i - cols] - grayBuf[i + cols];
      values[i] = Math.min(255, Math.max(0, grayBuf[i] + scale * lap));
    }
  }
}

function draw() {
  if (!grid) return;
  const { cols, rows, rgb, brailleData, isLiveVideo } = grid, n = cols * rows;
  const w = cols * CW, h = rows * CH;
  const contrast = +$('contrast').value, sharpness = +$('sharpness').value;
  const invert = $('invert').checked;
  let boost = +$('boost').value, low = 0, range = 255;

  // Braille can grow the scratch array to eight samples per cell. Check both capacities
  // independently when switching back to an ordinary character grid.
  if (grayBuf.length < n) grayBuf = new Float32Array(n);
  if (workBuf.length < n) workBuf = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const j = i * 4;
    grayBuf[i] = (299 * rgb[j] + 587 * rgb[j + 1] + 114 * rgb[j + 2]) / 1000;
  }

  if ($('auto').checked) {
    let [a, b] = histogramBounds(grayBuf, n);
    // Blend small exposure changes to reduce flicker. A jump of 64 or more in either bound
    // suggests a scene change, so use the new lighting immediately.
    if (isLiveVideo && !paused && smoothLow !== null &&
        Math.max(Math.abs(a - smoothLow), Math.abs(b - smoothHigh)) < 64) {
      a = smoothLow * 0.8 + a * 0.2;
      b = smoothHigh * 0.8 + b * 0.2;
    }
    smoothLow = a;
    smoothHigh = b;
    if (b - a >= 10) { low = a; range = b - a; }
    boost *= 255 / Math.max(b, 100) / 1.4;
  } else {
    smoothLow = smoothHigh = null;
  }

  const invRange = 255 / range;
  if (charMode !== 'braille' || !brailleData) {
    workBuf.set(grayBuf.subarray(0, n));
    processLuminanceArray(workBuf, n, low, invRange, contrast, invert);
    // Blocks retain solid contours. Sharpen their boundaries rather than
    // replacing entire cells with slash characters and exposing black gaps.
    const blocks = charMode === 'blocks';
    sharpen(workBuf, cols, rows, sharpness + (blocks && edgesOn ? 0.8 : 0));
    if (blocks) {
      // Colour already carries brightness. Lift the coverage curve so the
      // five block levels don't turn the darkest fifth of a portrait blank.
      for (let i = 0; i < n; i++) workBuf[i] = Math.sqrt(workBuf[i] * 255);
    }
  }

  const mode = charMode;
  const ramp = getActiveRamp();
  const rampArr = [...ramp];
  const chars = mode === 'braille' ? '' : ramp + EDGES;
  const setLen = rampArr.length;
  const ditherMode = $('dither').value;

  if (art.width !== w || art.height !== h) {
    if (!view.fitted && art.width && art.height) {
      view.x = out.clientWidth / 2 - (out.clientWidth / 2 - view.x) / art.width * w;
      view.y = out.clientHeight / 2 - (out.clientHeight / 2 - view.y) / art.height * h;
    }
    art.width = w; art.height = h;
  }

  if (lettersBuf.length < n) lettersBuf = new Uint8Array(n);
  if (colorsBuf.length < n * 4) colorsBuf = new Uint8ClampedArray(n * 4);
  if (ansiBuf.length < n) ansiBuf = new Uint8Array(n);
  const letters = lettersBuf, colors = colorsBuf, ansiIdx = ansiBuf;
  Object.assign(grid, { letters, colors, ansiIdx, chars, mode, _charArr: [...chars] });

  if (mode === 'braille' && brailleData) {
    const bw = cols * 2, bh = rows * 4, bn = bw * bh;
    if (subBuf.length < bn) subBuf = new Float32Array(bn);
    for (let i = 0; i < bn; i++) {
      const j = i * 4;
      subBuf[i] = (299 * brailleData[j] + 587 * brailleData[j + 1] + 114 * brailleData[j + 2]) / 1000;
    }
    processLuminanceArray(subBuf, bn, low, invRange, contrast, invert);
    sharpen(subBuf, bw, bh, sharpness);
    if (ditherMode === 'floyd') {
      for (let sy = 0; sy < bh; sy++) {
        const rowOff = sy * bw;
        for (let sx = 0; sx < bw; sx++) {
          const idx = rowOff + sx;
          const old = subBuf[idx] < 0 ? 0 : subBuf[idx] > 255 ? 255 : subBuf[idx];
          const val = old >= 128 ? 255 : 0;
          subBuf[idx] = val;
          const err = old - val;
          if (sx + 1 < bw) subBuf[idx + 1] += err * (7 / 16);
          if (sy + 1 < bh) {
            if (sx > 0) subBuf[idx + bw - 1] += err * (3 / 16);
            subBuf[idx + bw] += err * (5 / 16);
            if (sx + 1 < bw) subBuf[idx + bw + 1] += err * (1 / 16);
          }
        }
      }
    }
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        let mask = 0;
        for (let b = 0; b < 8; b++) {
          const sx = cx * 2 + (b % 2), sy = cy * 4 + ((b / 2) | 0);
          let v = subBuf[sy * bw + sx];
          if (ditherMode === 'bayer') v += BAYER_4X4[(sy & 3) * 4 + (sx & 3)] * 255;
          if (v >= 128) mask |= BRAILLE_BITS[b];
        }
        letters[cy * cols + cx] = mask;
      }
    }
  } else if (mode === 'mytext') {
    const phrase = [...($('mytext').value.slice(0, 64).trim() || 'HELLO WORLD')];
    for (let i = 0; i < n; i++) {
      letters[i] = workBuf[i] < 28 ? 0 : 1 + (i % phrase.length);
    }
  } else if (ditherMode === 'floyd' && setLen > 1) {
    grayBuf.set(workBuf.subarray(0, n));
    const step = 255 / (setLen - 1);
    for (let y = 0; y < rows; y++) {
      const rowOff = y * cols;
      for (let x = 0; x < cols; x++) {
        const i = rowOff + x;
        const old = grayBuf[i] < 0 ? 0 : grayBuf[i] > 255 ? 255 : grayBuf[i];
        // Round to the nearest level using the same spacing as the error calculation. The
        // old floor rule could pick a more distant shade and spread excess error to
        // neighbours.
        const k = Math.min(setLen - 1, Math.round(old / step));
        letters[i] = k;
        const err = old - k * step;
        if (x + 1 < cols) grayBuf[i + 1] += err * (7 / 16);
        if (y + 1 < rows) {
          if (x > 0) grayBuf[i + cols - 1] += err * (3 / 16);
          grayBuf[i + cols] += err * (5 / 16);
          if (x + 1 < cols) grayBuf[i + cols + 1] += err * (1 / 16);
        }
      }
    }
  } else if (ditherMode === 'bayer' && setLen > 1) {
    const scale = 255 / (setLen - 1);
    for (let y = 0; y < rows; y++) {
      const rowOff = y * cols, by = (y & 3) * 4;
      for (let x = 0; x < cols; x++) {
        const i = rowOff + x;
        const v = workBuf[i] + BAYER_4X4[by + (x & 3)] * scale;
        const clamped = v < 0 ? 0 : v > 255 ? 255 : v;
        // After the Bayer offset, round to a real shade level. This keeps solid highlights
        // and shadows from picking up stray dots.
        letters[i] = Math.min(setLen - 1, Math.round(clamped / scale));
      }
    }
  } else {
    for (let i = 0; i < n; i++) {
      letters[i] = Math.min(setLen - 1, Math.floor(workBuf[i] * setLen / 256));
    }
  }

  // Compare squared Sobel magnitudes to skip a square root per cell. Braille and Blocks
  // keep their own shapes instead of being replaced by line characters.
  if (mode !== 'braille' && mode !== 'blocks' && edgesOn && cols > 2 && rows > 2) {
    for (let y = 1; y < rows - 1; y++) {
      const rowOff = y * cols;
      for (let x = 1; x < cols - 1; x++) {
        const i = rowOff + x;
        const a = workBuf[i - cols - 1], b = workBuf[i - cols], c = workBuf[i - cols + 1], d = workBuf[i - 1];
        const f = workBuf[i + 1], p = workBuf[i + cols - 1], q = workBuf[i + cols], r = workBuf[i + cols + 1];
        const gx = c + 2 * f + r - a - 2 * d - p, gy = p + 2 * q + r - a - 2 * b - c;
        if (gx * gx + gy * gy > 220 * 220) {
          letters[i] = setLen + (Math.round(Math.atan2(gy / CH, gx / CW) / (Math.PI / 4)) + 4) % 4;
        }
      }
    }
  }

  // Apply the brightness boost before reducing the palette so the selected colour mode
  // sees the adjusted RGB values.
  for (let i = 0; i < n; i++) {
    const j = i * 4;
    let red = Math.min(255, rgb[j] * boost);
    let green = Math.min(255, rgb[j + 1] * boost);
    let blue = Math.min(255, rgb[j + 2] * boost);
    const light = 0.299 * red + 0.587 * green + 0.114 * blue;

    if (colourMode === 'one') {
      const scale = Math.max(0.18, light / 255);
      red = swatchRgb[0] * scale;
      green = swatchRgb[1] * scale;
      blue = swatchRgb[2] * scale;
    } else if (colourMode === 'ansi16') {
      const idx = nearestAnsi16(red, green, blue);
      ansiIdx[i] = idx;
      [red, green, blue] = ANSI_16[idx];
    } else if (colourMode === 'gray4') {
      const q = Math.round(light / 85) * 85;
      red = green = blue = q;
    }
    colors[j] = red; colors[j + 1] = green; colors[j + 2] = blue; colors[j + 3] = 255;
  }

  // Defer rasterization until a preview or export needs it. A recorder reads the artwork
  // canvas directly, so it needs a fresh frame even when the zoomed view draws text.
  artDirty = true;
  if (recorder && recorder.state !== 'inactive') renderArtCanvas();

  if ($('save').disabled) {
    for (const id of ['save', 'savetxt', 'savehtml', 'saveansi', 'compare', 'copy', 'snap', 'savegif']) {
      $(id).disabled = false;
    }
  }
  show();
}

// Zoom, pan, and split compare
const view = { x: 0, y: 0, s: 1, fitted: true };
const fitScale = () => (!art.width || !art.height || !out.clientWidth || !out.clientHeight)
  ? 1 : Math.min(out.clientWidth / art.width, out.clientHeight / art.height);
const inside = (offset, size, room) =>
  size <= room ? (room - size) / 2 : Math.min(0, Math.max(room - size, offset));

function clamp() {
  view.x = inside(view.x, art.width * view.s, out.clientWidth);
  view.y = inside(view.y, art.height * view.s, out.clientHeight);
}

function drawGlyphView(vw, vh, cw, ch) {
  const { cols, rows, letters, colors, mode, _charArr } = grid;
  const startY = Math.max(0, Math.floor(-view.y / ch));
  const endY = Math.min(rows, Math.ceil((vh - view.y) / ch));
  const startX = Math.max(0, Math.floor(-view.x / cw));
  const endX = Math.min(cols, Math.ceil((vw - view.x) / cw));

  if (mode === 'braille') {
    for (let y = startY; y < endY; y++) {
      for (let x = startX; x < endX; x++) {
        const idx = y * cols + x, k = letters[idx];
        if (!k) continue;
        const ci = idx * 4;
        vctx.fillStyle = `rgb(${colors[ci]},${colors[ci + 1]},${colors[ci + 2]})`;
        for (let b = 0; b < 8; b++) {
          if (k & BRAILLE_BITS[b]) {
            vctx.fillRect(x * CW + (b % 2) * 4 + 1, y * CH + ((b / 2) | 0) * 3 + 1, 2, 2);
          }
        }
      }
    }
    return;
  }

  vctx.font = FONT;
  vctx.textBaseline = 'top';
  for (let y = startY; y < endY; y++) {
    for (let x = startX; x < endX; x++) {
      const n = y * cols + x, k = letters[n];
      if (!k) continue;
      vctx.fillStyle = `rgb(${colors[n * 4]},${colors[n * 4 + 1]},${colors[n * 4 + 2]})`;
      vctx.fillText(_charArr[k] || '', x * CW, y * CH, CW);
    }
  }
}

function show() {
  if (!grid) return;
  const vw = out.clientWidth, vh = out.clientHeight;
  // Limit the live backing canvas on high-density phones to reduce pixel work. The full
  // artwork and saved PNG dimensions remain independent of this display limit.
  const dpr = grid.isLiveVideo && phoneLayout.matches
    ? Math.min(devicePixelRatio || 1, 2, Math.sqrt(2e6 / (vw * vh)))
    : devicePixelRatio || 1;
  if (!vw || !vh) return;
  const pw = Math.round(vw * dpr), ph = Math.round(vh * dpr);
  if (out.width !== pw || out.height !== ph) { out.width = pw; out.height = ph; }
  if (view.fitted) view.s = fitScale();
  clamp();
  const zoom = Math.round(view.s * 100) + '%';
  if ($('zoom').value !== zoom) $('zoom').value = zoom;
  vctx.setTransform(1, 0, 0, 1, 0, 0);
  vctx.fillStyle = '#000';
  vctx.fillRect(0, 0, pw, ph);

  const k = view.s * dpr, cw = CW * view.s, ch = CH * view.s;
  const drawAscii = () => {
    vctx.setTransform(k, 0, 0, k, view.x * dpr, view.y * dpr);
    // A slight zoom used to trigger thousands of text calls per live frame. Reuse the
    // raster through 2x for motion and at every scale for the seamless Blocks pattern.
    if (grid.mode === 'blocks' || k <= 1 || (grid.isLiveVideo && k <= 2)) {
      if (artDirty) renderArtCanvas();
      vctx.imageSmoothingQuality = grid.isLiveVideo && grid.mode !== 'blocks' ? 'low' : 'high';
      vctx.drawImage(art, 0, 0);
    } else {
      drawGlyphView(vw, vh, cw, ch);
    }
  };

  if (comparing) {
    const splitX = Math.round(pw * splitRatio);
    vctx.save();
    vctx.beginPath();
    vctx.rect(0, 0, splitX, ph);
    vctx.clip();
    vctx.setTransform(k, 0, 0, k, view.x * dpr, view.y * dpr);
    vctx.drawImage(grid.original, 0, 0, art.width, art.height);
    vctx.restore();

    vctx.save();
    vctx.beginPath();
    vctx.rect(splitX, 0, pw - splitX, ph);
    vctx.clip();
    drawAscii();
    vctx.restore();
    return;
  }
  drawAscii();
}

let queued = false;
function showSoon() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; show(); });
}

function zoomAt(px, py, factor) {
  if (!grid) return;
  const fit = fitScale(), cur = view.s || fit;
  const s = Math.min(Math.max(8, fit), Math.max(fit, cur * factor));
  view.x = px - (px - view.x) / cur * s;
  view.y = py - (py - view.y) / cur * s;
  view.s = s;
  view.fitted = s <= fit;
  clamp();
  showSoon();
}
const zoomCentre = f => zoomAt(out.clientWidth / 2, out.clientHeight / 2, f);
function pan(dx, dy) { if (!grid) return; view.x += dx; view.y += dy; clamp(); showSoon(); }
function fitView() { view.fitted = true; show(); }

out.addEventListener('wheel', e => {
  e.preventDefault();
  zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * (e.deltaMode ? 16 : 1) * 0.002));
}, { passive: false });

const fingers = new Map();
out.onpointerdown = e => { out.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.offsetX, e.offsetY]); };
out.onpointerup = out.onpointercancel = out.onlostpointercapture = e => fingers.delete(e.pointerId);
out.onpointermove = e => {
  const old = fingers.get(e.pointerId);
  if (!old) return;
  const now = [e.offsetX, e.offsetY];
  fingers.set(e.pointerId, now);
  const other = [...fingers].find(([id]) => id !== e.pointerId);
  if (!other) return pan(now[0] - old[0], now[1] - old[1]);
  const [ox, oy] = other[1];
  pan((now[0] - old[0]) / 2, (now[1] - old[1]) / 2);
  zoomAt((now[0] + ox) / 2, (now[1] + oy) / 2,
    Math.hypot(now[0] - ox, now[1] - oy) / (Math.hypot(old[0] - ox, old[1] - oy) || 1));
};

let draggingSplit = false;
$('splithandle').onpointerdown = e => {
  draggingSplit = true;
  e.stopPropagation();
  $('splithandle').setPointerCapture(e.pointerId);
};
$('splithandle').onpointermove = e => {
  if (!draggingSplit) return;
  const rect = $('canvaswrap').getBoundingClientRect();
  splitRatio = Math.min(0.95, Math.max(0.05, (e.clientX - rect.left) / Math.max(1, rect.width)));
  $('splithandle').style.left = `${splitRatio * 100}%`;
  showSoon();
};
$('splithandle').onpointerup = $('splithandle').onpointercancel = $('splithandle').onlostpointercapture = () => { draggingSplit = false; };

$('zin').onclick = () => zoomCentre(1.25);
$('zout').onclick = () => zoomCentre(0.8);
$('fit').onclick = fitView;
onkeydown = e => {
  if ($('tour').open) return;
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) || e.ctrlKey || e.metaKey) return;
  if (e.key === ' ' && (sourceKind === 'camera' || sourceKind === 'video' || sourceKind === 'demo')) {
    e.preventDefault();
    $('freeze').click();
    return;
  }
  const act = {
    '+': () => zoomCentre(1.25), '=': () => zoomCentre(1.25), '-': () => zoomCentre(0.8), '0': fitView,
    ArrowLeft: () => pan(60, 0), ArrowRight: () => pan(-60, 0), ArrowUp: () => pan(0, 60), ArrowDown: () => pan(0, -60)
  }[e.key];
  if (act) { e.preventDefault(); act(); }
};
// Toolbars, snapshots and rotation can resize the canvas without resizing the stage.
new ResizeObserver(showSoon).observe($('canvaswrap'));

const phoneLayout = matchMedia('(max-width:900px), (pointer:coarse)');
// Narrow screens put secondary exports in More so wrapping buttons cannot shrink the
// preview. Keep the expanded state in sync when the menu closes.
function closeExports() {
  if ($('more').getAttribute('aria-expanded') === 'true') $('more').setAttribute('aria-expanded', 'false');
}
$('more').onclick = () => {
  const open = $('more').getAttribute('aria-expanded') === 'true';
  $('more').setAttribute('aria-expanded', String(!open));
};
document.addEventListener('click', event => {
  if (!$('more').contains(event.target)) closeExports();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && $('more').getAttribute('aria-expanded') === 'true') {
    closeExports();
    $('more').focus();
  }
});
// Move the same snapshot strip into the scrolling controls on phones. New captures then
// leave the preview height alone. Fullscreen needs the strip inside the stage.
function placeSnapshots() {
  closeExports();
  if (phoneLayout.matches && !document.fullscreenElement) {
    $('source-group').after($('snapstrip'));
  } else {
    $('exportbar').before($('snapstrip'));
  }
}
placeSnapshots();
phoneLayout.addEventListener('change', placeSnapshots);
matchMedia('(orientation:portrait)').addEventListener('change', closeExports);

// Some phone keyboards shrink only the visual viewport. Use that height while editing and
// scroll the field into view without moving the preview off screen.
function fitKeyboard() {
  const viewport = window.visualViewport;
  const field = document.activeElement;
  const editing = phoneLayout.matches && field?.matches('input[type=text]');
  if (editing && viewport && Math.abs(viewport.scale - 1) < 0.01 && viewport.height < window.innerHeight - 80) {
    document.body.style.setProperty('--visible-height', viewport.height + 'px');
  } else {
    document.body.style.removeProperty('--visible-height');
  }
  if (editing) field.scrollIntoView({ block: 'nearest' });
}
window.visualViewport?.addEventListener('resize', fitKeyboard);
document.addEventListener('focusout', () => requestAnimationFrame(fitKeyboard));

function convertImage() {
  if (still) {
    const mirrorNow = stillFromCamera && $('mirror').checked;
    makeGrid(still, still.width, still.height, mirrorNow, false);
  } else if (sourceKind === 'demo') {
    makeGrid(demoCanvas, demoCanvas.width, demoCanvas.height, false, !paused);
  } else if (!stream && image) {
    makeGrid(image, image.naturalWidth, image.naturalHeight, false, false);
  }
}

// Built-in animation shown on launch and when Demo is selected.
function drawDemoFrame(t) {
  const w = demoCanvas.width, h = demoCanvas.height;
  const grad = demoCtx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#071422');
  grad.addColorStop(0.5, '#10243a');
  grad.addColorStop(1, '#1a1130');
  demoCtx.fillStyle = grad;
  demoCtx.fillRect(0, 0, w, h);

  demoCtx.strokeStyle = 'rgba(45, 212, 191, 0.32)';
  demoCtx.lineWidth = 1.5;
  for (let row = 0; row < 6; row++) {
    const yBase = 122 + row * 14;
    demoCtx.beginPath();
    for (let x = 0; x <= w; x += 16) {
      const y = yBase + Math.sin(x * 0.03 + t * 2.1 + row * 0.7) * 5;
      if (x === 0) demoCtx.moveTo(x, y);
      else demoCtx.lineTo(x, y);
    }
    demoCtx.stroke();
  }

  for (let k = 0; k < 3; k++) {
    const ang = t * 1.15 + k * ((Math.PI * 2) / 3);
    const ox = w * 0.5 + Math.cos(ang) * 95;
    const oy = h * 0.45 + Math.sin(ang * 1.3) * 38;
    const rad = 14 + Math.sin(ang + 1) * 4;
    const orb = demoCtx.createRadialGradient(ox - 4, oy - 4, 2, ox, oy, rad);
    const hues = ['#33ff77', '#ffb000', '#ff4fd8'];
    orb.addColorStop(0, '#ffffff');
    orb.addColorStop(0.4, hues[k]);
    orb.addColorStop(1, 'rgba(0,0,0,0)');
    demoCtx.fillStyle = orb;
    demoCtx.beginPath();
    demoCtx.arc(ox, oy, rad, 0, Math.PI * 2);
    demoCtx.fill();
  }

  const cx = w * 0.5 + Math.sin(t * 0.7) * 26;
  const cy = h * 0.43 + Math.cos(t * 0.9) * 10;
  const r = 48;
  const sphere = demoCtx.createRadialGradient(cx - 16, cy - 16, 6, cx, cy, r);
  sphere.addColorStop(0, '#ffffff');
  sphere.addColorStop(0.32, '#42f5d4');
  sphere.addColorStop(0.75, '#1b64c7');
  sphere.addColorStop(1, '#09111f');
  demoCtx.fillStyle = sphere;
  demoCtx.beginPath();
  demoCtx.arc(cx, cy, r, 0, Math.PI * 2);
  demoCtx.fill();

  demoCtx.save();
  demoCtx.translate(cx, cy);
  demoCtx.rotate(Math.sin(t * 0.6) * 0.35);
  demoCtx.strokeStyle = 'rgba(255, 214, 102, 0.85)';
  demoCtx.lineWidth = 4;
  demoCtx.beginPath();
  demoCtx.ellipse(0, 0, 74, 20, 0, 0, Math.PI * 2);
  demoCtx.stroke();
  demoCtx.restore();
}

function stopDemo() {
  if (demoRaf) cancelAnimationFrame(demoRaf);
  demoRaf = 0;
}

function demoLoop(now) {
  if (sourceKind !== 'demo' || paused || document.hidden) { demoRaf = 0; return; }
  if (now + 1 >= demoDue) {
    // Advance the target time by one frame interval to avoid accumulating rounding drift.
    // After a long stall, resume from now instead of rendering missed frames in a burst.
    demoDue = (demoDue && now + 1 < demoDue + FRAME_MS ? demoDue : now) + FRAME_MS;
    const start = performance.now();
    const dt = demoLast ? Math.min(0.1, (now - demoLast) / 1000) : 0.033;
    demoLast = now;
    demoTime += dt;
    drawDemoFrame(demoTime);
    makeGrid(demoCanvas, demoCanvas.width, demoCanvas.height, false, true);
    recordFpsSample(now, performance.now() - start);
  }
  demoRaf = requestAnimationFrame(demoLoop);
}

// Derive every source highlight from the same state. A fixed camera highlight used to stay
// visible even while a file or the demo was on screen.
function setSourceKind(kind) {
  hideEditTip();
  sourceKind = kind;
  const active = kind === 'camera' ? 'cam' : kind === 'demo' ? 'demobtn'
    : kind === 'image' || kind === 'video' ? 'file-source' : null;
  for (const id of ['cam', 'demobtn', 'file-source']) {
    $(id).classList.toggle('active', id === active);
    if (id === 'file-source') $('file').setAttribute('aria-current', String(id === active));
    else $(id).setAttribute('aria-pressed', String(id === active));
  }
}

function startDemo() {
  sourceRequest++;
  stopVideoSource();
  stopDemo();
  still = null;
  stillFromCamera = false;
  image = null;
  setSourceKind('demo');
  applySourceDefaults(sourceKind);
  fileName = 'demo';
  paused = false;
  view.fitted = true;
  setComparison(false);
  $('freeze').textContent = 'Freeze';
  $('freeze').disabled = false;
  $('flip').disabled = true;
  $('record').disabled = true;
  $('msg').textContent = '';
  pip.hidden = true;
  resetTiming();
  drawDemoFrame(demoTime);
  makeGrid(demoCanvas, demoCanvas.width, demoCanvas.height, false, true);
  demoRaf = requestAnimationFrame(demoLoop);
}

function cancelVideoLoop() {
  if (vfcHandle && video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(vfcHandle);
  if (rafHandle) cancelAnimationFrame(rafHandle);
  vfcHandle = rafHandle = 0;
}

// The first callback starts the clock. Only later callbacks complete intervals, so
// counting the first one would add a phantom frame to the first FPS reading.
function recordFpsSample(now, drawMs) {
  if (fpsLast === null) { fpsLast = now; return; }
  fpsCount++;
  drawTimeAcc += drawMs;
  const elapsed = now - fpsLast;
  if (elapsed < 1000) return;
  const currentFps = Math.round(fpsCount * 1000 / elapsed);
  const avgMs = drawTimeAcc / fpsCount;
  $('fps').textContent = `${currentFps} fps · ${avgMs.toFixed(1)} ms`;
  fpsCount = drawTimeAcc = 0;
  fpsLast = now;

  // Leave detail alone during capture. Otherwise wait for two slow windows to reduce width
  // and four fast ones to recover it. The wider recovery margin prevents oscillation
  // around the frame budget.
  if (!$('autoq').checked || paused || gifRecording || (recorder && recorder.state !== 'inactive')) {
    slowStreak = fastStreak = 0;
    return;
  }
  const wanted = +$('cols').value;
  const cols = Math.min(wanted, liveLimit, grid.cols);
  slowStreak = avgMs > FRAME_MS * 0.9 ? slowStreak + 1 : 0;
  fastStreak = avgMs < FRAME_MS * 0.5 ? fastStreak + 1 : 0;
  if (slowStreak >= 2 && cols > 60) {
    liveLimit = Math.max(60, Math.floor(cols * 0.85 / 5) * 5);
    slowStreak = 0;
  } else if (fastStreak >= 4 && liveLimit < wanted) {
    liveLimit = Math.min(wanted, liveLimit + 10);
    fastStreak = 0;
  }
}

// On browsers without video frame callbacks the display may refresh faster than playback.
// Skip unchanged timestamps and include the camera thumbnail in the measured work.
function onVideoFrame(now) {
  if ((sourceKind !== 'camera' && sourceKind !== 'video') || paused || document.hidden) return;
  if (video.readyState >= 2 && video.videoWidth &&
      (video.requestVideoFrameCallback || video.currentTime !== lastVideoTime)) {
    lastVideoTime = video.currentTime;
    const start = performance.now();
    const mirrorNow = sourceKind === 'camera' && $('mirror').checked;
    makeGrid(video, video.videoWidth, video.videoHeight, mirrorNow, true);
    updatePip();
    recordFpsSample(now, performance.now() - start);
  }
  scheduleVideoFrame();
}

// Allow only one outstanding callback. Resume and visibility events can both request a
// restart and would otherwise create parallel render loops.
function scheduleVideoFrame() {
  if (vfcHandle || rafHandle) return;
  if ((sourceKind !== 'camera' && sourceKind !== 'video') || paused || document.hidden) return;
  if (video.requestVideoFrameCallback) {
    vfcHandle = video.requestVideoFrameCallback(now => { vfcHandle = 0; onVideoFrame(now); });
  } else {
    rafHandle = requestAnimationFrame(now => { rafHandle = 0; onVideoFrame(now); });
  }
}

document.addEventListener('visibilitychange', () => {
  if (paused) return;
  if (sourceKind === 'demo') {
    if (document.hidden) stopDemo();
    else { resetTiming(); demoRaf = requestAnimationFrame(demoLoop); }
    return;
  }
  if (sourceKind !== 'camera' && sourceKind !== 'video') return;
  if (document.hidden) cancelVideoLoop();
  else { resetTiming(); scheduleVideoFrame(); }
});

function grabFrame() {
  if (sourceKind === 'demo') {
    still = makeCanvas(demoCanvas.width, demoCanvas.height);
    still.getContext('2d').drawImage(demoCanvas, 0, 0);
    stillFromCamera = false;
    return;
  }
  if (!video.videoWidth) return;
  still = makeCanvas(video.videoWidth, video.videoHeight);
  still.getContext('2d').drawImage(video, 0, 0);
  stillFromCamera = sourceKind === 'camera';
}

$('freeze').onclick = () => {
  hideEditTip();
  paused = !paused;
  if (sourceKind === 'demo') {
    if (paused) { stopDemo(); grabFrame(); convertImage(); $('fps').textContent = 'Paused'; }
    else { still = null; resetTiming(); demoRaf = requestAnimationFrame(demoLoop); }
    $('freeze').textContent = paused ? 'Resume' : 'Freeze';
    return;
  }
  if (sourceKind === 'video') {
    if (paused) video.pause();
    else video.play().catch(() => {});
  }
  // Hide the live thumbnail before displaying the captured frame. It would otherwise
  // remain over the still until playback resumed.
  if (paused) { cancelVideoLoop(); updatePip(); grabFrame(); convertImage(); $('fps').textContent = 'Paused'; }
  else { still = null; resetTiming(); scheduleVideoFrame(); }
  $('freeze').textContent = paused ? 'Resume' : 'Freeze';
};

// Detach file callbacks before unloading the video so an old load or error event cannot
// restart rendering or tear down the next source.
function stopVideoSource() {
  video.onloadeddata = video.onerror = null;
  liveLimit = Infinity;
  if (recorder && recorder.state !== 'inactive') recorder.stop();
  cancelVideoLoop();
  if (stream) {
    if (!paused) grabFrame();
    stream.getTracks().forEach(t => t.stop());
    stream = null;
  }
  if (videoFileUrl) {
    URL.revokeObjectURL(videoFileUrl);
    videoFileUrl = null;
    video.pause();
    video.removeAttribute('src');
    video.load();
  }
  setSourceKind('idle');
  video.srcObject = null;
  video.loop = false;
  paused = false;
  smoothLow = smoothHigh = null;
  $('freeze').textContent = 'Freeze';
  $('freeze').disabled = $('flip').disabled = $('record').disabled = true;
  $('fps').textContent = '';
  $('cam').textContent = 'Use camera';
  pip.hidden = true;
}

async function startCamera(switching = false) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    $('msg').textContent = 'Webcam requires a supported browser and a secure (HTTPS or localhost) page.';
    return;
  }
  const request = ++sourceRequest;
  $('cam').disabled = true;
  try {
    stopDemo();
    stopVideoSource();
    const acquired = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: facing,
        width: { ideal: 640 },
        height: { ideal: 360 },
        frameRate: { ideal: 30 }
      }
    });
    // A camera may become available after the user has moved on. Release its tracks
    // immediately so the unused device does not keep capturing.
    if (request !== sourceRequest) {
      acquired.getTracks().forEach(track => track.stop());
      return;
    }
    stream = acquired;
    setSourceKind('camera');
    mirrored = stream.getVideoTracks()[0].getSettings().facingMode !== 'environment';
    video.srcObject = stream;
    await video.play();
    if (request !== sourceRequest) return;
    if (!switching) applySourceDefaults(sourceKind);
    setComparison(false);
    $('cam').textContent = 'Stop camera';
    $('msg').textContent = '';
    view.fitted = true;
    still = null;
    stillFromCamera = false;
    smoothLow = smoothHigh = null;
    resetTiming();
    $('fps').textContent = 'Starting…';
    $('freeze').disabled = $('flip').disabled = $('record').disabled = false;
    scheduleVideoFrame();
  } catch (e) {
    if (request !== sourceRequest) return;
    stopVideoSource();
    if (image) setSourceKind('image');
    else if (!still) startDemo();
    const name = e && e.name;
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      $('msg').textContent = 'Camera permission was blocked. Allow camera access in your browser address bar, then click Use camera again.';
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      $('msg').textContent = 'No camera was found on this device. Connect a webcam or open a photo/video instead.';
    } else {
      $('msg').textContent = 'Camera could not start. Close other apps using the webcam and try again.';
    }
  } finally {
    $('cam').disabled = false;
  }
}

$('cam').onclick = () => {
  if (!stream) return startCamera();
  sourceRequest++;
  stopVideoSource();
  if (still) convertImage();
};
$('demobtn').onclick = () => startDemo();

function loadFile(f) {
  if (!f) return;
  const request = ++sourceRequest;
  if (f.type && f.type.startsWith('video/')) {
    stopDemo();
    stopVideoSource();
    still = null;
    stillFromCamera = false;
    image = null;
    setSourceKind('video');
    fileName = f.name.replace(/\.[^.]+$/, '') || 'video';
    $('openlabel').textContent = 'Change photo/video';
    videoFileUrl = URL.createObjectURL(f);
    video.src = videoFileUrl;
    video.loop = true;
    // Apply video defaults once the first frame is ready. Clearing the handler prevents
    // later loads from overwriting manual adjustments.
    video.onloadeddata = () => {
      video.onloadeddata = null;
      applySourceDefaults(sourceKind);
      view.fitted = true;
      setComparison(false);
      $('freeze').disabled = $('record').disabled = false;
      $('flip').disabled = true;
      $('msg').textContent = '';
      resetTiming();
      video.play().catch(() => {});
      scheduleVideoFrame();
    };
    video.onerror = () => {
      stopVideoSource();
      $('msg').textContent = 'That video format could not be played in this browser.';
    };
    return;
  }

  const img = new Image(), url = URL.createObjectURL(f);
  img.onload = () => {
    if (request !== sourceRequest) { URL.revokeObjectURL(url); return; }
    stopDemo();
    stopVideoSource();
    still = null;
    stillFromCamera = false;
    image = img;
    setSourceKind('image');
    $('msg').textContent = '';
    applySourceDefaults(sourceKind);
    $('openlabel').textContent = 'Change photo/video';
    fileName = f.name.replace(/\.[^.]+$/, '') || 'image';
    view.fitted = true;
    setComparison(false);
    pip.hidden = true;
    smoothLow = smoothHigh = null;
    convertImage();
    URL.revokeObjectURL(url);
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    if (request !== sourceRequest) return;
    $('msg').textContent = 'That file could not be read as an image.';
  };
  img.src = url;
}

$('file').onchange = e => { loadFile(e.target.files[0]); e.target.value = ''; };
document.ondragover = e => e.preventDefault();
document.ondrop = e => {
  e.preventDefault();
  if (e.dataTransfer && e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]);
};
document.addEventListener('paste', e => {
  const items = e.clipboardData && e.clipboardData.items;
  if (!items) return;
  for (const item of items) {
    if (item.type.startsWith('image/')) {
      const f = item.getAsFile();
      if (f) { loadFile(f); break; }
    }
  }
});

function updatePip() {
  const showPip = $('showpip').checked && (sourceKind === 'camera' || sourceKind === 'video') && !paused && video.videoWidth;
  pip.hidden = !showPip;
  if (!showPip) return;
  const pw = 144, ph = Math.max(1, Math.round(pw * video.videoHeight / video.videoWidth));
  resizeCanvas(pip, pw, ph);
  pipCtx.setTransform(1, 0, 0, 1, 0, 0);
  if (sourceKind === 'camera' && $('mirror').checked && mirrored) {
    pipCtx.translate(pw, 0);
    pipCtx.scale(-1, 1);
  }
  pipCtx.drawImage(video, 0, 0, pw, ph);
}

// Snapshots
$('snap').onclick = () => {
  if (!grid) return;
  if (artDirty) renderArtCanvas();
  const dataUrl = art.toDataURL('image/png');
  const strip = $('snapstrip');
  strip.hidden = false;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'snap-item';
  btn.title = 'Click to download PNG';
  const thumb = document.createElement('img');
  thumb.src = dataUrl;
  thumb.alt = 'Snapshot';
  btn.appendChild(thumb);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  btn.onclick = () => {
    Object.assign(document.createElement('a'), { download: `${grid.name}_${stamp}.png`, href: dataUrl }).click();
  };
  strip.prepend(btn);
  while (strip.children.length > 12) strip.lastChild.remove();
};

// Dynamic UI controls
function syncAppearance() {
  out.classList.toggle('glow', $('glow').checked);
  out.style.setProperty('--glow-color', colourMode === 'one' ? swatchHex : 'var(--accent)');
  $('scanlineoverlay').hidden = !$('scanlines').checked;
  $('mytext-wrap').hidden = charMode !== 'mytext';
  $('custom-wrap').hidden = charMode !== 'custom';
}

function renderCharCards() {
  const container = $('charcards');
  container.innerHTML = '';
  for (const m of CHAR_MODES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'char-card' + (charMode === m.id ? ' active' : '');
    btn.dataset.char = m.id;
    btn.innerHTML = `<strong>${m.label}</strong><code>${m.sample}</code>`;
    btn.onclick = () => {
      const prev = charMode;
      charMode = m.id;
      renderCharCards();
      syncAppearance();
      if ((prev === 'braille') !== (charMode === 'braille')) convertImage();
      else draw();
    };
    container.appendChild(btn);
  }
}

function renderSwatches() {
  const container = $('swatches');
  container.hidden = colourMode !== 'one';
  container.innerHTML = '';
  for (const sw of SWATCHES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch' + (swatchHex === sw.hex ? ' active' : '');
    btn.style.backgroundColor = sw.hex;
    btn.title = sw.name;
    btn.setAttribute('aria-label', sw.name);
    btn.onclick = () => {
      swatchHex = sw.hex;
      swatchRgb = sw.rgb;
      colourMode = 'one';
      renderSwatches();
      updateColourButtons();
      syncAppearance();
      draw();
    };
    container.appendChild(btn);
  }
}

function updateColourButtons() {
  document.querySelectorAll('#colourmodes button').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mode === colourMode);
  });
  $('swatches').hidden = colourMode !== 'one';
}

document.querySelectorAll('#colourmodes button').forEach(btn => {
  btn.onclick = () => {
    colourMode = btn.dataset.mode;
    updateColourButtons();
    renderSwatches();
    syncAppearance();
    draw();
  };
});

function updateEdgeButtons() {
  document.querySelectorAll('#edgetoggle button').forEach(btn => {
    btn.classList.toggle('active', (btn.dataset.edges === 'on') === edgesOn);
  });
}

document.querySelectorAll('#edgetoggle button').forEach(btn => {
  btn.onclick = () => {
    edgesOn = btn.dataset.edges === 'on';
    updateEdgeButtons();
    draw();
  };
});

// Apply a profile once when a source opens or Reset is pressed. Photos can afford more
// columns and error diffusion. Moving sources start lighter to keep up with playback.
let nextSourceSettings = null;
function applySourceDefaults(kind, reset = false) {
  const photo = kind === 'image';
  const defaults = {
    cols: photo ? 250 : kind === 'camera' ? 135 : 150,
    boost: 1.4, contrast: 1.1, sharpness: photo ? 0.7 : 0.5,
    dither: photo ? 'floyd' : 'off', auto: true, autoq: !photo,
    charMode: 'standard', colourMode: 'full', swatchHex: '#33ff77',
    mirror: true, edgesOn: false, invert: false, glow: false, scanlines: false
  };
  smoothLow = smoothHigh = null;
  applySettings(reset ? defaults : { ...defaults, ...nextSourceSettings }, false);
  nextSourceSettings = null;
}

// Apply source settings without drawing the previous grid. A preset selected during
// editing still redraws immediately, while a shared link can wait for the first frame.
function applySettings(s, render = true) {
  if (render && !grid) nextSourceSettings = s;
  const prevChar = charMode;
  if (s.charMode) charMode = s.charMode;
  if (s.colourMode) colourMode = s.colourMode;
  if (s.swatchHex) {
    const sw = SWATCHES.find(x => x.hex.toLowerCase() === s.swatchHex.toLowerCase());
    if (sw) { swatchHex = sw.hex; swatchRgb = sw.rgb; }
  }
  if (s.cols !== undefined && (!render || !$('cols').disabled)) { resetQuality(); $('cols').value = s.cols; }
  if (s.boost !== undefined) $('boost').value = s.boost;
  if (s.contrast !== undefined) $('contrast').value = s.contrast;
  if (s.sharpness !== undefined) $('sharpness').value = s.sharpness;
  if (s.dither !== undefined) $('dither').value = s.dither;
  if (s.edgesOn !== undefined) edgesOn = !!s.edgesOn;
  if (s.autoq !== undefined) $('autoq').checked = !!s.autoq;
  if (s.auto !== undefined) $('auto').checked = !!s.auto;
  if (s.mirror !== undefined) $('mirror').checked = !!s.mirror;
  if (s.invert !== undefined) $('invert').checked = !!s.invert;
  if (s.glow !== undefined) $('glow').checked = !!s.glow;
  if (s.scanlines !== undefined) $('scanlines').checked = !!s.scanlines;
  if (s.mytext !== undefined) $('mytext').value = s.mytext;
  if (s.customramp !== undefined) $('customramp').value = s.customramp;
  renderCharCards();
  renderSwatches();
  updateColourButtons();
  updateEdgeButtons();
  syncAppearance();
  showValues();
  if (!render) return;
  if ((prevChar === 'braille') !== (charMode === 'braille') || s.cols !== undefined) convertImage();
  else draw();
}

// Save the requested width and Auto quality setting together. A temporary slowdown should
// not lower the detail stored in a preset or shared link.
function currentSettings() {
  return {
    charMode, colourMode, swatchHex,
    cols: +$('cols').value, boost: +$('boost').value, contrast: +$('contrast').value,
    sharpness: +$('sharpness').value, dither: $('dither').value, edgesOn,
    auto: $('auto').checked, autoq: $('autoq').checked, mirror: $('mirror').checked, invert: $('invert').checked,
    glow: $('glow').checked, scanlines: $('scanlines').checked,
    mytext: $('mytext').value, customramp: $('customramp').value
  };
}

// Presets (localStorage)
function loadPresets() {
  try { return JSON.parse(localStorage.getItem(PRESET_KEY) || '[]'); } catch (_) { return []; }
}
function savePresets(list) {
  try { localStorage.setItem(PRESET_KEY, JSON.stringify(list)); } catch (_) {}
}
function renderPresets() {
  const list = loadPresets(), container = $('presetlist');
  container.innerHTML = '';
  for (const item of list) {
    const chip = document.createElement('span');
    chip.className = 'preset-chip';
    const applyBtn = document.createElement('button');
    applyBtn.type = 'button';
    applyBtn.textContent = item.name;
    applyBtn.onclick = () => applySettings(item.settings);
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.textContent = '×';
    delBtn.title = 'Delete preset';
    delBtn.onclick = () => {
      savePresets(loadPresets().filter(p => p.name !== item.name));
      renderPresets();
    };
    chip.append(applyBtn, delBtn);
    container.appendChild(chip);
  }
}
$('savepreset').onclick = () => {
  const name = $('presetname').value.trim();
  if (!name) return;
  const list = loadPresets().filter(p => p.name !== name);
  list.unshift({ name, settings: currentSettings() });
  savePresets(list.slice(0, 12));
  $('presetname').value = '';
  renderPresets();
};

function throttle(fn, ms) {
  let last = 0, timer = null;
  return () => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null; last = performance.now(); fn();
    }, Math.max(0, ms - (performance.now() - last)));
  };
}
const redraw = throttle(draw, 50), reconvert = throttle(convertImage, 50);

function showValues() {
  $('colsv').value = $('cols').value;
  $('boostv').value = (+$('boost').value).toFixed(1);
  $('contrastv').value = (+$('contrast').value).toFixed(1);
  $('sharpv').value = (+$('sharpness').value).toFixed(1);
}

// A manual width or Auto quality change supersedes the previous performance limit. Clear
// both streaks so stale samples cannot immediately undo the change.
function resetQuality() {
  liveLimit = Infinity;
  slowStreak = fastStreak = 0;
}
$('autoq').onchange = resetQuality;
$('cols').oninput = () => { resetQuality(); showValues(); reconvert(); };
for (const id of ['boost', 'contrast', 'sharpness']) {
  $(id).oninput = () => { showValues(); redraw(); };
}
$('mytext').oninput = $('customramp').oninput = () => redraw();

$('reset').onclick = () => {
  hideEditTip();
  applySourceDefaults(stillFromCamera ? 'camera' : sourceKind, true);
  $('showpip').checked = true;
  if (location.hash) {
    try { history.replaceState(null, '', location.pathname + location.search); } catch (_) {}
  }
  convertImage();
  updatePip();
};

for (const id of ['auto', 'invert', 'dither']) $(id).onchange = () => draw();
$('glow').onchange = $('scanlines').onchange = () => syncAppearance();
$('showpip').onchange = () => updatePip();
$('mirror').onchange = () => {
  updatePip();
  if (still && stillFromCamera) convertImage();
};

// Keep the divider, accessible button state and label together. A source change must clear
// all three or the preview can look stuck in comparison mode.
function setComparison(enabled) {
  hideEditTip();
  comparing = enabled;
  const label = comparing ? 'Show ASCII only' : 'Split compare';
  $('compare').querySelector('span').textContent = label;
  $('compare').title = label;
  $('compare').setAttribute('aria-pressed', String(comparing));
  $('splithandle').hidden = !comparing;
  $('splithandle').style.left = `${splitRatio * 100}%`;
}
$('compare').onclick = () => {
  setComparison(!comparing);
  if (comparing && sourceKind === 'demo' && !paused) {
    drawSourceTo(origCanvas, origCtx, demoCanvas, demoCanvas.width, demoCanvas.height, false);
  }
  if (comparing && (sourceKind === 'camera' || sourceKind === 'video') && !paused && video.videoWidth) {
    drawSourceTo(origCanvas, origCtx, video, video.videoWidth, video.videoHeight, sourceKind === 'camera' && $('mirror').checked && mirrored);
  }
  showSoon();
};
$('full').hidden = !document.fullscreenEnabled;
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await $('stage').requestFullscreen();
  } catch {
    $('msg').textContent = 'Fullscreen is unavailable in this browser.';
  }
};
document.addEventListener('fullscreenchange', () => {
  const label = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen';
  $('full').querySelector('span').textContent = label;
  $('full').title = label;
  placeSnapshots();
});

function download(name, blob) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { download: name, href: url }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('save').onclick = () => {
  if (!grid) return;
  if (artDirty) renderArtCanvas();
  art.toBlob(blob => {
    if (!blob) { $('msg').textContent = 'The PNG could not be created.'; return; }
    download(`${grid.name}_ascii.png`, blob);
  }, 'image/png');
};

function cellChar(gridObj, k) {
  if (gridObj.mode === 'braille') return String.fromCharCode(0x2800 + k);
  return (gridObj._charArr && gridObj._charArr[k]) || ' ';
}

function asciiText() {
  if (!grid) return '';
  const { cols, rows, letters } = grid;
  const lines = [];
  for (let y = 0; y < rows; y++) {
    let line = '';
    const off = y * cols;
    for (let x = 0; x < cols; x++) line += cellChar(grid, letters[off + x]);
    lines.push(line);
  }
  return lines.join('\n') + '\n';
}

$('savetxt').onclick = () => {
  if (!grid) return;
  download(`${grid.name}_ascii.txt`, new Blob([asciiText()], { type: 'text/plain;charset=utf-8' }));
};

function escapeHtml(ch) {
  if (ch === '&') return '&amp;';
  if (ch === '<') return '&lt;';
  if (ch === '>') return '&gt;';
  return ch;
}

$('savehtml').onclick = () => {
  if (!grid) return;
  const { cols, rows, letters, colors } = grid;
  const parts = [
    `<!doctype html><meta charset="utf-8"><title>${grid.name} — TermLens</title>`,
    `<style>body{margin:0;background:#000;display:grid;place-items:center;min-height:100vh}`,
    `pre{margin:16px;font:bold 11px/1.15 Consolas,"DejaVu Sans Mono",Menlo,monospace;letter-spacing:0}</style><pre>`
  ];
  for (let y = 0; y < rows; y++) {
    let curColor = '', run = '';
    const flush = () => {
      if (!run) return;
      if (curColor) parts.push(`<span style="color:${curColor}">${run}</span>`);
      else parts.push(run);
      run = '';
    };
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x, k = letters[i], ch = escapeHtml(cellChar(grid, k));
      if (!k) { flush(); curColor = ''; parts.push(ch); continue; }
      const ci = i * 4;
      const hex = '#' + ((1 << 24) + (colors[ci] << 16) + (colors[ci + 1] << 8) + colors[ci + 2]).toString(16).slice(1);
      if (hex !== curColor) { flush(); curColor = hex; }
      run += ch;
    }
    flush();
    parts.push('\n');
  }
  parts.push('</pre>');
  download(`${grid.name}_ascii.html`, new Blob([parts.join('')], { type: 'text/html;charset=utf-8' }));
};

$('saveansi').onclick = () => {
  if (!grid) return;
  const { cols, rows, letters, colors, ansiIdx } = grid;
  const lines = [];
  for (let y = 0; y < rows; y++) {
    let line = '', prev = '';
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x, k = letters[i], ch = cellChar(grid, k);
      if (!k) {
        if (prev) { line += '\x1b[0m'; prev = ''; }
        line += ch;
        continue;
      }
      const seq = colourMode === 'ansi16'
        ? `\x1b[${ansiIdx[i] >= 8 ? 90 + (ansiIdx[i] - 8) : 30 + ansiIdx[i]}m`
        : `\x1b[38;2;${colors[i * 4]};${colors[i * 4 + 1]};${colors[i * 4 + 2]}m`;
      if (seq !== prev) { line += seq; prev = seq; }
      line += ch;
    }
    if (prev) line += '\x1b[0m';
    lines.push(line);
  }
  download(`${grid.name}_ascii.ans`, new Blob([lines.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' }));
};

$('copy').onclick = async () => {
  const text = asciiText();
  if (!text) return;
  let ok = false;
  try {
    if (!navigator.clipboard) throw new Error('Clipboard API unavailable');
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch (_) {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    ok = document.execCommand('copy');
    area.remove();
  }
  $('msg').textContent = ok ? 'Text copied.' : 'Copy failed. Use .txt instead.';
  if (ok) setTimeout(() => { if ($('msg').textContent === 'Text copied.') $('msg').textContent = ''; }, 2000);
};

// GIF89a encoder with fixed LZW bit-width increment (nextCode > (1 << codeSize))
const GIF_PALETTE = (() => {
  const p = new Uint8Array(256 * 3);
  let idx = 0;
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        p[idx++] = r * 51; p[idx++] = g * 51; p[idx++] = b * 51;
      }
    }
  }
  for (let i = 0; i < 40; i++) {
    const v = Math.round(i * 255 / 39);
    p[idx++] = v; p[idx++] = v; p[idx++] = v;
  }
  return p;
})();

function rgbaToGifIndices(rgba, pixelCount) {
  const outIdx = new Uint8Array(pixelCount);
  for (let i = 0; i < pixelCount; i++) {
    const j = i * 4;
    const r = Math.round(rgba[j] / 51);
    const g = Math.round(rgba[j + 1] / 51);
    const b = Math.round(rgba[j + 2] / 51);
    outIdx[i] = r * 36 + g * 6 + b;
  }
  return outIdx;
}

function lzwEncodeGif(indices, minCodeSize) {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const outBytes = [];
  let bitBuf = 0, bitCount = 0;
  const writeBits = (code, size) => {
    bitBuf |= code << bitCount;
    bitCount += size;
    while (bitCount >= 8) {
      outBytes.push(bitBuf & 0xff);
      bitBuf >>= 8;
      bitCount -= 8;
    }
  };
  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  const table = new Map();
  const resetTable = () => {
    table.clear();
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };
  writeBits(clearCode, codeSize);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    const hit = table.get(key);
    if (hit !== undefined) {
      prefix = hit;
    } else {
      writeBits(prefix, codeSize);
      if (nextCode < 4096) {
        table.set(key, nextCode++);
        if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
      } else {
        writeBits(clearCode, codeSize);
        resetTable();
      }
      prefix = k;
    }
  }
  writeBits(prefix, codeSize);
  writeBits(eoiCode, codeSize);
  if (bitCount > 0) outBytes.push(bitBuf & 0xff);
  return outBytes;
}

function encodeGif89a(frames, w, h, delayCs) {
  const bytes = [];
  const pushStr = s => { for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i)); };
  const push16 = v => { bytes.push(v & 0xff, (v >> 8) & 0xff); };
  pushStr('GIF89a');
  push16(w); push16(h);
  bytes.push(0xf7, 0x00, 0x00);
  for (let i = 0; i < GIF_PALETTE.length; i++) bytes.push(GIF_PALETTE[i]);
  bytes.push(0x21, 0xff, 0x0b);
  pushStr('NETSCAPE2.0');
  bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);
  for (const frameIndices of frames) {
    bytes.push(0x21, 0xf9, 0x04, 0x04);
    push16(delayCs);
    bytes.push(0x00, 0x00);
    bytes.push(0x2c);
    push16(0); push16(0); push16(w); push16(h);
    bytes.push(0x00, 0x08);
    const lzw = lzwEncodeGif(frameIndices, 8);
    for (let i = 0; i < lzw.length; i += 255) {
      const chunk = lzw.slice(i, i + 255);
      bytes.push(chunk.length);
      for (let k = 0; k < chunk.length; k++) bytes.push(chunk[k]);
    }
    bytes.push(0x00);
  }
  bytes.push(0x3b);
  return new Blob([new Uint8Array(bytes)], { type: 'image/gif' });
}

const gifCanvas = makeCanvas(1, 1), gifCtx = gifCanvas.getContext('2d', { willReadFrequently: true });
$('savegif').onclick = async () => {
  if (!grid || gifRecording) return;
  gifRecording = true;
  $('savegif').disabled = true;
  const totalFrames = 24, delayMs = 125;
  // GIF capture keeps multiple frames in memory. Bounding both dimensions prevents a
  // narrow portrait from producing an unexpectedly tall stack of frames.
  const scale = Math.min(1, 420 / art.width, 840 / art.height);
  const gw = Math.max(1, Math.round(art.width * scale));
  const gh = Math.max(1, Math.round(art.height * scale));
  resizeCanvas(gifCanvas, gw, gh);
  const frames = [];
  for (let i = 0; i < totalFrames; i++) {
    if (!grid) break;
    if (artDirty) renderArtCanvas();
    gifCtx.drawImage(art, 0, 0, gw, gh);
    frames.push(rgbaToGifIndices(gifCtx.getImageData(0, 0, gw, gh).data, gw * gh));
    $('savegif').textContent = `Capturing GIF ${i + 1}/${totalFrames}…`;
    if (i < totalFrames - 1) await new Promise(r => setTimeout(r, delayMs));
  }
  if (frames.length) {
    $('savegif').textContent = 'Encoding GIF…';
    await new Promise(r => setTimeout(r, 10));
    const blob = encodeGif89a(frames, gw, gh, 12);
    download(`${grid ? grid.name : 'ascii'}_3s.gif`, blob);
    $('msg').textContent = '3-second looping GIF saved.';
  }
  gifRecording = false;
  $('savegif').textContent = 'Looping GIF · 3s';
  $('savegif').disabled = !grid;
};

// Shareable settings URL hash (#s=...)
function buildSettingsHash() {
  const s = currentSettings();
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(s)) params.set(k, String(v));
  return '#s=' + params.toString();
}
function loadSettingsFromHash() {
  if (!location.hash.startsWith('#s=')) return false;
  try {
    const params = new URLSearchParams(location.hash.slice(3));
    const s = {};
    for (const [k, v] of params.entries()) {
      if (['cols', 'boost', 'contrast', 'sharpness'].includes(k)) s[k] = Number(v);
      else if (['auto', 'autoq', 'mirror', 'invert', 'glow', 'scanlines', 'edgesOn'].includes(k)) s[k] = v === 'true';
      else s[k] = v;
    }
    applySettings(s);
    return true;
  } catch (_) { return false; }
}
$('sharelink').onclick = async () => {
  const hash = buildSettingsHash();
  try { history.replaceState(null, '', hash); } catch (_) { location.hash = hash; }
  const url = location.href;
  try {
    await navigator.clipboard.writeText(url);
    $('msg').textContent = 'Settings link copied to clipboard.';
  } catch (_) {
    $('msg').textContent = 'Settings link added to address bar URL.';
  }
  setTimeout(() => { if ($('msg').textContent.startsWith('Settings link')) $('msg').textContent = ''; }, 2400);
};

$('flip').onclick = async () => {
  if ($('flip').disabled) return;
  $('flip').disabled = true;
  facing = facing === 'user' ? 'environment' : 'user';
  stopVideoSource();
  await startCamera(true);
};

$('record').onclick = () => {
  if (recorder && recorder.state !== 'inactive') return recorder.stop();
  if (!window.MediaRecorder || !art.captureStream) {
    $('msg').textContent = 'This browser cannot record video.';
    return;
  }
  // One browser accepted MP4 but returned an empty recording. Try VP8 first and fall back
  // when an encoder cannot start, leaving the browser default as the last option.
  const types = ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
  const chunks = [];
  const name = grid?.name || 'webcam';
  let capture, activeRecorder;
  try {
    if (artDirty) renderArtCanvas();
    capture = art.captureStream(30);
    for (const mimeType of [...types, '']) {
      if (mimeType && !MediaRecorder.isTypeSupported(mimeType)) continue;
      try {
        const options = { videoBitsPerSecond: 8e6 };
        if (mimeType) options.mimeType = mimeType;
        activeRecorder = new MediaRecorder(capture, options);
        activeRecorder.start();
        break;
      } catch {
        activeRecorder = null;
      }
    }
    if (!activeRecorder) throw Error('No working encoder');
  } catch {
    capture?.getTracks().forEach(track => track.stop());
    $('msg').textContent = 'This browser cannot record ASCII video.';
    return;
  }
  recorder = activeRecorder;
  recorder.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  recorder.onstop = () => {
    capture.getTracks().forEach(track => track.stop());
    // A failed short recording produced only a 110-byte header. The size check catches
    // that case, though a larger file is not proof of a playable stream.
    if (chunks.reduce((bytes, chunk) => bytes + chunk.size, 0) > 128) {
      const actual = activeRecorder.mimeType || chunks[0].type || 'video/webm';
      const ext = actual.includes('mp4') ? 'mp4' : 'webm';
      download(`${name}_ascii.${ext}`, new Blob(chunks, { type: actual }));
    } else {
      $('msg').textContent = 'No video frames were recorded. Try a longer clip or lower Detailing.';
    }
    // Stopping is asynchronous. A previous recording may finish after another has started,
    // so only the current recorder can unlock the controls.
    if (recorder !== activeRecorder) return;
    recorder = null;
    $('record').textContent = 'Record video';
    $('cols').disabled = $('reset').disabled = false;
  };
  // Supply a first frame even when the preview is frozen.
  renderArtCanvas();
  $('record').textContent = 'Stop recording';
  $('cols').disabled = $('reset').disabled = true;
};

// Count completed changes so one slider drag cannot trigger a tip. Four edits in 15
// seconds suggest the user might benefit from freezing motion or comparing a still.
const seenTips = new Set();
let recentEdits = [], tipTimeout;
function hideEditTip() {
  clearTimeout(tipTimeout);
  recentEdits = [];
  $('edit-tip').hidden = true;
}

function noteEdit() {
  if (!grid || comparing || $('tour').open || !$('edit-tip').hidden ||
      gifRecording || recorder || sourceKind === 'idle') return;

  const live = !paused && sourceKind !== 'image';
  const key = live ? 'freeze-' + sourceKind : 'compare';
  // Offer each live source its own Freeze tip and share one Compare tip across stills.
  // Remember shown tips for this page load to avoid interrupting repeated edits.
  if (seenTips.has(key)) return;
  const now = performance.now();
  recentEdits = recentEdits.filter(time => now - time < 15000);
  recentEdits.push(now);
  if (recentEdits.length < 4) return;

  const action = live ? 'freeze' : 'compare';
  if ($(action).disabled) return;
  seenTips.add(key);
  $('tip-text').textContent = live
    ? sourceKind === 'camera'
      ? 'Strike a pose, then tap Freeze to try filters on the same frame.'
      : 'Tap Freeze to try different filters on one frame.'
    : 'Want to see what changed? Drag the split to compare with the original.';
  $('tip-action').textContent = live ? 'Freeze' : 'Compare';
  $('tip-action').onclick = () => $(action).click();
  $('edit-tip').hidden = false;
  tipTimeout = setTimeout(hideEditTip, 10000);
}

$('tip-close').onclick = hideEditTip;
$('panel').addEventListener('change', event => {
  if (event.target.matches('#detail-group input, #dither, #auto, #invert, #glow, #scanlines, #mytext, #customramp')) noteEdit();
});
// Character and swatch buttons rebuild themselves during the click.
$('panel').addEventListener('click', event => {
  const button = event.target.closest('.char-card, .swatch, #colourmodes button, #edgetoggle button');
  if (button && !button.classList.contains('active')) noteEdit();
}, true);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') hideEditTip();
});
$('record').addEventListener('click', hideEditTip);
$('savegif').addEventListener('click', hideEditTip);

// Start with a local animation so the first view has artwork without asking for camera
// access. Loading settings first also previews the look from a shared link.
renderPresets();
loadSettingsFromHash();
// Preview shared settings immediately and keep them for the first chosen source.
const sharedSettings = nextSourceSettings;
startDemo();
nextSourceSettings = sharedSettings;
