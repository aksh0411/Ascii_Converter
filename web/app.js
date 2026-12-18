const CW = 8, CH = 14, MAX_CELLS = 150000, EDGES = '|/-\\';
const PRESET_KEY = 'termlens_presets_v1';
const TOUR_KEY = 'termlens_tour_seen_v1';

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
  { name: 'Gold', hex: '#ffd600', rgb: [255, 214, 0] },
  { name: 'Ink', hex: '#1c2026', rgb: [28, 32, 38] }
];

const ANSI_16 = [
  [0, 0, 0], [128, 0, 0], [0, 128, 0], [128, 128, 0],
  [0, 0, 128], [128, 0, 128], [0, 128, 128], [192, 192, 192],
  [128, 128, 128], [255, 0, 0], [0, 255, 0], [255, 255, 0],
  [0, 0, 255], [255, 0, 255], [0, 255, 255], [255, 255, 255]
];

const BG_MODES = {
  black: { hex: '#000000', rgb: [0, 0, 0], bodyClass: 'bg-black' },
  dark: { hex: '#11161b', rgb: [17, 22, 27], bodyClass: 'bg-dark' },
  paper: { hex: '#f4efe6', rgb: [244, 239, 230], bodyClass: 'bg-paper' }
};

const LOOKS = [
  { id: 'green-term', name: 'Green terminal', sub: 'Detailed · glow', settings: { charMode: 'detailed', colourMode: 'one', swatchHex: '#33ff77', bgMode: 'dark', glow: true, scanlines: false, edges: 'off', invert: false, matrixRain: false } },
  { id: 'full-colour', name: 'Full colour', sub: 'True RGB shading', settings: { charMode: 'detailed', colourMode: 'full', bgMode: 'black', glow: false, scanlines: false, edges: 'off', invert: false, matrixRain: false } },
  { id: 'braille-hd', name: 'Braille HD', sub: '2×4 subpixel dots', settings: { charMode: 'braille', colourMode: 'full', bgMode: 'black', cols: 120, gamma: 1.25, glow: false, scanlines: false, edges: 'off', invert: false, matrixRain: false } },
  { id: 'pencil', name: 'Pencil sketch', sub: 'Outline on paper', settings: { charMode: 'standard', colourMode: 'one', swatchHex: '#1c2026', bgMode: 'paper', edges: 'outline', edgesens: 6, glow: false, scanlines: false, invert: false, matrixRain: false } },
  { id: 'matrix-rain', name: 'Matrix rain', sub: 'Katakana cascade', settings: { charMode: 'matrix', colourMode: 'one', swatchHex: '#22ff55', bgMode: 'black', glow: true, scanlines: false, edges: 'off', invert: false, matrixRain: true } },
  { id: 'blocks', name: 'Blocks', sub: '16 ANSI · crisp tiles', settings: { charMode: 'blocks', colourMode: 'ansi16', bgMode: 'black', glow: false, scanlines: false, edges: 'off', invert: false, matrixRain: false } },
  { id: 'amber-crt', name: 'Amber CRT', sub: 'Glow + scanlines', settings: { charMode: 'standard', colourMode: 'one', swatchHex: '#ffb000', bgMode: 'dark', glow: true, scanlines: true, edges: 'off', invert: false, matrixRain: false } },
  { id: 'my-text', name: 'My text', sub: 'Your phrase in light', settings: { charMode: 'mytext', colourMode: 'full', bgMode: 'black', glow: false, scanlines: false, edges: 'off', invert: false, matrixRain: false } }
];

const BAYER_4X4 = [
  0 / 16 - 0.5, 8 / 16 - 0.5, 2 / 16 - 0.5, 10 / 16 - 0.5,
  12 / 16 - 0.5, 4 / 16 - 0.5, 14 / 16 - 0.5, 6 / 16 - 0.5,
  3 / 16 - 0.5, 11 / 16 - 0.5, 1 / 16 - 0.5, 9 / 16 - 0.5,
  15 / 16 - 0.5, 7 / 16 - 0.5, 13 / 16 - 0.5, 5 / 16 - 0.5
];

const BRAILLE_BITS = [0x01, 0x08, 0x02, 0x10, 0x04, 0x20, 0x40, 0x80];

const $ = id => document.getElementById(id);
const makeCanvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const resizeCanvas = (c, w, h) => {
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  return c;
};

const out = $('out'), vctx = out.getContext('2d');
const art = makeCanvas(1, 1), ctx = art.getContext('2d');
const glyphLayer = makeCanvas(1, 1), glyphCtx = glyphLayer.getContext('2d');
const pip = $('pip'), pipCtx = pip.getContext('2d');
const FONT = 'bold 13px Consolas, "DejaVu Sans Mono", Menlo, monospace';
const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true });

let image = null, grid = null, stream = null, videoFileUrl = null;
let vfcHandle = 0, rafHandle = 0, demoRaf = 0, demoLast = 0, demoTime = 0;
let fileName = 'demo', sourceKind = 'demo'; // 'demo' | 'image' | 'video' | 'camera'
let facing = 'user', mirrored = true, recorder = null;
let still = null, stillFromCamera = false, paused = false, artDirty = false;
let comparing = false, splitRatio = 0.5, gifRecording = false;
const demoCanvas = makeCanvas(320, 200), demoCtx = demoCanvas.getContext('2d');

// Style state
let charMode = 'detailed';
let colourMode = 'full';
let swatchRgb = [51, 255, 119];
let swatchHex = '#33ff77';
let activeLookId = 'full-colour';
let matrixRain = false;
let matrixTick = 0;

// Temporal smoothing & FPS tracking
let smoothLow = null, smoothHigh = null;
let fpsCount = 0, fpsLast = 0, currentFps = 0, lowFpsStreak = 0;

// Optional MediaPipe background removal (lazy loaded only when toggled on)
let bgSeg = null, bgSegLoading = false, bgSegBusy = false;
const maskCanvas = makeCanvas(1, 1), maskCtx = maskCanvas.getContext('2d');
const segCanvas = makeCanvas(1, 1), segCtx = segCanvas.getContext('2d');

// Reusable scratch buffers
const origCanvas = makeCanvas(1, 1), origCtx = origCanvas.getContext('2d');
const smallCanvas = makeCanvas(1, 1), smallCtx = smallCanvas.getContext('2d', { willReadFrequently: true });
const brailleCanvas = makeCanvas(1, 1), brailleCtx = brailleCanvas.getContext('2d', { willReadFrequently: true });
const stepCanvases = [];
const tintCanvas = makeCanvas(1, 1), tintCtx = tintCanvas.getContext('2d');
let tintData = null, tintW = 0, tintH = 0;
let grayBuf = new Float32Array(0), workBuf = new Float32Array(0), subBuf = new Float32Array(0);
const histBuf = new Uint32Array(256);

// 256-entry LUT for fast gamma correction
let gammaLutValue = -1;
const gammaLut = new Float32Array(256);
function getGammaLut(gamma) {
  if (gamma === gammaLutValue) return gammaLut;
  gammaLutValue = gamma;
  const inv = 1 / Math.max(0.2, gamma);
  for (let i = 0; i < 256; i++) gammaLut[i] = 255 * Math.pow(i / 255, inv);
  return gammaLut;
}

// Procedural atlases for crisp Blocks, 2x4 Braille dots, and cached text glyphs
let atlas = null, atlasKey = '';
function buildBlockAtlas() {
  const c = makeCanvas(CW * 9, CH); // 5 block glyphs + 4 edges
  const a = c.getContext('2d');
  a.fillStyle = '#fff';
  // 0: space, 1: light shade, 2: medium, 3: dark, 4: full solid block
  a.fillRect(CW * 4, 0, CW, CH);
  for (let y = 0; y < CH; y++) {
    for (let x = 0; x < CW; x++) {
      if ((x + y) % 2 === 0) a.fillRect(CW * 2 + x, y, 1, 1);
      if ((x % 2 === 0 && y % 2 === 0)) a.fillRect(CW * 1 + x, y, 1, 1);
      if ((x % 2 !== 0 || y % 2 !== 0)) a.fillRect(CW * 3 + x, y, 1, 1);
    }
  }
  a.font = FONT; a.textBaseline = 'top';
  [...EDGES].forEach((ch, idx) => a.fillText(ch, (5 + idx) * CW, 0));
  return c;
}

let brailleAtlas = null;
function getBrailleAtlas() {
  if (brailleAtlas) return brailleAtlas;
  brailleAtlas = makeCanvas(CW * 256, CH);
  const a = brailleAtlas.getContext('2d');
  a.fillStyle = '#fff';
  const dx = [1.5, 5.0], dy = [1.5, 4.7, 7.9, 11.1];
  for (let mask = 1; mask < 256; mask++) {
    const ox = mask * CW;
    for (let bitIdx = 0; bitIdx < 8; bitIdx++) {
      if (mask & BRAILLE_BITS[bitIdx]) {
        const col = bitIdx % 2, row = (bitIdx / 2) | 0;
        a.fillRect(Math.round(ox + dx[col]), Math.round(dy[row]), 2, 2);
      }
    }
  }
  return brailleAtlas;
}

