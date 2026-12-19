// The tour only scrolls to controls. It never changes artwork or requests a camera.
(() => {
  const tour = $('tour'), card = $('tour-card'), ring = $('tour-focus');
  const steps = [
    ['#source-group .row', 'Choose a source', 'Demo runs locally. Open a photo or video, or choose Use camera to start a live preview. Blue marks the active source.'],
    ['#source-group .row:last-child', 'Catch a frame', 'Freeze stops the preview so you can adjust a frame. Resume continues playback. Snap saves a thumbnail you can download.'],
    ['#charcards', 'Pick your characters', 'Standard uses familiar symbols. Try Blocks for solid shapes, Braille HD for fine dots, or My text for a repeating phrase.'],
    ['#colourmodes', 'Choose a colour style', 'Full colour keeps the original hues. One colour reveals swatches. Try 16 colours or 4-shade for a simpler look.'],
    ['#width-wrap', 'Balance detail and speed', 'More columns bring out smaller features. Lower Detailing for smoother video. Use brightness and contrast to bring out shadows.'],
    ['#options-group .checks', 'Stabilise the preview', 'Auto levels adapts to changes in light. Auto quality temporarily reduces detail when live rendering slows down.'],
    ['#presetname', 'Keep a favourite look', 'Give your settings a name and select Save. Choose the saved name later to apply that look in this browser.'],
    ['#compare', 'Check the original', 'Turn on split compare and drag the divider. Pinch or use the zoom buttons to inspect detail. Fit restores the whole frame.'],
    ['#exportbar', 'Save and share', 'PNG saves a picture. Copy text gives you the characters. Look under More on phones for other formats, a settings link and Reset.']
  ];
  let index = 0, scrollTop = 0;
  const bound = (value, max) => Math.max(0, Math.min(value, max));

  // Scroll the controls inside their own panel before measuring the target. Otherwise a
  // later step can point to a setting outside the visible area.
  function position() {
    if (!tour.open) return;
    const target = document.querySelector(steps[index][0]);
    const panel = $('panel');
    if (panel.contains(target)) {
      const bounds = target.getBoundingClientRect();
      panel.scrollTop += bounds.top + bounds.height / 2 - panel.getBoundingClientRect().top - panel.clientHeight / 2;
    }
    const r = target.getBoundingClientRect();
    const w = tour.clientWidth, h = tour.clientHeight;
    const focus = {
      left: Math.max(2, r.left - 4), top: Math.max(2, r.top - 4),
      right: Math.min(w - 2, r.right + 4), bottom: Math.min(h - 2, r.bottom + 4)
    };
    Object.assign(ring.style, {
      left: focus.left + 'px', top: focus.top + 'px',
      width: focus.right - focus.left + 'px', height: focus.bottom - focus.top + 'px'
    });

    // Prefer a side that fits the entire card, reserving room for the arrow.
    const gap = 27, margin = 10;
    // On short landscape phones use the preview column beside the controls.
    const room = w - focus.right - gap - margin;
    card.style.maxWidth = panel.contains(target) && room >= 240 ? room + 'px' : '';
    const cw = card.offsetWidth, ch = card.offsetHeight;
    const cx = (focus.left + focus.right) / 2, cy = (focus.top + focus.bottom) / 2;
    let x = margin + bound(cx - cw / 2 - margin, w - cw - 2 * margin);
    let y = margin + bound(cy - ch / 2 - margin, h - ch - 2 * margin);
    let side;
    if (room + 0.5 >= cw) {
      side = 'right'; x = focus.right + gap;
    } else if (focus.left >= cw + gap + margin) {
      side = 'left'; x = focus.left - cw - gap;
    } else if (h - focus.bottom >= focus.top) {
      side = 'below'; y = focus.bottom + gap;
    } else {
      side = 'above'; y = focus.top - ch - gap;
    }
    const horizontal = side === 'left' || side === 'right';
    const tip = horizontal ? cy - y : cx - x;
    card.style.setProperty('--tip', (6 + bound(tip - 17, (horizontal ? ch : cw) - 34)) + 'px');
    card.dataset.side = side;
    card.style.left = x + 'px';
    card.style.top = y + 'px';
  }

  function showStep(step) {
    index = step;
    $('tour-progress').textContent = 'Step ' + (index + 1) + ' of ' + steps.length;
    $('tour-title').textContent = steps[index][1];
    $('tour-description').textContent = steps[index][2];
    $('tour-back').disabled = !index;
    $('tour-next').textContent = index === steps.length - 1 ? 'Done' : 'Next';
    position();
    $('tour-next').focus({preventScroll:true});
  }

  // Leave fullscreen before starting the guide because fullscreen hides the settings
  // panel. Remember its scroll position so closing the guide returns to the previous edit.
  async function startTour() {
    if (tour.open) return;
    closeExports();
    hideEditTip();
    if (document.fullscreenElement) await document.exitFullscreen();
    scrollTop = $('panel').scrollTop;
    tour.showModal();
    showStep(0);
  }

  $('help').onclick = startTour;
  $('tour-skip').onclick = () => tour.close();
  $('tour-back').onclick = () => showStep(index - 1);
  $('tour-next').onclick = () => index === steps.length - 1 ? tour.close() : showStep(index + 1);
  tour.onclose = () => {
    $('panel').scrollTop = scrollTop;
    $('help').focus({preventScroll:true});
  };
  tour.onkeydown = event => {
    if (event.key === 'ArrowRight') $('tour-next').click();
    if (event.key === 'ArrowLeft') $('tour-back').click();
  };
  document.addEventListener('keydown', event => {
    if (event.key === '?' && !event.target.matches('input, textarea, select')) startTour();
  });
  // Recalculate the arrow position after rotation or resizing. A step that fits beside a
  // control in landscape may need to move above it in portrait.
  new ResizeObserver(position).observe(tour);
})();
