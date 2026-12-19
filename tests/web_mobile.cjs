// Chrome touch emulation. Camera permission and frames use a synthetic device.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

async function main() {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
  });
  try {
    const page = await browser.newPage({
      isMobile: true, hasTouch: true, deviceScaleFactor: 3,
      viewport: {width: 390, height: 844}
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const url = pathToFileURL(path.resolve(__dirname, '../web/index.html')).href;
    await page.goto(url);
    const preview = () => page.locator('#canvaswrap').boundingBox();
    const settle = () => page.evaluate(() => new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const session = await page.context().newCDPSession(page);
    async function drag(x, y, dx, dy) {
      const send = (type, touchPoints) => session.send('Input.dispatchTouchEvent', {type, touchPoints});
      await send('touchStart', [{x, y}]);
      for (let i = 1; i <= 5; i++) {
        await send('touchMove', [{x: x + dx * i / 5, y: y + dy * i / 5}]);
      }
      await send('touchEnd', []);
      await settle();
    }

    await page.tap('#cam');
    await page.waitForFunction(() => grid?.isLiveVideo && !$('pip').hidden);
    const initial = await preview();
    // Wait for inertial scrolling to finish before aiming at the slider.
    await page.evaluate(() => {
      window.panelSettled = new Promise(resolve =>
        $('panel').addEventListener('scrollend', () => resolve(true), {once: true}));
    });
    await drag(175, 810, 0, -260);
    await page.evaluate(() => window.panelSettled);
    assert.ok(await page.evaluate(() => $('panel').scrollTop > 0));
    assert.deepEqual(await preview(), initial);
    await page.locator('#contrast').evaluate(el => el.scrollIntoView({block: 'center'}));
    await settle();
    const slider = await page.locator('#contrast').boundingBox();
    await drag(slider.x + slider.width * .4, slider.y + slider.height / 2, slider.width * .4, 0);
    assert.ok(await page.evaluate(() => +$('contrast').value > 1.1));
    assert.deepEqual(await preview(), initial);
    await page.tap('#compare');
    const handle = await page.locator('#splithandle').boundingBox();
    await drag(handle.x + 1, handle.y + handle.height / 2, 90, 0);
    assert.ok(await page.evaluate(() => splitRatio > .65));
    await page.waitForFunction(() => !draggingSplit);
    await page.tap('#compare');
    await page.waitForFunction(() => !comparing);
    await page.tap('#snap');
    assert.deepEqual(await preview(), initial);
    // Comparing starts a new editing sequence.
    await page.tap('[data-char=binary]');
    await page.tap('[data-char=blocks]');
    await page.tap('[data-char=detailed]');
    await page.tap('[data-char=standard]');
    await page.locator('#tip-action').waitFor({state:'visible', timeout:4000});
    assert.equal(await page.textContent('#tip-action'), 'Freeze');
    await page.tap('#tip-action');
    assert.equal(await page.isVisible('#edit-tip'), false);
    assert.equal(await page.isVisible('#pip'), false);
    await page.tap('#freeze');
    await page.waitForFunction(() => grid.isLiveVideo && !$('pip').hidden);
    await page.tap('#flip');
    await page.waitForFunction(() => sourceKind === 'camera' && !$('flip').disabled);
    assert.ok(await page.evaluate(() => +$('contrast').value > 1.1));
    await page.tap('#cam');
    await page.tap('#demobtn');
    await page.tap('#freeze');

    // Rotate and resize the same page to catch stale canvas dimensions. Scrolling to the
    // last setting must leave the preview in the same place.
    for (const [width, height] of [[320,568], [360,640], [390,844], [430,932], [768,1024],
      [568,320], [667,375], [844,390], [932,430], [390,844]]) {
      await page.setViewportSize({width,height});
      await settle();
      const before = await preview();
      if (height > width) {
        assert.ok(Math.abs(before.height - (height / 2 - 50)) < 2, JSON.stringify(before));
      } else {
        assert.ok(before.width >= width * .5 && before.height > height * .6);
      }
      await page.tap('#presetname');
      await page.locator('#presetname').fill('Mobile settings');
      await page.tap('#savepreset');
      await settle();
      assert.deepEqual(await preview(), before, 'scroll moved preview');
      assert.deepEqual(await page.evaluate(() => {
        const overflow = ['panel','stage','exportbar'].filter(id => $(id).scrollWidth > $(id).clientWidth + 1);
        if (scrollY || scrollX || document.body.scrollHeight > innerHeight + 1) overflow.push('page');
        if (Math.abs(out.width - Math.round(out.clientWidth * devicePixelRatio)) > 1) overflow.push('canvas');
        return overflow;
      }), [], width + ' overflow');
      await page.tap('#more');
      assert.equal(await page.isVisible('#reset'), true);
      await page.tap('#reset');
      assert.equal(await page.isVisible('#reset'), false);
      await page.tap('#help');
      await page.evaluate(() => {
        // Check every step on every viewport. A guide can be fully on screen yet still
        // hide the control it is explaining.
        for (let i = 0; i < 9; i++) {
          const card = $('tour-card').getBoundingClientRect();
          const target = $('tour-focus').getBoundingClientRect();
          const overlap = card.left < target.right && card.right > target.left &&
            card.top < target.bottom && card.bottom > target.top;
          if (overlap || card.top < 0 || card.left < 0 || card.right > innerWidth ||
              card.bottom > innerHeight || target.height < 10) {
            throw Error('Tour step ' + (i + 1) + ' clipped at ' + innerWidth);
          }
          $('tour-next').click();
        }
        if ($('tour').open) throw Error('Done did not close the tour');
      });
      console.log(width + 'x' + height + ' passed');
    }
    // Simulate the reduced layout viewport of a phone with a keyboard open.
    await page.tap('[data-char="mytext"]');
    await page.tap('#mytext');
    await page.setViewportSize({width:390, height:354});
    await page.locator('#mytext').fill('HELLO');
    await settle();
    const field = await page.locator('#mytext').boundingBox();
    assert.ok(field.y >= (await page.locator('#panel').boundingBox()).y && field.y + field.height <= 354,
      'keyboard obscured input ' + JSON.stringify(field));
    await page.locator('#mytext').blur();
    await page.setViewportSize({width:390, height:844});
    await settle();
    assert.deepEqual(await preview(), initial);
    await page.tap('#more');
    const [download] = await Promise.all([page.waitForEvent('download'), page.tap('#savetxt')]);
    assert.match(download.suggestedFilename(), /\.txt$/);
    if (await page.isVisible('#full')) {
      await page.tap('#full');
      await page.waitForFunction(() => document.fullscreenElement);
      await page.tap('#full');
      await page.waitForFunction(() => !document.fullscreenElement);
    }
    assert.deepEqual(errors, []);
    console.log('Mobile checks passed');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