function useAtlas(mode, chars) {
  const key = mode === 'blocks' ? 'blocks' : mode === 'braille' ? 'braille' : chars;
  if (key === atlasKey) return;
  atlasKey = key;
  if (mode === 'blocks') { atlas = buildBlockAtlas(); return; }
  if (mode === 'braille') { atlas = getBrailleAtlas(); return; }
  const arr = [...chars];
  atlas = makeCanvas(CW * arr.length, CH);
  const a = atlas.getContext('2d');
  a.font = FONT; a.textBaseline = 'top'; a.fillStyle = '#fff';
  arr.forEach((c, i) => a.fillText(c, i * CW, 0));
}

function gridSize(w, h, cols) {
  for (;;) {
    const rows = Math.max(1, Math.floor(h * cols * CW / (w * CH) + 0.5));
    if (cols * rows <= MAX_CELLS || cols === 1) return [cols, rows];
    cols--;
  }
}

function drawSourceTo(canvas, cctx, src, w, h, mirror) {
  resizeCanvas(canvas, w, h);
  cctx.setTransform(1, 0, 0, 1, 0, 0);
  cctx.fillStyle = BG_MODES[$('bgmode').value].hex;
  cctx.fillRect(0, 0, w, h);
  if (mirror) { cctx.translate(w, 0); cctx.scale(-1, 1); }
  cctx.drawImage(src, 0, 0, w, h);
}

function shrink(src, sw, sh, cols, rows, mirror, isLiveVideo) {
  const maxStartW = isLiveVideo ? Math.min(sw, Math.max(cols * 4, 240)) : Math.max(1, Math.round(sw * Math.min(1, Math.sqrt(16e6 / (sw * sh)))));
  const maxStartH = isLiveVideo ? Math.min(sh, Math.max(rows * 4, 180)) : Math.max(1, Math.round(sh * Math.min(1, Math.sqrt(16e6 / (sw * sh)))));
  let c;
  if (isLiveVideo) {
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
    n.getContext('2d').drawImage(c, 0, 0, nw, nh);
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
    const ar = ANSI_16[i][0], ag = ANSI_16[i][1], ab = ANSI_16[i][2];
    const dr = r - ar, dg = g - ag, db = b - ab;
    const d = dr * dr + dg * dg + db * db;
    if (d < bestDist) { bestDist = d; bestIdx = i; }
  }
  return bestIdx;
}

function getActiveRamp() {
  if (charMode === 'mytext') {
    const phrase = $('mytext').value.trim() || 'HELLO WORLD';
    return ' ' + phrase;
  }
  if (charMode === 'custom') {
    const raw = $('customramp').value;
    if (!raw) return ' .:-=+*#%@';
    return raw.length === 1 ? ' ' + raw : raw;
  }
  const found = CHAR_MODES.find(m => m.id === charMode);
  return (found && found.ramp) ? found.ramp : ' .:-=+*#%@';
}

function makeGrid(src, sw, sh, mirror, isLiveVideo = false) {
  const wanted = +$('cols').value;
  const [cols, rows] = gridSize(sw, sh, wanted);
  grid = {
    cols, rows, ...shrink(src, sw, sh, cols, rows, mirror && mirrored, isLiveVideo),
    name: (sourceKind === 'camera' || stillFromCamera) ? 'webcam' : fileName
  };
  if (isLiveVideo) matrixTick++;
  updateStageInfo(cols, rows, wanted);
  draw();
}

function updateStageInfo(cols, rows, wanted) {
  const label = charMode === 'braille'
    ? `${cols}×${rows} · ${(cols * rows * 8).toLocaleString()} dots`
    : `${cols}×${rows} chars`;
  const note = (sourceKind !== 'camera' && cols < wanted) ? ' (detail lowered)' : '';
  const prefix = sourceKind === 'camera'
    ? (paused ? 'PAUSED · ' : 'LIVE · ')
    : sourceKind === 'demo' ? (paused ? 'DEMO PAUSED · ' : 'DEMO · ') : '';
  $('gridinfo').textContent = `${prefix}${label}${note}`;
}

function renderArtCanvas() {
  if (!grid) return;
  const { cols, rows, letters, chars, colors, mode } = grid;
  const w = cols * CW, h = rows * CH, n = cols * rows;
  const bg = BG_MODES[$('bgmode').value];
  useAtlas(mode, chars);
  resizeCanvas(art, w, h);
  if (!tintData || tintW !== cols || tintH !== rows) {
    resizeCanvas(tintCanvas, cols, rows);
    tintData = tintCtx.createImageData(cols, rows);
    tintW = cols; tintH = rows;
  }
  tintData.data.set(colors);
  tintCtx.putImageData(tintData, 0, 0);

  if (bg.hex === '#000000') {
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) {
      const k = letters[i];
      if (k) ctx.drawImage(atlas, k * CW, 0, CW, CH, (i % cols) * CW, ((i / cols) | 0) * CH, CW, CH);
    }
    ctx.globalCompositeOperation = 'multiply';
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tintCanvas, 0, 0, w, h);
  } else {
    resizeCanvas(glyphLayer, w, h);
    glyphCtx.globalCompositeOperation = 'source-over';
    glyphCtx.clearRect(0, 0, w, h);
    for (let i = 0; i < n; i++) {
      const k = letters[i];
      if (k) glyphCtx.drawImage(atlas, k * CW, 0, CW, CH, (i % cols) * CW, ((i / cols) | 0) * CH, CW, CH);
    }
    glyphCtx.globalCompositeOperation = 'source-in';
    glyphCtx.imageSmoothingEnabled = false;
    glyphCtx.drawImage(tintCanvas, 0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = bg.hex;
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(glyphLayer, 0, 0);
  }
  artDirty = false;
}

function processLuminanceArray(srcBuf, count, low, invRange, useGamma, lut, contrast, invert) {
  for (let i = 0; i < count; i++) {
    let v = (srcBuf[i] - low) * invRange;
    v = v < 0 ? 0 : v > 255 ? 255 : v;
    if (useGamma) v = lut[(v + 0.5) | 0];
    v = (v - 128) * contrast + 128;
    v = v < 0 ? 0 : v > 255 ? 255 : v;
    srcBuf[i] = invert ? 255 - v : v;
  }
}

