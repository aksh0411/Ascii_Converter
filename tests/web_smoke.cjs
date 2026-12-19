// Run with Node, playwright-core and an installed Chrome browser.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const { chromium } = require('playwright-core');

async function testStudio() {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    async function checkDefaults(cols, photo = false) {
      const settings = await page.evaluate(() => currentSettings());
      const expected = {
        cols, boost: 1.4, contrast: 1.1, sharpness: photo ? 0.7 : 0.5,
        auto: true, autoq: !photo, dither: photo ? 'floyd' : 'off',
        charMode: 'standard', colourMode: 'full', mirror: true,
        edgesOn: false, invert: false, glow: false, scanlines: false
      };
      for (const [key, value] of Object.entries(expected)) assert.equal(settings[key], value, key);
    }
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(path.resolve(__dirname, '../web/index.html')).href);
    async function checkSource(id) {
      assert.deepEqual(await page.locator('#source-group .active').evaluateAll(nodes => nodes.map(n => n.id)), [id]);
    }
    await checkSource('demobtn');
    for (const selector of ['#fit', '#save', '#savehtml', '#reset', '#help']) {
      const style = await page.locator(selector).evaluate(button => {
        const css = getComputedStyle(button);
        return [css.backgroundColor, css.borderTopColor];
      });
      assert.deepEqual(style, ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)']);
    }
    assert.ok(await page.evaluate(() => !stream && grid.name === 'demo' && grid.letters.some(Boolean)));
    await page.click('#help');
    await page.click('#tour-next');
    await page.click('#tour-back');
    assert.equal(await page.textContent('#tour-title'), 'Choose a source');
    await page.click('#tour-skip');
    await page.keyboard.press('?');
    await page.waitForSelector('#tour[open]');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#tour', {state:'hidden'});
    await page.waitForFunction(() => $('fps').textContent.includes('fps'));
    console.log('Live demo', await page.textContent('#fps'));
    await page.click('#freeze');
    assert.equal(await page.textContent('#fps'), 'Paused');
    await page.click('#freeze');
    await page.evaluate(() => {
      stopDemo();
      resetTiming();
      resetQuality();
      // Supply exact frame times to isolate the first-interval count and both directions
      // of Auto quality from changes in machine load.
      for (let i = 0; i <= 60; i++) recordFpsSample(i * 1000 / 30, 32);
      if ($('fps').textContent !== '30 fps · 32.0 ms') throw Error('FPS interval');
      convertImage();
      if (grid.cols >= 150 || $('cols').value !== '150') throw Error('Auto detail');
      for (let i = 61; i <= 420; i++) recordFpsSample(i * 1000 / 30, 5);
      convertImage();
      if (grid.cols !== 150) throw Error('Detail recovery');
      const src = makeCanvas(480, 280);
      const c = src.getContext('2d');
      c.fillStyle = 'white';
      c.fillRect(240, 0, 240, 280);
      src.toBlob(blob => loadFile(new File([blob], 'contrast.png', { type: 'image/png' })));
    });
    await page.waitForFunction(() => sourceKind === 'image');
    await checkSource('file-source');
    await checkDefaults(250, true);
    assert.equal(await page.evaluate(() => grid.cols), 250);
    await page.evaluate(() => applySettings({cols: 80, dither: 'off', auto: false}));
    await page.click('#reset');
    await checkDefaults(250, true);
    await page.evaluate(() => {
      for (const {id} of CHAR_MODES) {
        // Run each ramp through all three dither settings. The split black and white
        // fixture exposes stray dots and invisible characters at both ends of the range.
        for (const dither of ['off', 'floyd', 'bayer']) {
          applySettings({charMode: id, cols: 60, dither, customramp: 'ab', boost: 1});
          const lines = asciiText().trimEnd().split('\n');
          if (lines.length !== 20 || [...lines[0]].length !== 60) throw Error(id + ' grid');
          const blank = id === 'braille' ? '\u2800' : ' ';
          if (!lines[0].startsWith(blank.repeat(29))) throw Error(id + ' shadows');
          if (id !== 'mytext') {
            const dense = id === 'braille' ? '\u28ff' : [...getActiveRamp()].at(-1);
            if (!lines[0].endsWith(dense.repeat(29))) throw Error(id + ' highlights');
          }
          renderArtCanvas();
          if (!artImgData.data.some((v, i) => i % 4 !== 3 && v)) throw Error(id + ' empty raster');
        }
      }
      for (const colourMode of ['one', 'full', 'ansi16', 'gray4']) {
        applySettings({colourMode, charMode: 'standard', cols: 135, edgesOn: true});
        renderArtCanvas();
      }
      $('compare').click();
      $('zin').click();
      $('fit').click();
      $('compare').click();
    });
    await page.evaluate(() => {
      applySettings({charMode: 'blocks', cols: 60, edgesOn: true, dither: 'off'});
      renderArtCanvas();
      const pixels = ctx.getImageData(0, 0, art.width, art.height).data;
      // Check against each cell's post-brightness colour, including the
      // boundary with black. A font gutter or slash would break this.
      for (let y = 0; y < art.height; y++) {
        for (let x = art.width / 2; x < art.width; x++) {
          const i = Math.floor(y / CH) * grid.cols + Math.floor(x / CW);
          if (grid.letters[i] !== 4 || pixels[(y * art.width + x) * 4] !== grid.colors[i * 4]) throw Error('Block seam at ' + x + ',' + y);
        }
      }
      if (/[^ \u2591-\u2593\u2588\n]/.test(asciiText())) throw Error('Unexpected block edge glyph');
      applySettings({charMode: 'standard', cols: 135});
    });
    for (const selector of ['#glow', '#scanlines', '#glow', '#scanlines']) await page.click(selector);
    assert.equal(await page.textContent('#tip-action'), 'Compare');
    await page.click('#tip-close');
    assert.equal(await page.isVisible('#edit-tip'), false);
    for (const id of ['save','savetxt','savehtml','saveansi','savegif']) {
      const waiting = page.waitForEvent('download');
      await page.click('#' + id);
      const download = await waiting;
      const file = await download.path();
      assert.ok(require('node:fs').statSync(file).size > 100, id);
      if (id === 'save' || id === 'savegif') {
        const data = require('node:fs').readFileSync(file).toString('base64');
        const width = await page.evaluate(async data => {
          const img = new Image();
          img.src = 'data:image/' + data;
          await img.decode();
          return img.width;
        }, (id === 'save' ? 'png' : 'gif') + ';base64,' + data);
        assert.equal(width, id === 'save' ? 1080 : 420);
      }
    }
    await page.click('#cam');
    await page.waitForFunction(() => sourceKind === 'camera' && grid?.isLiveVideo);
    await checkDefaults(135);
    await checkSource('cam');
    await page.evaluate(() => {
      applySettings({sharpness: 1.2});
      for (let i = 0; i < 12; i++) $('sharpness').dispatchEvent(new Event('input', {bubbles:true}));
    });
    await page.click('[data-char=blocks]');
    await page.click('[data-char=detailed]');
    await page.click('[data-char=standard]');
    assert.equal(await page.isVisible('#edit-tip'), false);
    await page.click('#glow');
    assert.equal(await page.textContent('#tip-action'), 'Freeze');
    await page.click('#tip-action');
    assert.equal(await page.isVisible('#edit-tip'), false);
    await page.waitForFunction(() => stillFromCamera && !grid.isLiveVideo);
    await page.click('#freeze');
    await page.waitForFunction(() => grid.isLiveVideo);
    assert.equal(await page.evaluate(() => currentSettings().sharpness), 1.2);
    await page.click('#reset');
    await checkDefaults(135);
    // Allow time for encoder startup, then reopen the downloaded clip. A successful
    // download alone can still be an unplayable header.
    await page.click('#record');
    await page.waitForTimeout(5500);
    const videoDownload = page.waitForEvent('download', {timeout: 15000});
    await page.click('#record');
    const clip = await videoDownload;
    await page.click('#cam');
    await page.setInputFiles('#file', {
      name: clip.suggestedFilename(),
      mimeType: clip.suggestedFilename().endsWith('mp4') ? 'video/mp4' : 'video/webm',
      buffer: require('node:fs').readFileSync(await clip.path())
    });
    await page.waitForFunction(() => sourceKind === 'video' && grid.isLiveVideo && video.currentTime > 0);
    await page.click('#freeze');
    assert.equal(await page.evaluate(() => video.paused), true);
    await checkDefaults(150);
    await checkSource('file-source');
    assert.equal(await page.evaluate(() => grid.cols), 150);
    await page.click('#demobtn');
    await page.waitForFunction(() => grid.name === 'demo' && grid.isLiveVideo);
    assert.deepEqual(errors, []);
    console.log('Studio checks passed');
  } finally {
    await browser.close();
  }
}
testStudio().catch(error => { console.error(error); process.exitCode = 1; });