function draw() {
  if (!grid) return;
  const { cols, rows, rgb, brailleData, isLiveVideo } = grid, n = cols * rows;
  const w = cols * CW, h = rows * CH;
  const contrast = +$('contrast').value, gamma = +$('gamma').value, sharpness = +$('sharpness').value;
  const invert = $('invert').checked;
  const bgMode = $('bgmode').value;
  let boost = +$('boost').value, low = 0, range = 255;

  if (grayBuf.length < n) {
    grayBuf = new Float32Array(n);
    workBuf = new Float32Array(n);
  }
  for (let i = 0; i < n; i++) {
    const j = i * 4;
    grayBuf[i] = (299 * rgb[j] + 587 * rgb[j + 1] + 114 * rgb[j + 2]) / 1000;
  }

  if ($('auto').checked) {
    let [a, b] = histogramBounds(grayBuf, n);
    if (isLiveVideo && !paused && smoothLow !== null) {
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

  const lut = getGammaLut(gamma);
  const useGamma = Math.abs(gamma - 1) > 1e-3;
  const invRange = 255 / range;
  workBuf.set(grayBuf.subarray(0, n));
  processLuminanceArray(workBuf, n, low, invRange, useGamma, lut, contrast, invert);

  if (sharpness > 0 && cols > 2 && rows > 2) {
    grayBuf.set(workBuf.subarray(0, n));
    const s = sharpness * 0.25;
    for (let y = 1; y < rows - 1; y++) {
      const rowOff = y * cols;
      for (let x = 1; x < cols - 1; x++) {
        const i = rowOff + x;
        const lap = 4 * grayBuf[i] - grayBuf[i - 1] - grayBuf[i + 1] - grayBuf[i - cols] - grayBuf[i + cols];
        const v = grayBuf[i] + s * lap;
        workBuf[i] = v < 0 ? 0 : v > 255 ? 255 : v;
      }
    }
  }

  const mode = charMode;
  const ramp = getActiveRamp();
  const rampArr = [...ramp];
  const chars = mode === 'braille' ? '' : ramp + EDGES;
  const setLen = rampArr.length;
  const ditherMode = $('dither').value, edgeMode = $('edges').value;
  const edgeThreshold = Math.max(40, 424 - (+$('edgesens').value) * 34);

  if (art.width !== w || art.height !== h) {
    if (!view.fitted && art.width && art.height) {
      view.x = out.clientWidth / 2 - (out.clientWidth / 2 - view.x) / art.width * w;
      view.y = out.clientHeight / 2 - (out.clientHeight / 2 - view.y) / art.height * h;
    }
    art.width = w; art.height = h;
  }

  const letters = (grid.letters && grid.letters.length === n) ? grid.letters : new Uint8Array(n);
  const colors = (grid.colors && grid.colors.length === n * 4) ? grid.colors : new Uint8ClampedArray(n * 4);
  const ansiIdx = (grid.ansiIdx && grid.ansiIdx.length === n) ? grid.ansiIdx : new Uint8Array(n);
  Object.assign(grid, { letters, colors, ansiIdx, chars, mode, _charArr: [...chars] });

  if (mode === 'braille' && brailleData) {
    const bw = cols * 2, bh = rows * 4, bn = bw * bh;
    if (subBuf.length < bn) subBuf = new Float32Array(bn);
    for (let i = 0; i < bn; i++) {
      const j = i * 4;
      subBuf[i] = (299 * brailleData[j] + 587 * brailleData[j + 1] + 114 * brailleData[j + 2]) / 1000;
    }
    processLuminanceArray(subBuf, bn, low, invRange, useGamma, lut, contrast, invert);
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        let mask = 0;
        for (let b = 0; b < 8; b++) {
          const sx = cx * 2 + (b % 2), sy = cy * 4 + ((b / 2) | 0);
          let v = subBuf[sy * bw + sx];
          if (ditherMode === 'bayer') v += BAYER_4X4[(sy & 3) * 4 + (sx & 3)] * 160;
          if (v >= 128) mask |= BRAILLE_BITS[b];
        }
        letters[cy * cols + cx] = mask;
      }
    }
  } else if (mode === 'mytext') {
    const phrase = [...($('mytext').value.trim() || 'HELLO WORLD')];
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
        const k = Math.min(setLen - 1, Math.floor(old * setLen / 256));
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
        letters[i] = Math.min(setLen - 1, Math.floor(clamped * setLen / 256));
      }
    }
  } else {
    for (let i = 0; i < n; i++) {
      letters[i] = Math.min(setLen - 1, Math.floor(workBuf[i] * setLen / 256));
    }
  }

  // Optional Sobel edge detection (uses edges on non-braille modes)
  if (mode !== 'braille' && edgeMode !== 'off' && cols > 2 && rows > 2) {
    if (edgeMode === 'outline') letters.fill(0);
    for (let y = 1; y < rows - 1; y++) {
      const rowOff = y * cols;
      for (let x = 1; x < cols - 1; x++) {
        const i = rowOff + x;
        const a = workBuf[i - cols - 1], b = workBuf[i - cols], c = workBuf[i - cols + 1], d = workBuf[i - 1];
        const f = workBuf[i + 1], p = workBuf[i + cols - 1], q = workBuf[i + cols], r = workBuf[i + cols + 1];
        const gx = c + 2 * f + r - a - 2 * d - p, gy = p + 2 * q + r - a - 2 * b - c;
        if (Math.hypot(gx, gy) > edgeThreshold) {
          letters[i] = setLen + (Math.round(Math.atan2(gy / CH, gx / CW) / (Math.PI / 4)) + 4) % 4;
        }
      }
    }
  }

  // Colour mapping (One colour / Full colour / 16 ANSI / 4-shade greyscale)
  const rainPhase = matrixRain ? matrixTick : 0;
  for (let i = 0; i < n; i++) {
    const j = i * 4, x = i % cols, y = (i / cols) | 0;
    let red = Math.min(255, rgb[j] * boost);
    let green = Math.min(255, rgb[j + 1] * boost);
    let blue = Math.min(255, rgb[j + 2] * boost);
    if (useGamma) {
      red = lut[(red + 0.5) | 0];
      green = lut[(green + 0.5) | 0];
      blue = lut[(blue + 0.5) | 0];
    }
    const light = 0.299 * red + 0.587 * green + 0.114 * blue;
    if (colourMode === 'one') {
      if (bgMode === 'paper') {
        red = swatchRgb[0]; green = swatchRgb[1]; blue = swatchRgb[2];
      } else {
        const scale = Math.max(0.18, light / 255);
        red = swatchRgb[0] * scale;
        green = swatchRgb[1] * scale;
        blue = swatchRgb[2] * scale;
      }
    } else if (colourMode === 'ansi16') {
      const idx = nearestAnsi16(red, green, blue);
      ansiIdx[i] = idx;
      [red, green, blue] = ANSI_16[idx];
    } else if (colourMode === 'gray4') {
      const q = Math.round(light / 85) * 85;
      red = green = blue = q;
    } else if (bgMode === 'paper') {
      red *= 0.82; green *= 0.82; blue *= 0.82;
    }

    if (matrixRain && mode === 'matrix') {
      const colSeed = (x * 7 + 3) % (rows + 10);
      const dropY = (rainPhase + colSeed) % (rows + 10);
      const dist = dropY - y;
      if (dist === 0) { red = 210; green = 255; blue = 215; letters[i] = Math.max(1, letters[i]); }
      else if (dist > 0 && dist < 5) { green = Math.min(255, green + (5 - dist) * 32); }
    }

    colors[j] = red; colors[j + 1] = green; colors[j + 2] = blue; colors[j + 3] = 255;
  }

  artDirty = true;
  const dpr = devicePixelRatio || 1;
  const k = (view.fitted ? fitScale() : view.s) * dpr;
  if (k <= 1 || (recorder && recorder.state !== 'inactive')) renderArtCanvas();

  out.hidden = false;
  $('save').disabled = $('savetxt').disabled = $('savehtml').disabled = $('saveansi').disabled = $('compare').disabled = $('copy').disabled = $('snap').disabled = false;
  if (!gifRecording) $('savegif').disabled = false;
  updateStageInfo(cols, rows, +$('cols').value);
  show();
}

// Zoom and drag
const view = { x: 0, y: 0, s: 1, fitted: true };
const fitScale = () => (!art.width || !art.height || !out.clientWidth || !out.clientHeight)
  ? 1 : Math.min(out.clientWidth / art.width, out.clientHeight / art.height);
const inside = (offset, size, room) =>
  size <= room ? (room - size) / 2 : Math.min(0, Math.max(room - size, offset));

function clamp() {
  view.x = inside(view.x, art.width * view.s, out.clientWidth);
  view.y = inside(view.y, art.height * view.s, out.clientHeight);
}

function show() {
  if (!grid) return;
  const dpr = devicePixelRatio || 1, vw = out.clientWidth, vh = out.clientHeight;
  if (!vw || !vh) return;
  const pw = Math.round(vw * dpr), ph = Math.round(vh * dpr);
  if (out.width !== pw || out.height !== ph) { out.width = pw; out.height = ph; }
  if (view.fitted) view.s = fitScale();
  clamp();
  $('zoom').value = Math.round(view.s * 100) + '%';

  const bg = BG_MODES[$('bgmode').value];
  vctx.setTransform(1, 0, 0, 1, 0, 0);
  vctx.fillStyle = bg.hex;
  vctx.fillRect(0, 0, pw, ph);

  const k = view.s * dpr;
  const drawAsciiToViewport = () => {
    vctx.save();
    vctx.setTransform(k, 0, 0, k, view.x * dpr, view.y * dpr);
    if (k <= 1 || grid.mode === 'blocks' || grid.mode === 'braille') {
      if (artDirty) renderArtCanvas();
      vctx.imageSmoothingEnabled = k <= 1;
      vctx.drawImage(art, 0, 0);
    } else {
      const { cols, rows, letters, colors } = grid, cw = CW * view.s, ch = CH * view.s;
      const charArr = [...grid.chars];
      vctx.font = FONT;
      vctx.textBaseline = 'top';
      let lastFill = '';
      for (let y = Math.max(0, Math.floor(-view.y / ch)); y < Math.min(rows, Math.ceil((vh - view.y) / ch)); y++) {
        for (let x = Math.max(0, Math.floor(-view.x / cw)); x < Math.min(cols, Math.ceil((vw - view.x) / cw)); x++) {
          const n = y * cols + x;
          if (!letters[n]) continue;
          const fill = `rgb(${colors[n * 4]},${colors[n * 4 + 1]},${colors[n * 4 + 2]})`;
          if (fill !== lastFill) { vctx.fillStyle = fill; lastFill = fill; }
          vctx.fillText(charArr[letters[n]] || ' ', x * CW, y * CH);
        }
      }
    }
    vctx.restore();
  };

  if (comparing) {
    if (grid.isLiveVideo && video.videoWidth) {
      drawSourceTo(origCanvas, origCtx, video, video.videoWidth, video.videoHeight, sourceKind === 'camera' && mirrored && $('mirror').checked);
    }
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
    drawAsciiToViewport();
    vctx.restore();
  } else {
    drawAsciiToViewport();
  }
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
out.onpointerup = out.onpointercancel = e => fingers.delete(e.pointerId);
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

// Before/after split handle drag
let draggingSplit = false;
$('splithandle').onpointerdown = e => {
  e.stopPropagation();
  draggingSplit = true;
  $('splithandle').setPointerCapture(e.pointerId);
};
$('splithandle').onpointermove = e => {
  if (!draggingSplit) return;
  const rect = $('canvaswrap').getBoundingClientRect();
  splitRatio = Math.min(0.95, Math.max(0.05, (e.clientX - rect.left) / Math.max(1, rect.width)));
  $('splithandle').style.left = `${splitRatio * 100}%`;
  showSoon();
};
$('splithandle').onpointerup = $('splithandle').onpointercancel = () => { draggingSplit = false; };

$('zin').onclick = () => zoomCentre(1.25);
$('zout').onclick = () => zoomCentre(0.8);
$('fit').onclick = fitView;
onkeydown = e => {
  if (!$('tourlayer').hidden) {
    if (e.key === 'Escape') { e.preventDefault(); closeTour(true); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); nextTourStep(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); prevTourStep(); }
    return;
  }
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) || e.ctrlKey || e.metaKey) return;
  if (e.key === ' ' && (sourceKind === 'camera' || sourceKind === 'video' || sourceKind === 'demo')) {
    e.preventDefault(); $('freeze').click(); return;
  }
  if (e.key >= '1' && e.key <= '8') {
    e.preventDefault(); applyLook(LOOKS[+e.key - 1].id); return;
  }
  if (e.key === 'f' || e.key === 'F') {
    if ($('stage').requestFullscreen) { e.preventDefault(); $('full').click(); }
    return;
  }
  if ((e.key === 'c' || e.key === 'C') && !$('compare').disabled) {
    e.preventDefault(); $('compare').click(); return;
  }
  const act = {
    '+': () => zoomCentre(1.25), '=': () => zoomCentre(1.25), '-': () => zoomCentre(0.8), '0': fitView,
    ArrowLeft: () => pan(60, 0), ArrowRight: () => pan(-60, 0), ArrowUp: () => pan(0, 60), ArrowDown: () => pan(0, -60)
  }[e.key];
  if (act) { e.preventDefault(); act(); }
};
new ResizeObserver(showSoon).observe($('stage'));

function updatePip() {
  const showPip = $('showpip').checked && (sourceKind === 'camera' || sourceKind === 'video') && video.videoWidth;
  pip.hidden = !showPip;
  if (!showPip) return;
  const pw = 144, ph = Math.max(1, Math.round(pw * video.videoHeight / video.videoWidth));
  drawSourceTo(pip, pipCtx, video, pw, ph, sourceKind === 'camera' && mirrored && $('mirror').checked);
}

// Optional MediaPipe background removal (loaded only when toggled on)
function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src; s.async = true;
    s.onload = resolve;
    s.onerror = () => reject(new Error('Failed to load ' + src));
    document.head.appendChild(s);
  });
}

async function ensureBgSegmentation() {
  if (bgSeg) return true;
  if (bgSegLoading) return false;
  bgSegLoading = true;
  $('msg').textContent = 'Loading background removal model…';
  try {
    await loadScript('https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/selfie_segmentation.js');
    const SelfieSeg = window.SelfieSegmentation;
    if (!SelfieSeg) throw new Error('SelfieSegmentation unavailable');
    const seg = new SelfieSeg({
      locateFile: f => `https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/${f}`
    });
    seg.setOptions({ modelSelection: 1 });
    seg.onResults(res => {
      if (!res.segmentationMask || !res.image) return;
      const w = res.image.width || res.image.videoWidth || 320;
      const h = res.image.height || res.image.videoHeight || 240;
      resizeCanvas(maskCanvas, w, h);
      maskCtx.clearRect(0, 0, w, h);
      maskCtx.drawImage(res.segmentationMask, 0, 0, w, h);
      resizeCanvas(segCanvas, w, h);
      segCtx.globalCompositeOperation = 'source-over';
      segCtx.clearRect(0, 0, w, h);
      segCtx.drawImage(res.image, 0, 0, w, h);
      segCtx.globalCompositeOperation = 'destination-in';
      segCtx.drawImage(maskCanvas, 0, 0, w, h);
      segCtx.globalCompositeOperation = 'destination-over';
      segCtx.fillStyle = BG_MODES[$('bgmode').value].hex;
      segCtx.fillRect(0, 0, w, h);
    });
    await seg.initialize();
    bgSeg = seg;
    $('msg').textContent = '';
    bgSegLoading = false;
    return true;
  } catch (_) {
    bgSegLoading = false;
    $('bgremove').checked = false;
    $('msg').textContent = 'Could not load MediaPipe background removal (requires internet access).';
    return false;
  }
}

async function renderSegmentedFrame(src, sw, sh, mirror, isLiveVideo) {
  if (!bgSeg || bgSegBusy) {
    makeGrid(src, sw, sh, mirror, isLiveVideo);
    return;
  }
  bgSegBusy = true;
  try {
    await bgSeg.send({ image: src });
    makeGrid(segCanvas, segCanvas.width || sw, segCanvas.height || sh, mirror, isLiveVideo);
  } catch (_) {
    makeGrid(src, sw, sh, mirror, isLiveVideo);
  } finally {
    bgSegBusy = false;
  }
}

function convertImage() {
  const mirrorNow = (sourceKind === 'camera' || stillFromCamera) && $('mirror').checked;
  if (still) {
    if ($('bgremove').checked && bgSeg) renderSegmentedFrame(still, still.width, still.height, mirrorNow, false);
    else makeGrid(still, still.width, still.height, mirrorNow, false);
  } else if (sourceKind === 'demo') {
    makeGrid(demoCanvas, demoCanvas.width, demoCanvas.height, false, !paused);
  } else if (!stream && sourceKind === 'image' && image) {
    if ($('bgremove').checked && bgSeg) renderSegmentedFrame(image, image.naturalWidth, image.naturalHeight, false, false);
    else makeGrid(image, image.naturalWidth, image.naturalHeight, false, false);
  }
}

function drawDemoFrame(t) {
  const w = demoCanvas.width, h = demoCanvas.height;
  const grad = demoCtx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#071422');
  grad.addColorStop(0.5, '#10243a');
  grad.addColorStop(1, '#1a1130');
  demoCtx.fillStyle = grad;
  demoCtx.fillRect(0, 0, w, h);

  // Perspective wave grid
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

  // Orbiting coloured spheres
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

  // Central shaded sphere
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

  // Orbit ring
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
  if (!demoLast || now - demoLast >= 33) {
    const dt = demoLast ? Math.min(0.1, (now - demoLast) / 1000) : 0.033;
    demoLast = now;
    demoTime += dt;
    drawDemoFrame(demoTime);
    makeGrid(demoCanvas, demoCanvas.width, demoCanvas.height, false, true);
    recordFpsSample(now);
  }
  demoRaf = requestAnimationFrame(demoLoop);
}

function startDemo(showWelcome = true) {
  stopVideoSource();
  stopDemo();
  still = null;
  stillFromCamera = false;
  image = null;
  sourceKind = 'demo';
  fileName = 'demo';
  paused = false;
  view.fitted = true;
  comparing = false;
  $('compare').textContent = 'Split compare';
  $('splithandle').hidden = true;
  $('freeze').textContent = 'Freeze';
  $('freeze').disabled = false;
  $('flip').disabled = true;
  $('record').disabled = false;
  $('msg').textContent = '';
  $('welcome').hidden = !showWelcome || !$('tourlayer').hidden;
  fpsCount = 0; fpsLast = 0; demoLast = 0;
  drawDemoFrame(demoTime);
  makeGrid(demoCanvas, demoCanvas.width, demoCanvas.height, false, true);
  demoRaf = requestAnimationFrame(demoLoop);
}

function cancelVideoLoop() {
  if (vfcHandle && video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(vfcHandle);
  if (rafHandle) cancelAnimationFrame(rafHandle);
  vfcHandle = rafHandle = 0;
}

function recordFpsSample(now) {
  fpsCount++;
  if (!fpsLast) { fpsLast = now; return; }
  const elapsed = now - fpsLast;
  if (elapsed < 1000) return;
  currentFps = Math.round((fpsCount * 1000) / elapsed);
  $('fps').textContent = `${currentFps} fps`;
  fpsCount = 0;
  fpsLast = now;
  if ($('autoq').checked && !paused && (!recorder || recorder.state === 'inactive')) {
    if (currentFps < 24) {
      lowFpsStreak++;
      const cols = +$('cols').value;
      if (lowFpsStreak >= 2 && cols > 60) {
        const nextCols = Math.max(60, cols - 15);
        $('cols').value = nextCols;
        showValues();
        $('msg').textContent = `Auto quality: lowered width to ${nextCols} columns (${currentFps} fps).`;
        lowFpsStreak = 0;
      }
    } else {
      lowFpsStreak = 0;
    }
  }
}

function onVideoFrame(now) {
  if ((sourceKind !== 'camera' && sourceKind !== 'video') || paused || document.hidden) return;
  if (video.videoWidth) {
    const mirrorNow = sourceKind === 'camera' && $('mirror').checked;
    if ($('bgremove').checked && bgSeg) renderSegmentedFrame(video, video.videoWidth, video.videoHeight, mirrorNow, true);
    else makeGrid(video, video.videoWidth, video.videoHeight, mirrorNow, true);
    updatePip();
    recordFpsSample(now);
  }
  scheduleVideoFrame();
}

function scheduleVideoFrame() {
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
    else { fpsCount = 0; fpsLast = 0; demoLast = 0; demoRaf = requestAnimationFrame(demoLoop); }
    return;
  }
  if (sourceKind !== 'camera' && sourceKind !== 'video') return;
  if (document.hidden) cancelVideoLoop();
  else { fpsCount = 0; fpsLast = 0; scheduleVideoFrame(); }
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
  paused = !paused;
  if (sourceKind === 'demo') {
    if (paused) { stopDemo(); grabFrame(); convertImage(); $('fps').textContent = 'Paused'; }
    else { still = null; fpsCount = 0; fpsLast = 0; demoLast = 0; demoRaf = requestAnimationFrame(demoLoop); }
    $('freeze').textContent = paused ? 'Resume' : 'Freeze';
    return;
  }
  if (sourceKind === 'video') {
    if (paused) video.pause();
    else video.play().catch(() => {});
  }
  if (paused) { cancelVideoLoop(); grabFrame(); convertImage(); $('fps').textContent = 'Paused'; }
  else { still = null; fpsCount = 0; fpsLast = 0; lowFpsStreak = 0; scheduleVideoFrame(); }
  $('freeze').textContent = paused ? 'Resume' : 'Freeze';
};

function stopVideoSource() {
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

async function startCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    $('msg').textContent = 'Webcam requires a supported browser and a secure (HTTPS or localhost) page.';
    return;
  }
  $('cam').disabled = true;
  try {
    stopDemo();
    stopVideoSource();
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing } });
    sourceKind = 'camera';
    mirrored = stream.getVideoTracks()[0].getSettings().facingMode !== 'environment';
    video.srcObject = stream;
    await video.play();
    $('welcome').hidden = true;
    $('cam').textContent = 'Stop camera';
    $('msg').textContent = '';
    view.fitted = true;
    still = null;
    stillFromCamera = false;
    smoothLow = smoothHigh = null;
    fpsCount = 0; fpsLast = 0; lowFpsStreak = 0;
    $('fps').textContent = 'Starting…';
    $('freeze').disabled = $('flip').disabled = $('record').disabled = false;
    scheduleVideoFrame();
  } catch (e) {
    stopVideoSource();
    if (sourceKind === 'demo' || !image) startDemo(false);
    else sourceKind = 'image';
    const name = e && e.name;
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      $('msg').textContent = 'Camera permission was blocked. Allow camera access in your browser address bar, then click Use camera again.';
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      $('msg').textContent = 'No camera was found on this device. Connect a webcam or open a photo/video instead.';
    } else if (name === 'NotReadableError' || name === 'TrackStartError') {
      $('msg').textContent = 'Your camera is busy in another app (like Zoom, Teams, or Camera). Close it and try again.';
    } else {
      $('msg').textContent = 'Camera could not start. Check device permissions and try again.';
    }
  }
  $('cam').disabled = false;
}

$('cam').onclick = () => {
  if (sourceKind === 'camera' && stream) {
    stopVideoSource();
    sourceKind = still ? 'image' : 'none';
  } else {
    startCamera();
  }
};
$('demobtn').onclick = () => startDemo(false);
$('welcome-cam').onclick = () => startCamera();
$('welcome-file').onclick = () => $('file').click();
$('welcome-tour').onclick = () => openTour(0);

function loadVideoFile(f) {
  stopDemo();
  stopVideoSource();
  still = null;
  stillFromCamera = false;
  image = null;
  sourceKind = 'video';
  $('welcome').hidden = true;
  fileName = f.name.replace(/\.[^.]+$/, '') || 'video';
  videoFileUrl = URL.createObjectURL(f);
  video.src = videoFileUrl;
  video.loop = true;
  video.onloadeddata = () => {
    view.fitted = true;
    $('msg').textContent = '';
    $('freeze').disabled = $('record').disabled = false;
    $('flip').disabled = true;
    video.play().then(() => scheduleVideoFrame()).catch(() => {});
  };
  video.onerror = () => {
    stopVideoSource();
    sourceKind = 'none';
    $('msg').textContent = 'That video file could not be played in this browser.';
  };
}

function loadFile(f) {
  if (!f) return;
  if (f.type && f.type.startsWith('video/')) {
    loadVideoFile(f);
    return;
  }
  const img = new Image(), url = URL.createObjectURL(f);
  img.onload = () => {
    stopDemo();
    stopVideoSource();
    still = null;
    stillFromCamera = false;
    image = img;
    sourceKind = 'image';
    $('welcome').hidden = true;
    $('msg').textContent = '';
    $('openlabel').textContent = 'Change file';
    fileName = (f.name || 'pasted').replace(/\.[^.]+$/, '') || 'image';
    view.fitted = true;
    comparing = false;
    $('compare').textContent = 'Split compare';
    $('splithandle').hidden = true;
    convertImage();
    URL.revokeObjectURL(url);
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    $('msg').textContent = 'That file could not be read as an image or video.';
  };
  img.src = url;
}

$('file').onchange = e => { loadFile(e.target.files[0]); e.target.value = ''; };
document.ondragover = e => e.preventDefault();
document.ondrop = e => { e.preventDefault(); loadFile(e.dataTransfer.files[0]); };
document.addEventListener('paste', e => {
  const items = e.clipboardData && e.clipboardData.items;
  if (!items) return;
  for (const item of items) {
    if (item.type && item.type.startsWith('image/')) {
      const f = item.getAsFile();
      if (f) { loadFile(f); break; }
    }
  }
});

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

// Build dynamic UI controls (Looks, Characters, Swatches, Presets)
function syncAppearance() {
  const bg = BG_MODES[$('bgmode').value];
  document.body.classList.remove('bg-black', 'bg-dark', 'bg-paper');
  document.body.classList.add(bg.bodyClass);
  out.classList.toggle('glow', $('glow').checked);
  out.style.setProperty('--glow-color', colourMode === 'one' ? swatchHex : '#2dd4bf');
  $('scanlineoverlay').hidden = !$('scanlines').checked;
  $('swatches').hidden = colourMode !== 'one';
  $('mytext-wrap').hidden = charMode !== 'mytext';
  $('custom-wrap').hidden = charMode !== 'custom';
}

function renderLooks() {
  const container = $('looks');
  container.innerHTML = '';
  LOOKS.forEach((look, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'look-btn' + (activeLookId === look.id ? ' active' : '');
    btn.dataset.look = look.id;
    btn.innerHTML = `<strong>${idx + 1}. ${look.name}</strong><span>${look.sub}</span>`;
    btn.onclick = () => applyLook(look.id);
    container.appendChild(btn);
  });
}

function renderCharCards() {
  const container = $('charcards');
  container.innerHTML = '';
  for (const m of CHAR_MODES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'char-card' + (charMode === m.id ? ' active' : '');
    btn.innerHTML = `<strong>${m.label}</strong><code>${m.sample}</code>`;
    btn.onclick = () => {
      const prev = charMode;
      charMode = m.id;
      activeLookId = '';
      renderLooks();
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
  container.innerHTML = '';
  for (const sw of SWATCHES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch' + (swatchHex === sw.hex ? ' active' : '');
    btn.style.background = sw.hex;
    btn.title = sw.name;
    btn.setAttribute('aria-label', sw.name);
    btn.onclick = () => {
      swatchHex = sw.hex;
      swatchRgb = sw.rgb;
      colourMode = 'one';
      updateColourButtons();
      renderSwatches();
      syncAppearance();
      draw();
    };
    container.appendChild(btn);
  }
}

function updateColourButtons() {
  for (const btn of $('colourmodes').querySelectorAll('button')) {
    btn.classList.toggle('active', btn.dataset.mode === colourMode);
  }
}

$('colourmodes').onclick = e => {
  const btn = e.target.closest('button[data-mode]');
  if (!btn) return;
  colourMode = btn.dataset.mode;
  activeLookId = '';
  renderLooks();
  updateColourButtons();
  syncAppearance();
  draw();
};

function applySettings(s) {
  const prevChar = charMode;
  if (s.charMode) charMode = s.charMode;
  if (s.colourMode) colourMode = s.colourMode;
  if (s.swatchHex) {
    const found = SWATCHES.find(x => x.hex === s.swatchHex);
    if (found) { swatchHex = found.hex; swatchRgb = found.rgb; }
  }
  if (s.bgMode && BG_MODES[s.bgMode]) $('bgmode').value = s.bgMode;
  if (s.cols !== undefined) $('cols').value = s.cols;
  if (s.boost !== undefined) $('boost').value = s.boost;
  if (s.contrast !== undefined) $('contrast').value = s.contrast;
  if (s.gamma !== undefined) $('gamma').value = s.gamma;
  if (s.sharpness !== undefined) $('sharpness').value = s.sharpness;
  if (s.dither !== undefined) $('dither').value = s.dither;
  if (s.edges !== undefined) $('edges').value = s.edges;
  if (s.edgesens !== undefined) $('edgesens').value = s.edgesens;
  if (s.auto !== undefined) $('auto').checked = !!s.auto;
  if (s.invert !== undefined) $('invert').checked = !!s.invert;
  if (s.glow !== undefined) $('glow').checked = !!s.glow;
  if (s.scanlines !== undefined) $('scanlines').checked = !!s.scanlines;
  if (s.mytext !== undefined) $('mytext').value = s.mytext;
  if (s.customramp !== undefined) $('customramp').value = s.customramp;
  matrixRain = !!s.matrixRain;

  renderCharCards();
  renderSwatches();
  updateColourButtons();
  syncAppearance();
  showValues();
  if ((prevChar === 'braille') !== (charMode === 'braille') || s.cols !== undefined) convertImage();
  else draw();
}

function applyLook(id) {
  const look = LOOKS.find(l => l.id === id);
  if (!look) return;
  activeLookId = id;
  renderLooks();
  applySettings(look.settings);
}

// Saved presets in localStorage
function loadPresets() {
  try { return JSON.parse(localStorage.getItem(PRESET_KEY) || '[]'); }
  catch (_) { return []; }
}
function savePresets(list) {
  try { localStorage.setItem(PRESET_KEY, JSON.stringify(list)); } catch (_) {}
}
function currentSettings() {
  return {
    charMode, colourMode, swatchHex, bgMode: $('bgmode').value,
    cols: +$('cols').value, boost: +$('boost').value, contrast: +$('contrast').value,
    gamma: +$('gamma').value, sharpness: +$('sharpness').value,
    dither: $('dither').value, edges: $('edges').value, edgesens: +$('edgesens').value,
    auto: $('auto').checked, invert: $('invert').checked, glow: $('glow').checked,
    scanlines: $('scanlines').checked, mytext: $('mytext').value, customramp: $('customramp').value,
    matrixRain, activeLookId
  };
}
function renderPresets() {
  const list = loadPresets(), wrap = $('presetlist');
  wrap.innerHTML = '';
  for (const item of list) {
    const chip = document.createElement('span');
    chip.className = 'preset-chip';
    const applyBtn = document.createElement('button');
    applyBtn.type = 'button';
    applyBtn.textContent = item.name;
    applyBtn.onclick = () => { activeLookId = ''; renderLooks(); applySettings(item.settings); };
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.textContent = '×';
    delBtn.title = 'Delete preset';
    delBtn.onclick = () => {
      savePresets(loadPresets().filter(p => p.name !== item.name));
      renderPresets();
    };
    chip.append(applyBtn, delBtn);
    wrap.appendChild(chip);
  }
}
$('savepreset').onclick = () => {
  const name = $('presetname').value.trim();
  if (!name) return;
  const list = loadPresets().filter(p => p.name !== name);
  list.push({ name, settings: currentSettings() });
  savePresets(list);
  $('presetname').value = '';
  renderPresets();
};

function throttle(fn, ms) {
  let last = 0, timer = null;
  return () => {
    if (timer) return;
    timer = setTimeout(() => { timer = null; last = performance.now(); fn(); },
                       Math.max(0, ms - (performance.now() - last)));
  };
}
const redraw = throttle(draw, 60), reconvert = throttle(convertImage, 60);

function showValues() {
  $('colsv').value = `${$('cols').value} cols`;
  $('boostv').value = (+$('boost').value).toFixed(1);
  $('contrastv').value = (+$('contrast').value).toFixed(1);
  $('gammav').value = (+$('gamma').value).toFixed(2);
  $('sharpv').value = (+$('sharpness').value).toFixed(1);
  $('edgesensv').value = $('edgesens').value;
  $('edgesens').disabled = $('edges').value === 'off';
}

$('cols').oninput = () => { showValues(); reconvert(); };
for (const id of ['boost', 'contrast', 'gamma', 'sharpness', 'edgesens']) {
  $(id).oninput = () => { showValues(); redraw(); };
}
$('mytext').oninput = $('customramp').oninput = () => redraw();

$('reset').onclick = () => {
  for (const id of ['cols', 'boost', 'contrast', 'gamma', 'sharpness', 'edgesens']) $(id).value = $(id).defaultValue;
  $('auto').checked = $('invert').checked = $('glow').checked = $('scanlines').checked = false;
  $('autoq').checked = $('mirror').checked = $('showpip').checked = true;
  $('dither').value = 'off';
  $('edges').value = 'off';
  $('bgmode').value = 'black';
  charMode = 'detailed';
  colourMode = 'full';
  swatchHex = '#33ff77'; swatchRgb = [51, 255, 119];
  activeLookId = 'full-colour';
  matrixRain = false;
  smoothLow = smoothHigh = null;
  if (location.hash) {
    try { history.replaceState(null, '', location.pathname + location.search); } catch (_) {}
  }
  renderLooks();
  renderCharCards();
  renderSwatches();
  updateColourButtons();
  syncAppearance();
  showValues();
  convertImage();
  updatePip();
};

for (const id of ['bgmode', 'dither', 'edges', 'auto', 'invert', 'glow', 'scanlines', 'mirror', 'showpip']) {
  $(id).onchange = () => {
    syncAppearance();
    showValues();
    updatePip();
    if ((id === 'mirror' || id === 'bgmode') && !stream && (still || image)) convertImage();
    else draw();
  };
}
$('bgremove').onchange = async () => {
  if ($('bgremove').checked) {
    const ok = await ensureBgSegmentation();
    if (ok) convertImage();
  } else {
    convertImage();
  }
};

$('compare').onclick = () => {
  comparing = !comparing;
  $('compare').textContent = comparing ? 'Show ASCII only' : 'Split compare';
  $('splithandle').hidden = !comparing;
  $('splithandle').style.left = `${splitRatio * 100}%`;
  showSoon();
};
if ($('stage').requestFullscreen) $('full').onclick = () => $('stage').requestFullscreen();
else $('full').hidden = true;

function download(name, blob) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { download: name, href: url }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('save').onclick = () => {
  if (!grid) return;
  if (artDirty) renderArtCanvas();
  const name = `${grid.name}_ascii.png`;
  art.toBlob(blob => {
    if (!blob) { $('msg').textContent = 'The PNG could not be created.'; return; }
    download(name, blob);
  }, 'image/png');
};

function cellChar(gridObj, idx) {
  const k = gridObj.letters[idx];
  if (gridObj.mode === 'braille') return String.fromCharCode(0x2800 + k);
  const charArr = gridObj._charArr || (gridObj._charArr = [...gridObj.chars]);
  return charArr[k] || ' ';
}

function asciiText() {
  if (!grid) return '';
  const { cols, rows } = grid;
  let text = '';
  for (let y = 0; y < rows; y++) {
    let line = '';
    for (let x = 0; x < cols; x++) line += cellChar(grid, y * cols + x);
    text += line + '\n';
  }
  return text;
}

function escapeHtml(ch) {
  if (ch === '&') return '&amp;';
  if (ch === '<') return '&lt;';
  if (ch === '>') return '&gt;';
  return ch;
}

function asciiHtml() {
  if (!grid) return '';
  const { cols, rows, colors } = grid;
  const bg = BG_MODES[$('bgmode').value].hex;
  const textCol = $('bgmode').value === 'paper' ? '#1c2026' : '#e6edf3';
  const lines = [];
  for (let y = 0; y < rows; y++) {
    let line = '', runCol = '', runText = '';
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x, j = i * 4;
      const ch = escapeHtml(cellChar(grid, i));
      const col = `rgb(${colors[j]},${colors[j + 1]},${colors[j + 2]})`;
      if (col === runCol) {
        runText += ch;
      } else {
        if (runText) line += `<span style="color:${runCol}">${runText}</span>`;
        runCol = col;
        runText = ch;
      }
    }
    if (runText) line += `<span style="color:${runCol}">${runText}</span>`;
    lines.push(line);
  }
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(grid.name)} ASCII</title>
<style>body{margin:0;padding:16px;background:${bg};color:${textCol};display:flex;justify-content:center}
pre{margin:0;font:bold 12px/1.12 Consolas,"DejaVu Sans Mono",Menlo,monospace;white-space:pre}</style>
</head><body><pre>${lines.join('\n')}</pre></body></html>`;
}

const ANSI_FG_CODES = [30, 31, 32, 33, 34, 35, 36, 37, 90, 91, 92, 93, 94, 95, 96, 97];
function asciiAnsi() {
  if (!grid) return '';
  const { cols, rows, colors, ansiIdx } = grid;
  const use16 = colourMode === 'ansi16';
  let outStr = '';
  for (let y = 0; y < rows; y++) {
    let lastCode = '';
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x, j = i * 4;
      const code = use16
        ? `\x1b[${ANSI_FG_CODES[ansiIdx[i] || 0]}m`
        : `\x1b[38;2;${colors[j]};${colors[j + 1]};${colors[j + 2]}m`;
      if (code !== lastCode) { outStr += code; lastCode = code; }
      outStr += cellChar(grid, i);
    }
    outStr += '\x1b[0m\n';
  }
  return outStr;
}

async function copyToClipboard(text, okMsg, failMsg) {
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
  $('msg').textContent = ok ? okMsg : failMsg;
  if (ok) setTimeout(() => { if ($('msg').textContent === okMsg) $('msg').textContent = ''; }, 2400);
}

$('savetxt').onclick = () => {
  if (!grid) return;
  download(`${grid.name}_ascii.txt`, new Blob([asciiText()], { type: 'text/plain;charset=utf-8' }));
};
$('savehtml').onclick = () => {
  if (!grid) return;
  download(`${grid.name}_ascii.html`, new Blob([asciiHtml()], { type: 'text/html;charset=utf-8' }));
};
$('saveansi').onclick = () => {
  if (!grid) return;
  download(`${grid.name}_ascii.ans`, new Blob([asciiAnsi()], { type: 'text/plain;charset=utf-8' }));
};
$('copy').onclick = () => {
  const text = asciiText();
  if (text) copyToClipboard(text, 'Text copied.', 'Copy failed. Use .txt instead.');
};

// Pure-JS GIF89a encoder (6x6x6 colour cube + 40 grey levels = 256 colours)
const GIF_PALETTE = (() => {
  const pal = new Uint8Array(256 * 3);
  let idx = 0;
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        pal[idx++] = Math.round(r * 51);
        pal[idx++] = Math.round(g * 51);
        pal[idx++] = Math.round(b * 51);
      }
    }
  }
  for (let k = 0; k < 40; k++) {
    const v = Math.round((k + 0.5) * 255 / 40);
    pal[idx++] = v; pal[idx++] = v; pal[idx++] = v;
  }
  return pal;
})();

function rgbaToGifIndices(rgba, count) {
  const idx = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const j = i * 4;
    const r = rgba[j], g = rgba[j + 1], b = rgba[j + 2];
    const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
    if (maxC - minC < 12) {
      const lum = Math.round((r + g + b) / 3);
      idx[i] = 216 + Math.min(39, Math.floor(lum * 40 / 256));
    } else {
      const ri = Math.round(r / 51), gi = Math.round(g / 51), bi = Math.round(b / 51);
      idx[i] = ri * 36 + gi * 6 + bi;
    }
  }
  return idx;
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
  let table = new Map();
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
        if (nextCode >= (1 << codeSize) && codeSize < 12) codeSize++;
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
  bytes.push(0xf7, 0x00, 0x00); // Global Color Table, 256 colours
  for (let i = 0; i < GIF_PALETTE.length; i++) bytes.push(GIF_PALETTE[i]);
  // NETSCAPE2.0 loop forever block
  bytes.push(0x21, 0xff, 0x0b);
  pushStr('NETSCAPE2.0');
  bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);
  for (const frameIndices of frames) {
    bytes.push(0x21, 0xf9, 0x04, 0x04);
    push16(delayCs);
    bytes.push(0x00, 0x00);
    bytes.push(0x2c);
    push16(0); push16(0); push16(w); push16(h);
    bytes.push(0x00, 0x08); // min LZW code size = 8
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
  const totalFrames = 24, delayMs = 125; // 24 * 125ms = 3.0s
  const scale = Math.min(1, 420 / Math.max(1, art.width));
  const gw = Math.max(1, Math.round(art.width * scale));
  const gh = Math.max(1, Math.round(art.height * scale));
  resizeCanvas(gifCanvas, gw, gh);
  const frames = [];
  for (let i = 0; i < totalFrames; i++) {
    if (!grid) break;
    if (!stream && matrixRain) { matrixTick++; draw(); }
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
  for (const [k, v] of Object.entries(s)) params.set(k, typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
  return '#s=' + btoa(unescape(encodeURIComponent(params.toString())));
}
function loadSettingsFromHash() {
  if (!location.hash.startsWith('#s=')) return false;
  try {
    const raw = decodeURIComponent(escape(atob(location.hash.slice(3))));
    const params = new URLSearchParams(raw);
    const s = {};
    for (const [k, v] of params.entries()) {
      if (['cols', 'boost', 'contrast', 'gamma', 'sharpness', 'edgesens'].includes(k)) s[k] = Number(v);
      else if (['auto', 'invert', 'glow', 'scanlines', 'matrixRain'].includes(k)) s[k] = v === '1';
      else s[k] = v;
    }
    activeLookId = s.activeLookId || '';
    renderLooks();
    applySettings(s);
    return true;
  } catch (_) {
    return false;
  }
}
$('sharelink').onclick = () => {
  const hash = buildSettingsHash();
  try { history.replaceState(null, '', hash); } catch (_) {}
  const url = location.href.split('#')[0] + hash;
  copyToClipboard(url, 'Settings link copied.', 'Link updated in address bar.');
};

$('flip').onclick = async () => {
  if ($('flip').disabled) return;
  $('flip').disabled = true;
  facing = facing === 'user' ? 'environment' : 'user';
  stopVideoSource();
  await startCamera();
};

$('record').onclick = () => {
  if (recorder && recorder.state !== 'inactive') return recorder.stop();
  if (!window.MediaRecorder || !art.captureStream) {
    $('msg').textContent = 'This browser cannot record video.';
    return;
  }
  if (artDirty) renderArtCanvas();
  const type = ['video/mp4', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)) || '';
  const options = type ? { mimeType: type, videoBitsPerSecond: 8e6 } : { videoBitsPerSecond: 8e6 };
  const chunks = [];
  let activeRecorder;
  try {
    activeRecorder = new MediaRecorder(art.captureStream(30), options);
  } catch (_) {
    $('msg').textContent = 'This browser cannot record ASCII video.';
    return;
  }
  recorder = activeRecorder;
  recorder.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  recorder.onstop = () => {
    const actual = activeRecorder.mimeType || type || 'video/webm';
    if (chunks.length) {
      download(`${grid ? grid.name : 'webcam'}_ascii.${actual.includes('mp4') ? 'mp4' : 'webm'}`, new Blob(chunks, { type: actual }));
    }
    if (recorder === activeRecorder) recorder = null;
    $('record').textContent = 'Record video';
    $('cols').disabled = $('reset').disabled = false;
  };
  recorder.start();
  $('record').textContent = 'Stop recording';
  $('cols').disabled = $('reset').disabled = true;
};

// Guided Tutorial (11 steps, collision-free spotlight + hand-drawn wiggly SVG arrow)
const TOUR_STEPS = [
  {
    target: 'source-group',
    title: 'Source',
    body: 'Choose your live webcam, open a photo or video, paste an image, or switch back to the moving demo.',
    delta: 'Freeze pauses the frame; Switch camera flips front/back on phones; Snap saves quick thumbnails.'
  },
  {
    target: 'chars-group',
    title: 'Style & Characters',
    body: 'Pick which symbols draw the picture — from classic ASCII and crisp Blocks to 2×4 Braille dots or your own phrase.',
    delta: 'Also try the 8 one-click Looks along the top bar for instant terminal, sketch, or Matrix styles.'
  },
  {
    target: 'colour-group',
    title: 'Colour & Background',
    body: 'Switch between One colour (with swatches), Full colour, 16-colour ANSI, or 4-shade greyscale, plus Pure black, Dark, or Paper background.',
    delta: 'Paper + One colour Ink looks great with Pencil sketch.'
  },
  {
    target: 'width-wrap',
    title: 'Width',
    body: 'Sets how many characters fit across the screen.',
    delta: 'Raise it for sharper detail; lower it for bolder letters and higher frame rate.'
  },
  {
    target: 'boost-wrap',
    title: 'Brightness',
    body: 'Adjusts overall light across the picture.',
    delta: 'Raise it if your room or photo looks too dark; lower it if bright spots wash out.'
  },
  {
    target: 'contrast-wrap',
    title: 'Contrast',
    body: 'Controls the gap between dark shadows and bright highlights.',
    delta: 'Raise it for punchier shapes; lower it for softer, smoother shading.'
  },
  {
    target: 'gamma-wrap',
    title: 'Gamma',
    body: 'Lifts midtones without blowing out bright areas — ideal for faces in normal room light.',
    delta: 'Raise it to brighten shadowed faces; lower it for deep, dramatic contrast.'
  },
  {
    target: 'dither-wrap',
    title: 'Dithering',
    body: 'Adds subtle dot grain to smooth out flat colour bands.',
    delta: 'Use Bayer 4×4 for fast live video, Floyd–Steinberg for crisp photos, or Off for clean steps.'
  },
  {
    target: 'edges-wrap',
    title: 'Edges',
    body: 'Detects strong outlines using | / - \\ strokes.',
    delta: 'Overlay mixes outlines onto shading; Outline draws a sketch. Raise Edge sens to catch fainter lines.'
  },
  {
    target: 'options-group',
    title: 'Options',
    body: 'Turn on Auto levels to keep lighting steady, Mirror for selfie view, Invert, Glow, Scanlines, Auto quality, Camera PiP, or Background removal.',
    delta: 'Auto levels smooths changes frame-by-frame so live video never flickers.'
  },
  {
    target: 'exportbar',
    title: 'Save & Share',
    body: 'Download your art as PNG, .txt, .html, ANSI, video, or a 3-second looping GIF, copy text (with U+2800 Braille spacing), or share a link to your look.',
    delta: 'Reset restores all default sliders and styles anytime.'
  }
];

let tourIndex = 0;
function rectOverlap(a, b) {
  const x = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
  const y = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  return x * y;
}

function buildWigglyArrow(x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist, uy = dy / dist;
  const nx = -uy, ny = ux;
  const segs = Math.max(4, Math.min(10, Math.round(dist / 22)));
  const amp = Math.min(6, Math.max(2.5, dist * 0.05));
  let d = `M ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  let prevX = x1, prevY = y1;
  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    const wave = i === segs ? 0 : Math.sin(i * 1.9 + tourIndex) * amp;
    const px = x1 + dx * t + nx * wave;
    const py = y1 + dy * t + ny * wave;
    const mx = (prevX + px) / 2, my = (prevY + py) / 2;
    d += ` Q ${prevX.toFixed(1)} ${prevY.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
    prevX = px; prevY = py;
  }
  d += ` L ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  // Hand-drawn open chevron arrowhead pointing into (x2, y2)
  const head = 10;
  const angle = Math.atan2(dy, dx);
  const a1 = angle - 2.65, a2 = angle + 2.65;
  const hx1 = x2 + Math.cos(a1) * head, hy1 = y2 + Math.sin(a1) * head;
  const hx2 = x2 + Math.cos(a2) * head, hy2 = y2 + Math.sin(a2) * head;
  d += ` M ${hx1.toFixed(1)} ${hy1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)} L ${hx2.toFixed(1)} ${hy2.toFixed(1)}`;
  return d;
}

function positionTour(shouldScroll = false) {
  if ($('tourlayer').hidden) return;
  const step = TOUR_STEPS[tourIndex];
  const el = $(step.target);
  if (!el) return;
  if (shouldScroll) {
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
  }

  const vw = window.innerWidth, vh = window.innerHeight;
  const r = el.getBoundingClientRect();
  const pad = 4;
  const spot = {
    left: Math.max(2, r.left - pad),
    top: Math.max(2, r.top - pad),
    right: Math.min(vw - 2, r.right + pad),
    bottom: Math.min(vh - 2, r.bottom + pad)
  };
  spot.width = Math.max(12, spot.right - spot.left);
  spot.height = Math.max(12, spot.bottom - spot.top);

  const spotEl = $('tourspot');
  spotEl.style.left = `${spot.left}px`;
  spotEl.style.top = `${spot.top}px`;
  spotEl.style.width = `${spot.width}px`;
  spotEl.style.height = `${spot.height}px`;

  const note = $('tournote');
  const nw = note.offsetWidth, nh = note.offsetHeight;
  const margin = 10, gap = 22;
  const clampX = x => Math.max(margin, Math.min(vw - nw - margin, x));
  const clampY = y => Math.max(margin, Math.min(vh - nh - margin, y));

  const spotCx = (spot.left + spot.right) / 2;
  const spotCy = (spot.top + spot.bottom) / 2;

  const candidates = [
    { side: 'right', x: spot.right + gap, y: clampY(spotCy - nh / 2) },
    { side: 'left', x: spot.left - gap - nw, y: clampY(spotCy - nh / 2) },
    { side: 'above', x: clampX(spotCx - nw / 2), y: spot.top - gap - nh },
    { side: 'below', x: clampX(spotCx - nw / 2), y: spot.bottom + gap },
    { side: 'above', x: margin, y: margin },
    { side: 'below', x: vw - nw - margin, y: vh - nh - margin }
  ].map(c => {
    const x = clampX(c.x), y = clampY(c.y);
    const nr = { left: x, top: y, right: x + nw, bottom: y + nh };
    const safeSpot = { left: spot.left - 8, top: spot.top - 8, right: spot.right + 8, bottom: spot.bottom + 8 };
    const overlap = rectOverlap(nr, safeSpot);
    const cx = x + nw / 2, cy = y + nh / 2;
    const dist = Math.hypot(cx - spotCx, cy - spotCy);
    return { ...c, x, y, nr, overlap, dist };
  });

  candidates.sort((a, b) => (a.overlap - b.overlap) || (a.dist - b.dist));
  const chosen = candidates[0];
  note.style.left = `${chosen.x}px`;
  note.style.top = `${chosen.y}px`;

  // Connect nearest facing edge points so arrow spans the gap cleanly
  const nRect = chosen.nr;
  let ax, ay, tx, ty;
  if (nRect.left >= spot.right) {
    ax = nRect.left; ay = Math.max(nRect.top + 14, Math.min(nRect.bottom - 14, spotCy));
    tx = spot.right + 3; ty = spotCy;
  } else if (nRect.right <= spot.left) {
    ax = nRect.right; ay = Math.max(nRect.top + 14, Math.min(nRect.bottom - 14, spotCy));
    tx = spot.left - 3; ty = spotCy;
  } else if (nRect.bottom <= spot.top) {
    ax = Math.max(nRect.left + 16, Math.min(nRect.right - 16, spotCx)); ay = nRect.bottom;
    tx = spotCx; ty = spot.top - 3;
  } else {
    ax = Math.max(nRect.left + 16, Math.min(nRect.right - 16, spotCx)); ay = nRect.top;
    tx = spotCx; ty = spot.bottom + 3;
  }
  $('tourpath').setAttribute('d', buildWigglyArrow(ax, ay, tx, ty));
}

function renderTourStep() {
  const step = TOUR_STEPS[tourIndex];
  $('tourtitle').textContent = step.title;
  $('tourstep').textContent = `${tourIndex + 1} / ${TOUR_STEPS.length}`;
  $('tourbody').textContent = step.body;
  $('tourdelta').textContent = step.delta;
  $('tourback').disabled = tourIndex === 0;
  $('tournext').textContent = tourIndex === TOUR_STEPS.length - 1 ? 'Done' : 'Next';
  positionTour(true);
  requestAnimationFrame(() => positionTour(false));
}

function openTour(startAt = 0) {
  tourIndex = Math.max(0, Math.min(TOUR_STEPS.length - 1, startAt));
  $('welcome').hidden = true;
  $('tourlayer').hidden = false;
  renderTourStep();
}

function closeTour(markSeen = true) {
  $('tourlayer').hidden = true;
  if (markSeen) {
    try { localStorage.setItem(TOUR_KEY, '1'); } catch (_) {}
  }
  if (sourceKind === 'demo' && !paused) $('welcome').hidden = false;
}

function nextTourStep() {
  if (tourIndex >= TOUR_STEPS.length - 1) closeTour(true);
  else { tourIndex++; renderTourStep(); }
}

function prevTourStep() {
  if (tourIndex > 0) { tourIndex--; renderTourStep(); }
}

$('tourbtn').onclick = () => openTour(0);
$('tournext').onclick = nextTourStep;
$('tourback').onclick = prevTourStep;
$('tourskip').onclick = () => closeTour(true);
window.addEventListener('resize', () => positionTour(false));
window.addEventListener('scroll', () => positionTour(false), true);

// Initial setup
renderLooks();
renderCharCards();
renderSwatches();
updateColourButtons();
renderPresets();
syncAppearance();
showValues();
loadSettingsFromHash();
startDemo(true);
try {
  if (!localStorage.getItem(TOUR_KEY)) {
    requestAnimationFrame(() => openTour(0));
  }
} catch (_) {}
