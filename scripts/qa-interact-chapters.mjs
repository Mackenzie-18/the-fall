// Per-chapter checks for scripts/qa-interact.mjs: each drives the scene gesture (a real mouse or touch on
// the canvas where it can), then the dock control by keyboard, and reads the result back from the layer.
// Each takes "before" and "after" screenshots at the moment of the interaction.

import { readFileSync } from 'node:fs';
// the router's block list, read from the source (whirl.js pulls in three and the apple, which need a page)
const BLOCK = readFileSync(new URL('../src/core/whirl.js', import.meta.url), 'utf8').match(/export const BLOCK = '([^']+)'/)[1];

const near = (a, b, e) => Math.abs(a - b) <= e;
const qa = (page, k, name, ...a) => page.evaluate(([k, name, a]) => window.__apple.interact(k, name, ...a), [k, name, a]);
/** Screen position of a group-local point in chapter k (project through the live camera). */
const screenOf = (page, k, x, y, z = 0) => page.evaluate(([k, x, y, z]) => window.__apple.project(k, x, y, z), [k, x, y, z]);
/** Focus the dock control whose text matches, then press keys on it. */
async function dockKeys(page, text, keys) {
  const el = page.locator('.dock__set:not([hidden]) > *', { hasText: text }).first();
  // a toggle is the button itself; a slider's input sits inside its box
  const input = (await el.evaluate((e) => e.matches('input, button'))) ? el : el.locator('input, button').first();
  await input.focus();
  for (const k of keys) await page.keyboard.press(k);
  return input;
}
/** True when the dock control labelled text is on screen (each shows only in its own part of the chapter). */
const dockShows = (page, text) => page.locator('.dock__set:not([hidden]) > *', { hasText: text }).first().isVisible();
async function tap(page, mobile, x, y) {
  if (mobile) await page.touchscreen.tap(x, y);
  else { await page.mouse.move(x, y); await page.waitForTimeout(80); await page.mouse.click(x, y); }
}
async function drag(page, mobile, x0, y0, x1, y1, steps = 12) {
  if (mobile) {
    // touch drag through CDP-free pointer events: Playwright's touchscreen only taps, so dispatch pointer events
    await page.evaluate(([x0, y0, x1, y1, steps]) => new Promise((res) => {
      const ev = (type, x, y) => window.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerType: 'touch', isPrimary: true, bubbles: true }));
      ev('pointerdown', x0, y0);
      let i = 0;
      const step = () => { i++; ev('pointermove', x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps); if (i < steps) requestAnimationFrame(step); else { ev('pointerup', x1, y1); res(); } };
      requestAnimationFrame(step);
    }), [x0, y0, x1, y1, steps]);
  } else {
    await page.mouse.move(x0, y0); await page.waitForTimeout(80);
    await page.mouse.down();
    for (let i = 1; i <= steps; i++) { await page.mouse.move(x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps); await page.waitForTimeout(16); }
    await page.mouse.up();
  }
}

export const CHAPTERS = {
  async ancient({ page, w, mobile, ids, go, fail, note, shot }) {
    const k = ids.indexOf('ancient');
    // the lever shot: drag the fulcrum toward the stone (N up), then use the slider's keys
    await go('ancient', 0.8);
    await shot('before');
    const s0 = await qa(page, k, 'state');
    const p = await screenOf(page, k, s0.px, -24.2, 0);
    await drag(page, mobile, p.x, p.y, p.x - (mobile ? 60 : 120), p.y);
    await page.waitForTimeout(700);
    const s1 = await qa(page, k, 'state');
    if (!(s1.nt > 4)) fail(`fulcrum drag left N at ${s1.nt}`);
    if (!near(s1.ratio, s1.nt, 0.02) || !near(s1.d1 + s1.d2, 3.5, 1e-6)) fail(`lever: ratio ${s1.ratio} for N ${s1.nt}, beam ${s1.d1 + s1.d2}`);
    if (!near(s1.stone, Math.cbrt(s1.nt / 4), 0.01)) fail(`stone scale ${s1.stone} for N ${s1.nt}`);
    if (!s1.tag.includes(`${s1.nt} ×`)) fail(`tag says "${s1.tag}"`);
    await shot('after');
    // keyboard: Home → N 1, End → 9
    await dockKeys(page, 'Fulcrum', ['Home']);
    await page.waitForTimeout(600);
    const s2 = await qa(page, k, 'state');
    await dockKeys(page, 'Fulcrum', ['End']);
    await page.waitForTimeout(600);
    const s3 = await qa(page, k, 'state');
    if (s2.nt !== 1 || s3.nt !== 9 || !near(s3.ratio, 9, 0.02)) fail(`slider keys gave N ${s2.nt} then ${s3.nt}`);
    note(`fulcrum drag → N ${s1.nt} (d₁/d₂ ${s1.ratio.toFixed(2)}, stone ×${s1.stone.toFixed(2)}); keys → ${s2.nt}, ${s3.nt}`);
    await qa(page, k, 'setN', 4);
    // tap the bath: replays from the plunge
    await go('ancient', 0.36);
    const b = await screenOf(page, k, 0, -12.6, 0.6);
    await tap(page, mobile, b.x, b.y);
    await page.waitForTimeout(400);
    const r = await page.evaluate(() => ({ playing: window.__apple.replay.playing, t: window.__apple.state.t }));
    if (!r.playing || r.t > 0.36) fail(`bath tap did not replay (${JSON.stringify(r)})`);
    note(`bath tap → replay at t ${r.t.toFixed(3)}`);
    await page.waitForTimeout(3500);
  },

  async revolution({ page, w, mobile, ids, go, fail, note, shot }) {
    const k = ids.indexOf('revolution');
    // the orbit: point at perihelion (4× the slowest), then aphelion (1×), then the slider by keys
    await go('revolution', 0.8);
    await shot('before');
    const read = () => qa(page, k, 'marker');
    const at = async (deg) => { const p = await qa(page, k, 'pointAt', deg); return screenOf(page, k, p.x, p.y, p.z); };
    // vis-viva, worked independently: v/v_aph = √((2/r − 1/a)/(2/r_aph − 1/a)), r = a(1 − e²)/(1 + e cos ν), a 3, e 0.6
    const expect = (deg) => { const r = 3 * 0.64 / (1 + 0.6 * Math.cos(deg * Math.PI / 180)); return Math.sqrt((2 / r - 1 / 3) / (2 / 4.8 - 1 / 3)); };
    // the closest point to perihelion that is not under the cards or the rail
    let nu0 = null, p = null;
    for (const d of [0, 20, 40, 60, 80, 100, 340, 320, 300]) {
      const q = await at(d);
      // free = what the router would see: nothing from its block list under the point
      // (with a 12 px margin: a touch near a card snaps onto it)
      const free = await page.evaluate(([x, y, sel]) => [[0, 0], [12, 0], [-12, 0], [0, 12], [0, -12]].every(([dx, dy]) => { const el = document.elementFromPoint(x + dx, y + dy); return !!el && !el.closest(sel); }), [q.x, q.y, BLOCK]);
      if (free) { nu0 = d; p = q; break; }
    }
    if (nu0 === null) { fail('no point near perihelion is free to point at'); return; }
    if (nu0 !== 0) {
      const q = await at(0);
      note(`perihelion (${Math.round(q.x)}, ${Math.round(q.y)}) is under ${await page.evaluate(([x, y, sel]) => { const el = document.elementFromPoint(x, y)?.closest(sel); return el ? `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}` : '?'; }, [q.x, q.y, BLOCK])}`);
    }
    if (mobile) await tap(page, true, p.x, p.y); else { await page.mouse.move(p.x - 30, p.y - 30); await page.mouse.move(p.x, p.y, { steps: 6 }); }
    await page.waitForTimeout(500);
    const m0 = await read();
    if (!m0.visible || !near(m0.nu, nu0, 6) || !near(m0.ratio, expect(m0.nu), 0.01) || !m0.tag.includes(`${expect(m0.nu).toFixed(1)}×`)) fail(`marker at ${nu0}° ${JSON.stringify(m0)}`);
    await shot('after');
    p = await at(180);
    if (mobile) await tap(page, true, p.x, p.y); else await page.mouse.move(p.x, p.y, { steps: 10 });
    await page.waitForTimeout(500);
    const m1 = await read();
    if (!m1.visible || !near(m1.ratio, 1, 0.05) || !m1.tag.includes('1.0×')) fail(`aphelion marker ${JSON.stringify(m1)}`);
    if (!mobile) await page.mouse.move(5, 5);
    await dockKeys(page, 'Point on orbit', ['Home']);
    await page.waitForTimeout(300);
    const m2 = await read();
    await dockKeys(page, 'Point on orbit', Array(36).fill('ArrowRight'));
    await page.waitForTimeout(300);
    const m3 = await read();
    if (!m2.visible || m2.nu !== 0 || !near(m2.ratio, 4, 0.01)) fail(`slider Home gave ${JSON.stringify(m2)}`);
    if (!m3.visible || m3.nu !== 180 || !near(m3.ratio, 1, 0.01)) fail(`slider → ×36 gave ${JSON.stringify(m3)}`);
    note(`orbit: ${m0.nu}° ${m0.ratio.toFixed(2)}× (expected ${expect(m0.nu).toFixed(2)}), aphelion ${m1.ratio.toFixed(2)}×; slider ${m2.nu}° ${m2.ratio.toFixed(2)}× → ${m3.nu}° ${m3.ratio.toFixed(2)}×`);
    await page.evaluate(() => document.activeElement?.blur());
    // the tower: tap it after the landing; the drop replays from the plank
    await go('revolution', 0.45);
    const tw = await screenOf(page, k, 2.0, -15.5, -0.4);
    await tap(page, mobile, tw.x, tw.y);
    await page.waitForTimeout(450);
    const r = await page.evaluate(() => ({ playing: window.__apple.replay.playing, t: window.__apple.state.t }));
    if (!r.playing || r.t > 0.3) fail(`tower tap did not replay (${JSON.stringify(r)})`);
    await page.waitForTimeout(700);
    await shot('replay');
    note(`tower tap → replay at t ${r.t.toFixed(3)}`);
    await page.waitForTimeout(3000);
  },

  async thermo({ page, w, mobile, ids, go, fail, note, shot }) {
    const k = ids.indexOf('thermo');
    const H = mobile ? 844 : 900;
    const kOf = (x) => Math.round(250 + 350 * Math.min(1, Math.max(0, x / w)));
    const cOf = (K) => { const c = Math.round(K - 273.15); return `${c < 0 ? '−' : ''}${Math.abs(c)} °C`; };
    const st = () => qa(page, k, 'state');
    // the molecules mid-jiggle: the scroll has the apple at 353 K
    await go('thermo', 0.53);
    await shot('before');
    const s0 = await st();
    if (s0.w > 0.01 || s0.shownK !== 353 || s0.slider !== 353) fail(`at rest: w ${s0.w}, shown ${s0.shownK} K, slider ${s0.slider} (want 0, 353, 353)`);
    // free points on a row (nothing from the router's block list under them)
    const free = async (xs, y) => {
      for (const x of xs) if (await page.evaluate(([x, y, sel]) => { const el = document.elementFromPoint(x, y); return !!el && !el.closest(sel); }, [x, y, BLOCK])) return x;
      return null;
    };
    const y = Math.round(H * (mobile ? 0.3 : 0.55));
    const xs = Array.from({ length: 24 }, (_, i) => Math.round(w * (0.02 + 0.04 * i)));
    const xL = await free(xs, y), xR = await free([...xs].reverse(), y);
    if (xL === null || xR === null || xR - xL < w * 0.4) { fail(`no free span to drag across (${xL}–${xR} at y ${y})`); return; }
    if (mobile) await drag(page, true, xL, y, xR, y, 14);
    else { await page.mouse.move(xL, y); await page.waitForTimeout(150); await page.mouse.move(xR, y, { steps: 8 }); }
    await page.waitForTimeout(900);
    const s1 = await st();
    const want = kOf(xR);
    if (s1.k !== want || s1.w < 0.95 || s1.shownK !== want) fail(`pointer at x ${xR} gave ${JSON.stringify(s1)}, expected ${want} K`);
    if (!near(s1.rate, Math.sqrt(want / 353), 0.01)) fail(`jiggle rate ${s1.rate} for ${want} K (√T gives ${Math.sqrt(want / 353).toFixed(3)})`);
    if (!s1.spot.includes(`${want} K · ${cOf(want)}`) || s1.spotOp < 0.95) fail(`viewfinder reads "${s1.spot}" (opacity ${s1.spotOp}) for ${want} K`);
    await shot('after');
    // and back to the cold end
    if (mobile) await drag(page, true, xR, y, xL, y, 14); else await page.mouse.move(xL, y, { steps: 8 });
    await page.waitForTimeout(900);
    const s2 = await st();
    if (s2.k !== kOf(xL) || !near(s2.rate, Math.sqrt(kOf(xL) / 353), 0.01)) fail(`back to x ${xL} gave ${JSON.stringify(s2)}`);
    await shot('cold');
    // keyboard on the dock slider: Home → 250 K, End → 600 K
    await dockKeys(page, 'Temperature', ['Home']);
    await page.waitForTimeout(800);
    const s3 = await st();
    await dockKeys(page, 'Temperature', ['End']);
    await page.waitForTimeout(800);
    const s4 = await st();
    if (s3.k !== 250 || !s3.spot.includes('250 K · −23 °C') || s4.k !== 600 || !s4.spot.includes('600 K · 327 °C') || !near(s4.rate, Math.sqrt(600 / 353), 0.01)) fail(`slider keys gave ${JSON.stringify(s3)} then ${JSON.stringify(s4)}`);
    await page.evaluate(() => document.activeElement?.blur());
    // leave the window: the scroll takes the temperature back
    await go('thermo', 0.75);
    await page.waitForTimeout(800);
    const s5 = await st();
    if (s5.w > 0.02) fail(`out of the window the reader still holds T (w ${s5.w.toFixed(3)})`);
    note(`T: x ${xR} → ${s1.k} K (rate ${s1.rate.toFixed(3)}, "${s1.spot.trim()}"), x ${xL} → ${s2.k} K; keys → ${s3.k}, ${s4.k} K; handed back w ${s5.w.toFixed(3)}`);
  },

  async em({ page, w, mobile, ids, go, fail, note, shot }) {
    const k = ids.indexOf('em');
    const H = mobile ? 844 : 900;
    const st = () => qa(page, k, 'state');
    const replayDone = () => page.waitForFunction(() => !window.__apple.replay.playing, null, { timeout: 12000 });
    // the coil, closed: charges run and the apple lags the ghost
    await go('em', 0.38);
    await shot('before');
    const s0 = await st();
    if (s0.open || s0.w !== 0 || !(s0.qOn > 0.05) || !(s0.y - s0.gy > 0.3)) fail(`closed at 0.38: ${JSON.stringify(s0)}`);
    // the toggle by keyboard: opens the circuit and replays the fall through the coil
    await dockKeys(page, 'Coil', ['Enter']);
    await page.waitForTimeout(700);
    const r = await page.evaluate(() => ({ playing: window.__apple.replay.playing, t: window.__apple.state.t }));
    const s1 = await st();
    if (!s1.open || s1.toggle !== false || !r.playing) fail(`coil toggle: open ${s1.open}, toggle ${s1.toggle}, replay ${JSON.stringify(r)}`);
    await replayDone();
    await page.evaluate(() => document.activeElement?.blur());
    // mid-fall, open: level with the ghost, no current, no Lenz tag, the scope on the open-circuit trace
    await go('em', 0.3);
    const s2 = await st();
    if (!s2.open || s2.w !== 1 || Math.abs(s2.y - s2.gy) > 0.01 || s2.qOn !== 0 || s2.cur !== 0 || s2.lenz !== 0 || !(s2.openTag > 0.9)) fail(`open at 0.3: ${JSON.stringify(s2)}`);
    if (!s2.scopeOpen || s2.scopeName !== 'open-circuit EMF' || !near(s2.peakRatio, 1.51, 0.02) || !near(s2.blade, 0.6, 1e-3)) fail(`open scope/switch: ${JSON.stringify(s2)}`);
    await shot('after');
    // and closed again: braked
    await dockKeys(page, 'Coil', ['Enter']);
    await page.waitForTimeout(300);
    await replayDone();
    await page.evaluate(() => document.activeElement?.blur());
    await go('em', 0.3);
    const s3 = await st();
    if (s3.open || s3.w !== 0 || !(s3.y - s3.gy > 0.1) || s3.scopeOpen || s3.blade !== 0) fail(`closed again at 0.3: ${JSON.stringify(s3)}`);
    note(`coil: closed y−ghost ${(s0.y - s0.gy).toFixed(2)} at 0.38; open y−ghost ${(s2.y - s2.gy).toExponential(1)}, qOn ${s2.qOn}, EMF peak ×${s2.peakRatio.toFixed(2)}; closed again y−ghost ${(s3.y - s3.gy).toFixed(2)}`);

    // the prism: the deviation of the middle ray against the analytic one for the same tilt
    const devAt = (tilt, n) => {
      const A = Math.PI / 3, t1 = ((50 - tilt) * Math.PI) / 180;
      const t2 = Math.asin(Math.sin(t1) / n), t4 = Math.asin(n * Math.sin(A - t2));
      return ((t1 + t4 - A) * 180) / Math.PI;
    };
    const lamMid = 0.4 + (0.3 * 14) / 27, nMid = 1.505 + 0.028 * (1 / (lamMid * lamMid) - 1 / (0.55 * 0.55));
    const dMin = ((2 * Math.asin(nMid * Math.sin(Math.PI / 6)) - Math.PI / 3) * 180) / Math.PI;
    const checkTilt = (s, want, label) => {
      if (!near(s.tilt, want, 0.15) || !near(s.rot, s.tilt, 1e-3) || s.tw < 0.95) { fail(`${label}: tilt ${s.tilt} (rot ${s.rot}, w ${s.tw}), want ${want}`); return; }
      const D = devAt(s.tilt, nMid);
      if (!near(s.dev, D, 0.05) || !near(s.dMin, dMin, 0.01) || !near(s.nMid, nMid, 1e-5)) fail(`${label}: deviation ${s.dev} vs ${D.toFixed(3)} (min ${s.dMin} vs ${dMin.toFixed(3)})`);
      if (!(s.dev >= s.dMin - 1e-6)) fail(`${label}: deviation ${s.dev} below the minimum ${s.dMin}`);
    };
    await go('em', 0.78);
    const p0 = await st();
    if (p0.tw !== 0) fail(`prism tilted before any gesture (w ${p0.tw})`);
    const y = Math.round(H * (mobile ? 0.22 : 0.3));
    const free = async (xs) => {
      for (const x of xs) if (await page.evaluate(([x, y, sel]) => { const el = document.elementFromPoint(x, y); return !!el && !el.closest(sel); }, [x, y, BLOCK])) return x;
      return null;
    };
    const xs = Array.from({ length: 20 }, (_, i) => Math.round(w * (0.04 + 0.046 * i)));
    const xL = await free(xs), xR = await free([...xs].reverse());
    if (xL === null || xR === null || xR - xL < w * 0.4) { fail(`no free span at y ${y} (${xL}–${xR})`); return; }
    const tiltOf = (x) => -8 * (2 * Math.min(1, Math.max(0, x / w)) - 1);
    if (mobile) await drag(page, true, xL, y, xR, y, 14);
    else { await page.mouse.move(xL, y); await page.waitForTimeout(150); await page.mouse.move(xR, y, { steps: 8 }); }
    await page.waitForTimeout(1200);
    const p1 = await st();
    checkTilt(p1, tiltOf(xR), `pointer at x ${xR}`);
    await shot('tilt');
    // dock keys: Home → −8°, End → +8°
    if (!mobile) await page.mouse.move(xR, y + 1); // still in the window, but the slider takes over
    await dockKeys(page, 'Prism angle', ['Home']);
    await page.waitForTimeout(1200);
    const p2 = await st();
    checkTilt(p2, -8, 'slider Home');
    if (!p2.tag.includes('tilt −8°') || !p2.tag.includes(`${mobile ? 'D' : 'deviation'} ${p2.dev.toFixed(1)}°`) || !p2.tag.includes(`${mobile ? 'min' : 'minimum'} ${dMin.toFixed(1)}°`)) fail(`tag says "${p2.tag}"`);
    await dockKeys(page, 'Prism angle', ['End']);
    await page.waitForTimeout(1200);
    const p3 = await st();
    checkTilt(p3, 8, 'slider End');
    await page.evaluate(() => document.activeElement?.blur());
    // leave the window: the glass turns back
    await go('em', 0.95);
    await page.waitForTimeout(900);
    const p4 = await st();
    if (p4.tw > 0.02) fail(`out of the window the prism still tilts (w ${p4.tw})`);
    // the slider stays hidden in the coil's part; at the prism's edge it jumps there, then tilts
    await go('em', 0.5);
    if (await dockShows(page, 'Prism angle')) fail('the prism slider shows during the coil');
    await go('em', 0.645);
    await dockKeys(page, 'Prism angle', ['End']);
    await page.waitForTimeout(400);
    await replayDone();
    await page.waitForTimeout(900);
    const p5 = await st();
    const t5 = await page.evaluate(() => window.__apple.state.t);
    if (!(t5 > 0.73 && t5 < 0.8)) fail(`slider away from the prism left t at ${t5}`);
    checkTilt(p5, 8, 'slider from t 0.645');
    await page.evaluate(() => document.activeElement?.blur());
    note(`prism: x ${xR} → tilt ${p1.tilt.toFixed(2)}°, D ${p1.dev.toFixed(2)}° (analytic ${devAt(p1.tilt, nMid).toFixed(2)}°); keys −8° D ${p2.dev.toFixed(2)}°, +8° D ${p3.dev.toFixed(2)}°, min ${dMin.toFixed(2)}°; handed back w ${p4.tw.toFixed(3)}; from t 0.645 → t ${t5.toFixed(3)}, tilt ${p5.tilt.toFixed(2)}°`);
  },
  async xray({ page, w, mobile, ids, go, fail, note, shot }) {
    const k = ids.indexOf('xray');
    const st = () => qa(page, k, 'state');
    const replayDone = () => page.waitForFunction(() => !window.__apple.replay.playing, null, { timeout: 12000 });
    // the scan, held at the bottom by the scroll: the beam is the scroll's
    await go('xray', 0.38);
    await shot('before');
    const s0 = await st();
    if (s0.w !== 0 || !near(s0.scanY, s0.ys - s0.ext, 1e-3)) fail(`before any gesture: ${JSON.stringify(s0)}`);
    // the apple's top and bottom on screen, and a free column beside it
    const top = await screenOf(page, k, 0, s0.ys + s0.ext), bot = await screenOf(page, k, 0, s0.ys - s0.ext);
    const yAt = (f) => Math.round(top.y + (bot.y - top.y) * f);
    const freeAt = async (x, y) => page.evaluate(([x, y, sel]) => { const el = document.elementFromPoint(x, y); return !!el && !el.closest(sel); }, [x, y, BLOCK]);
    const xs = [top.x, top.x + 60, top.x - 60, top.x + 140, top.x - 140, w * 0.12, w * 0.88].map(Math.round);
    let x = null;
    for (const c of xs) if (await freeAt(c, yAt(0.3)) && await freeAt(c, yAt(0.8))) { x = c; break; }
    if (x === null) { fail(`no free column beside the apple (top ${JSON.stringify(top)})`); return; }
    const beamFor = (f) => s0.ys + s0.ext - 2 * s0.ext * f;
    const checkBeam = (s, f, label) => {
      if (!near(s.f, f, 0.02) || s.W < 0.999 || !near(s.scanY, beamFor(f), 0.03) || !near(s.ringY, s.scanY, 1e-4)) fail(`${label}: ${JSON.stringify(s)} (want f ${f})`);
    };
    // the gesture: the cursor's height (a tap on touch) sets the beam, level with it
    if (mobile) await tap(page, true, x, yAt(0.3));
    else { await page.mouse.move(x, yAt(0.1)); await page.waitForTimeout(100); await page.mouse.move(x, yAt(0.3), { steps: 6 }); }
    await page.waitForTimeout(700);
    const s1 = await st();
    checkBeam(s1, 0.3, `${mobile ? 'tap' : 'cursor'} at 30 %`);
    if (!(s1.seed < 0.01) || !(s1.flesh > 0.9)) fail(`tags at 30 %: seed ${s1.seed}, flesh ${s1.flesh}`);
    await shot('after');
    // below the apple: clamped to its base
    if (mobile) await tap(page, true, x, Math.round(bot.y + 60));
    else await page.mouse.move(x, Math.round(bot.y + 60), { steps: 4 });
    await page.waitForTimeout(700);
    const s2 = await st();
    checkBeam(s2, 1, 'below the apple');
    if (!mobile && !(s2.seed > 0.9)) fail(`seed tag at 100 %: ${s2.seed}`); // on a phone the seeds tag has gone by 0.32
    // a scroll hands the beam back over 0.4 s
    const hand = await page.evaluate(async (k) => {
      const a = window.__apple;
      a.scrollToChapter(k, 0.36);
      const t0 = performance.now();
      let mid = -1;
      while (a.interact(k, 'state').w > 0 && performance.now() - t0 < 3000) {
        await new Promise((r) => requestAnimationFrame(r));
        if (mid < 0 && performance.now() - t0 > 200) mid = a.interact(k, 'state').w;
      }
      return { ms: performance.now() - t0, mid };
    }, k);
    await page.waitForTimeout(100);
    const s3 = await st();
    if (!(hand.ms > 300 && hand.ms < 650) || !(hand.mid > 0.2 && hand.mid < 0.8)) fail(`hand-back took ${hand.ms.toFixed(0)} ms (w ${hand.mid} at 200 ms)`);
    if (s3.w !== 0 || s3.src !== '' || !near(s3.scanY, s3.scrollY, 1e-6)) fail(`after the scroll: ${JSON.stringify(s3)}`);
    // the cursor leaving the scene (onto the dock) hands it back too
    if (!mobile) {
      await page.mouse.move(x, yAt(0.5), { steps: 4 });
      await page.waitForTimeout(600);
      const s4 = await st();
      checkBeam(s4, 0.5, 'cursor at 50 %');
      const dock = await page.locator('.dock').boundingBox();
      await page.mouse.move(dock.x + 10, dock.y + dock.height / 2, { steps: 4 });
      await page.waitForTimeout(700);
      const s5 = await st();
      if (s5.w !== 0) fail(`cursor on the dock: beam still held (w ${s5.w})`);
    }
    // the slider by keyboard
    await dockKeys(page, 'Scanner', ['End']);
    await page.waitForTimeout(700);
    const k1 = await st();
    checkBeam(k1, 1, 'slider End');
    if (k1.slider !== 100) fail(`slider End reads ${k1.slider}`);
    await page.keyboard.press('Home');
    await page.waitForTimeout(700);
    const k2 = await st();
    checkBeam(k2, 0, 'slider Home');
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(700);
    const k3 = await st();
    checkBeam(k3, 0.1, 'slider → →');
    await page.evaluate(() => document.activeElement?.blur());
    // out of the window, nothing is held
    await go('xray', 0.6);
    await page.waitForTimeout(500);
    const s6 = await st();
    if (s6.w !== 0 || s6.slider !== 0) fail(`at 0.6 the beam is still held: ${JSON.stringify(s6)}`);
    // past the scan, its slider is gone (it shows only while the scan is on screen)
    if (await dockShows(page, 'Scanner')) fail('the scanner slider shows after the scan');
    note(`scanner: ${mobile ? 'tap' : 'cursor'} 30 % → beam ${s1.scanY.toFixed(3)} (want ${beamFor(0.3).toFixed(3)}), below → ${s2.f.toFixed(2)}; hand-back ${hand.ms.toFixed(0)} ms; keys 100/0/10 %; hidden after the scan`);
  },
  async special({ page, w, mobile, ids, go, fail, note, shot }) {
    const k = ids.indexOf('special');
    const st = () => qa(page, k, 'state');
    const replayDone = () => page.waitForFunction(() => !window.__apple.replay.playing, null, { timeout: 12000 });
    const g = (b) => 1 / Math.sqrt(1 - b * b);
    const D = (b) => Math.sqrt((1 + b) / (1 - b));
    /** Everything the readout and tags say for β, checked against the physics. */
    const check = (s, b, label) => {
      const G = g(b), far = (b * G).toFixed(1), Dx = D(b) < 10 ? D(b).toFixed(2) : D(b).toFixed(1);
      const bad = [];
      if (!near(s.beta, b, 1e-9) || !near(s.gamma, G, 1e-9)) bad.push(`β ${s.beta}, γ ${s.gamma}`);
      if (!near(s.homeYrs, 2 * G, 1e-9)) bad.push(`home years ${s.homeYrs}`);
      if (!s.foot.includes(`γ = ${G.toFixed(2)}`) || !s.foot.includes(`${G.toFixed(1)}× slower`)) bad.push(`foot "${s.foot}"`);
      if (!s.far.includes(`turnaround ${far} light-years`) || !s.far.includes(`÷${Dx} going`) || !s.far.includes(`×${Dx} coming`)) bad.push(`far "${s.far}"`);
      if (!s.hy.startsWith(`${(2 * G).toFixed(1)} years at home`)) bad.push(`home tag "${s.hy}"`);
      if (!near(s.uTv, b / 0.99, 1e-9)) bad.push(`worldline ${s.uTv}`);
      const h = parseFloat(s.home), t = parseFloat(s.trav);
      if (h > 1 && !near(h / G, t, 0.051)) bad.push(`clocks ${s.home} / ${s.trav}`);
      if (bad.length) fail(`${label}: ${bad.join('; ')}`);
    };
    await go('special', 0.5);
    await shot('before');
    const s0 = await st();
    check(s0, 0.99, 'default');
    if (s0.who !== '0.99' || !s0.go.startsWith('0.99c: squashed to 1/7 of its length') || s0.slider !== 63) fail(`default text: ${s0.who} / "${s0.go}" / slider ${s0.slider}`);
    // the log scale: every position gives a speed in [0.5, 0.999], rising
    const scale = await page.evaluate((k) => { const f = window.__apple.interact(k, 'betaOf'); const v = []; for (let p = 0; p <= 100; p++) v.push(f(p)); return v; }, k).catch(() => null);
    if (scale) {
      if (!near(scale[0], 0.5, 1e-12) || !near(scale[63], 0.99, 1e-12) || !near(scale[100], 0.999, 1e-12)) fail(`scale ends ${scale[0]}, ${scale[63]}, ${scale[100]}`);
      for (let p = 1; p <= 100; p++) if (!(scale[p] >= scale[p - 1])) { fail(`scale falls at ${p}: ${scale[p - 1]} → ${scale[p]}`); break; }
    }
    // the slider by keyboard
    await dockKeys(page, 'Speed', ['End']);
    await page.waitForTimeout(400);
    const s1 = await st();
    check(s1, 0.999, 'End');
    if (s1.who !== '0.999' || !s1.go.startsWith('0.999c: squashed to 1/22 of')) fail(`at 0.999c: ${s1.who} / "${s1.go}"`);
    await shot('after');
    await page.keyboard.press('Home');
    await page.waitForTimeout(300);
    const s2 = await st();
    check(s2, 0.5, 'Home');
    if (!s2.go.startsWith('0.50c: squashed to 87 % of')) fail(`at 0.5c: "${s2.go}"`);
    // the motion follows: squashed by 1/γ at full speed, Doppler colour weaker at 0.5c than at 0.99c
    await page.evaluate(() => document.activeElement?.blur());
    await go('special', 0.32);
    const m1 = await st();
    if (!near(m1.stretch, 1 / g(0.5), 1e-3)) fail(`stretch at 0.5c: ${m1.stretch} (want ${(1 / g(0.5)).toFixed(4)})`);
    const dWant = -Math.min(1, 0.85 * Math.log(D(0.5)) / Math.log(D(0.99)));
    if (!near(m1.doppler, dWant, 1e-3)) fail(`Doppler at 0.5c: ${m1.doppler} (want ${dWant.toFixed(3)})`);
    if (!near(m1.uB, 0.5, 1e-3)) fail(`sky aberration at 0.5c: β ${m1.uB}`);
    // back to 0.99c: 63 steps right from Home
    await dockKeys(page, 'Speed', ['Home', ...Array(63).fill('ArrowRight')]);
    await page.waitForTimeout(300);
    check(await st(), 0.99, 'Home + 63 →');
    await page.evaluate(() => document.activeElement?.blur());
    // after the trip it is gone; at the window's edge, away from the trip, the slider lands on it
    await go('special', 0.88);
    if (await dockShows(page, 'Speed')) fail('the speed slider shows after the twins meet');
    await go('special', 0.735);
    await dockKeys(page, 'Speed', ['ArrowLeft']);
    await page.waitForTimeout(400);
    await replayDone();
    await page.waitForTimeout(500);
    const t3 = await page.evaluate(() => window.__apple.state.t);
    if (!(t3 > 0.46 && t3 < 0.54)) fail(`slider from t 0.88 left t at ${t3}`);
    await dockKeys(page, 'Speed', ['ArrowRight']);
    await page.evaluate(() => document.activeElement?.blur());
    // reduced motion: this slider stays (and works), the other chapters' controls are gone
    const rctx = await page.context().browser().newContext({ viewport: page.viewportSize(), isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1, reducedMotion: 'reduce' });
    const rp = await rctx.newPage();
    try {
      await rp.goto(page.url(), { waitUntil: 'networkidle' });
      await rp.waitForFunction(() => window.__apple && document.documentElement.classList.contains('is-ready'), null, { timeout: 30000 });
      const rgo = async (id, t) => { const kk = ids.indexOf(id); await rp.evaluate(([kk, t]) => window.__apple.scrollToChapter(kk, t), [kk, t]); await rp.waitForFunction(() => window.__apple.layersReady(), null, { timeout: 20000 }); await rp.waitForTimeout(800); };
      await rgo('special', 0.5);
      await dockKeys(rp, 'Speed', ['End']);
      await rp.waitForTimeout(400);
      const r1 = await qa(rp, k, 'state');
      check(r1, 0.999, 'reduced motion, End');
      await rp.screenshot({ path: `qa/shots/phase2b/${w}-special-reduced.png` });
      const others = await rp.evaluate(() => [...document.querySelectorAll('.dock input, .dock button')].map((e) => e.closest('.dock__set')?.dataset.k + ':' + (e.getAttribute('aria-label') || e.id || e.textContent.trim())).filter(Boolean));
      if (others.length !== 1) fail(`reduced motion: dock controls ${JSON.stringify(others)} (want only the speed slider)`);
    } finally { await rctx.close(); }
    note(`speed: 0.99c → γ ${s0.gamma.toFixed(2)}, home ${s0.home} / aboard ${s0.trav}; End → "${s1.far}"; Home → "${s2.go}"; stretch at 0.5c ${m1.stretch.toFixed(3)}; hidden at 0.88; from t 0.735 → t ${t3.toFixed(3)}; reduced motion keeps only the slider`);
  },

  async quantum({ page, mobile, ids, go, fail, note, shot }) {
    const k = ids.indexOf('quantum');
    const st = () => qa(page, k, 'state');
    const settle = () => page.waitForTimeout(1300);
    const replayDone = () => page.waitForFunction(() => !window.__apple.replay.playing, null, { timeout: 12000 });
    await go('quantum', 0.4);
    // the hit sets against their formulas
    const S = await qa(page, k, 'stats');
    if (!(S.double.r > 0.97) || !(S.leftShut.r > 0.97) || !(S.rightShut.r > 0.97)) fail(`hit histograms vs formula: ${JSON.stringify(S)}`);
    if (!(S.leftShut.r2 < 0.8)) fail(`one-slit hits look like two-slit fringes (r ${S.leftShut.r2})`);
    const s0 = await st();
    if (!near(S.leftShut.mean, s0.SX[1], 0.06) || !near(S.rightShut.mean, s0.SX[0], 0.06) || !near(S.double.mean, 0, 0.04)) fail(`hit centres ${S.double.mean}, ${S.leftShut.mean}, ${S.rightShut.mean} for slits ${s0.SX}`);
    if (s0.closed !== -1 || s0.wD !== 1 || s0.toggle !== true || !s0.fringe.includes('two-slit fringes')) fail(`defaults: ${JSON.stringify(s0)}`);
    await shot('before');
    // a real click or tap on the left slit
    const p = await screenOf(page, k, s0.SX[0], -9 + 0.07, 0);
    await tap(page, mobile, p.x, p.y);
    await settle();
    const s1 = await st();
    const r1 = await page.evaluate(() => window.__apple.replay.playing);
    if (s1.closed !== 0 || s1.sh[0] !== 1 || s1.wD !== 0 || s1.wOne[0] !== 1 || s1.toggle !== false || r1) fail(`click the left slit: ${JSON.stringify(s1)}, replay ${r1}`);
    if (!near(s1.openX, s1.SX[1], 1e-6) || s1.waveOne !== 1 || !near(s1.waveXs, s1.SX[1], 1e-6) || !near(s1.shutX[0], s1.SX[0], 1e-6) || !s1.fringe.includes('one slit closed')) fail(`left shut: ${JSON.stringify(s1)}`);
    if (!near(s1.t, 0.4, 0.01)) fail(`closing in place moved t to ${s1.t}`);
    await shot('after');
    // click again (on the shutter): both reopen
    await tap(page, mobile, p.x, p.y);
    await settle();
    const s2 = await st();
    if (s2.closed !== -1 || s2.wD !== 1 || s2.sh[0] !== 0 || s2.toggle !== true || !s2.fringe.includes('two-slit fringes')) fail(`reopen: ${JSON.stringify(s2)}`);
    // the right slit by tap, then the toggle by keyboard reopens
    const q = await screenOf(page, k, s0.SX[1], -9 + 0.07, 0);
    await tap(page, mobile, q.x, q.y);
    await settle();
    const s3 = await st();
    if (s3.closed !== 1 || s3.wOne[1] !== 1 || !near(s3.openX, s3.SX[0], 1e-6)) fail(`click the right slit: ${JSON.stringify(s3)}`);
    await dockKeys(page, 'Slits', ['Enter']);
    await settle();
    const s4 = await st();
    if (s4.closed !== -1 || s4.wD !== 1 || s4.toggle !== true) fail(`toggle reopen: ${JSON.stringify(s4)}`);
    await dockKeys(page, 'Slits', ['Enter']);
    await settle();
    const s5 = await st();
    if (s5.closed !== 0 || s5.toggle !== false) fail(`toggle close: ${JSON.stringify(s5)}`);
    await dockKeys(page, 'Slits', ['Enter']);
    await settle();
    await page.evaluate(() => document.activeElement?.blur());
    // the superposition and tunnelling that follow have no slits: the toggle is gone there
    for (const tq of [0.6, 0.8]) { await go('quantum', tq); if (await dockShows(page, 'Slits')) fail(`the slits toggle shows at t ${tq}`); }
    const s6 = await st();
    await page.evaluate(() => document.activeElement?.blur());
    const s7 = await st();
    if (s7.closed !== -1) fail(`restore: ${JSON.stringify(s7)}`);
    note(`slits: histograms r ${S.double.r.toFixed(3)} / ${S.leftShut.r.toFixed(3)} / ${S.rightShut.r.toFixed(3)} (one-slit vs two-slit formula r ${S.leftShut.r2.toFixed(2)}); centres ${S.leftShut.mean.toFixed(3)}, ${S.rightShut.mean.toFixed(3)}; click shuts in place, again reopens; keys; hidden at 0.6 and 0.8`);
  },
  async general({ page, w, mobile, ids, go, fail, note, shot }) {
    const k = ids.indexOf('general');
    const st = () => qa(page, k, 'state');
    const settle = () => page.waitForTimeout(800);
    const replayDone = () => page.waitForFunction(() => !window.__apple.replay.playing, null, { timeout: 12000 });
    const freeAt = (x, y) => page.evaluate(([x, y, sel]) => { const el = document.elementFromPoint(x, y); return !!el && !el.closest(sel); }, [x, y, BLOCK]);
    /** Point the mass at a group-local spot: a real cursor move (a tap on touch). Returns false if the spot is under the page's text. */
    const aim = async (lx, ly, lz) => {
      const p = await screenOf(page, k, lx, ly, lz);
      const x = Math.round(p.x), y = Math.round(p.y);
      if (x < 2 || y < 2 || x > w - 2 || !(await freeAt(x, y))) return false;
      if (mobile) await tap(page, true, x, y);
      else { await page.mouse.move(x - 30, y - 20); await page.waitForTimeout(80); await page.mouse.move(x, y, { steps: 6 }); }
      await settle();
      return true;
    };
    const near3 = (a, b, e) => a.every((v, i) => near(v, b[i], e));
    const src = mobile ? 'tap' : 'pointer';

    // ── lensing: the ring, then the mass off the line ──
    await go('general', 0.4);
    const s0 = await st(), R0 = await qa(page, k, 'ring');
    if (s0.W !== 0 || s0.ph !== 1 || !near(s0.L[0], 0, 1e-6) || !s0.ringText.includes('Einstein ring')) fail(`lens before: ${JSON.stringify(s0)}`);
    if (!(R0.cover > 0.95) || R0.segs.length !== 1) fail(`lined up, the image is not a ring: cover ${R0.cover}, ${R0.segs.length} arcs`);
    await shot('before');
    const R = s0.R;
    let ok = await aim(0.8 * R, s0.Y_W, 0);
    if (!ok) ok = await aim(-0.8 * R, s0.Y_W, 0);
    if (!ok) { fail('no free spot beside the apple'); return; }
    const s1 = await st(), R1 = await qa(page, k, 'ring');
    const sx = Math.sign(s1.x);
    if (!near(Math.abs(s1.x), 0.8, 0.04) || !near(s1.y, 0, 0.04) || s1.W !== 1 || s1.src !== src) fail(`${src} beside the apple: ${JSON.stringify(s1)}`);
    if (!near3(s1.apple, [s1.x * R, s1.Y_W + s1.oy + s1.y * R, 0], 1e-3)) fail(`apple not moved with the mass: ${s1.apple}`);
    if (!(Math.abs(s1.L[0]) > 0.5 * s1.thE) || Math.sign(s1.L[0]) !== sx) fail(`lens offset on the galaxy's plane: ${s1.L} (θE ${s1.thE})`);
    if (R1.segs.length !== 2 || !(R1.cover < 0.8)) fail(`off the line: ${R1.segs.length} arcs, cover ${R1.cover}`);
    else { const d = Math.abs(R1.segs[0].c - R1.segs[1].c); if (!near(Math.min(d, 360 - d), 180, 25)) fail(`arcs not opposite: ${JSON.stringify(R1.segs)}`); }
    if (!near(R1.rPlus, R1.wantPlus, 0.06 * R1.E) || !near(R1.rMinus, R1.wantMinus, 0.06 * R1.E)) fail(`image radii ${R1.rPlus}/${R1.rMinus}, lens equation gives ${R1.wantPlus}/${R1.wantMinus}`);
    if (!s1.ringTwo || !s1.ringText.includes('two arcs')) fail(`ring tag: ${s1.ringText}`);
    if (!mobile && (!s1.pad || !near(s1.pad.x, s1.x, 1e-6))) fail(`pad not following the cursor: ${JSON.stringify(s1.pad)}`);
    await shot('after');
    // far away: held at the edge of the disc
    let far = null;
    for (const [fx, fy] of [[-sx * 4, 0.3], [-sx * 2.5, 0.3], [-sx * 1.6, 0.2], [0, 2.5], [0, -2.5], [0, 1.6]]) if (await aim(fx * R, s0.Y_W + fy * R, 0)) { far = [fx, fy]; break; }
    // on a phone the page's text covers everything that far out: check the same clamp through setMove
    if (!far) { far = [-sx * 3, 0]; await qa(page, k, 'move', far[0], far[1]); await settle(); }
    const s2 = await st();
    if (!near(Math.hypot(s2.x, s2.y), 1, 1e-6) || !near(Math.atan2(s2.y, s2.x), Math.atan2(far[1], far[0]), 0.08)) fail(`far cursor (${far}) not clamped to the disc: ${JSON.stringify(s2)}`);
    // a scroll hands it back
    const hand = await page.evaluate(async (k) => {
      const a = window.__apple; a.scrollToChapter(k, 0.415);
      const t0 = performance.now();
      while (a.interact(k, 'state').W > 0 && performance.now() - t0 < 3000) await new Promise((r) => requestAnimationFrame(r));
      return performance.now() - t0;
    }, k);
    await page.waitForTimeout(150);
    const s3 = await st();
    if (!(hand < 900) || s3.W !== 0 || s3.src !== '' || !near(s3.L[0], 0, 1e-6)) fail(`hand-back ${hand.toFixed(0)} ms: ${JSON.stringify(s3)}`);

    // ── the pad by keyboard ──
    await dockKeys(page, 'Move the mass', Array(5).fill('ArrowRight'));
    await settle();
    const k1 = await st();
    if (!near(k1.x, 0.6, 1e-6) || !near(k1.y, 0, 1e-6) || k1.src !== 'pad' || k1.W !== 1) fail(`pad → ×5: ${JSON.stringify(k1)}`);
    await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp');
    await settle();
    const k2 = await st();
    if (!near(k2.y, 0.36, 1e-6) || !near3(k2.apple, [0.6 * R, k2.Y_W + k2.oy + 0.36 * R, 0], 1e-3)) fail(`pad ↑ ×3: ${JSON.stringify(k2)}`);
    await page.keyboard.press('Home');
    await settle();
    const k3 = await st();
    if (k3.x !== 0 || k3.y !== 0 || !near(k3.L[0], 0, 1e-9)) fail(`pad Home: ${JSON.stringify(k3)}`);
    await page.evaluate(() => document.activeElement?.blur());

    // ── curvature: the well and the marble's orbit move with the apple ──
    await go('general', 0.26);
    const c0 = await st();
    if (c0.ph !== 0 || c0.W !== 0) fail(`curvature before: ${JSON.stringify(c0)}`);
    if (await aim(0.6 * R, c0.sinkL, -0.3 * R) || await aim(-0.6 * R, c0.sinkL, -0.3 * R)) {
      const c1 = await st();
      const want = [c1.x * R, c1.y * -R];
      if (!near(Math.abs(c1.x), 0.6, 0.05) || !near(c1.y, 0.3, 0.05) || c1.W !== 1) fail(`curvature ${src}: ${JSON.stringify(c1)}`);
      if (!near(c1.uOff[0], want[0], 1e-4) || !near(c1.uOff[1], want[1], 1e-4)) fail(`well centre ${c1.uOff}, want ${want}`);
      if (!near(c1.apple[0], want[0], 1e-3) || !near(c1.apple[2], want[1], 1e-3)) fail(`apple not in the moved well: ${c1.apple}`);
      const rm = Math.hypot(c1.marble[0] - want[0], c1.marble[2] - want[1]);
      if (!(rm > 2.1 && rm < 2.5)) fail(`marble ${rm.toFixed(2)} from the moved well (orbit 2.3)`);
      note(`curvature: well at (${c1.uOff.map((v) => v.toFixed(2))}), marble r ${rm.toFixed(2)}`);
    } else fail('no free spot on the sheet');

    // ── black hole: the hole, its disc, the flyby and the screen-space lens ──
    await go('general', 0.6);
    const b0 = await st();
    if (b0.ph !== 2 || !near3(b0.bh, [0, b0.Y_H + b0.oy, 0], 1e-6)) fail(`black hole before: ${JSON.stringify(b0)}`);
    let bOk = false;
    for (const [dx, dy] of [[-0.6, 0.5], [0.6, 0.5], [-0.6, -0.5], [0.6, -0.5]]) if (await aim(dx * R, b0.Y_H + dy * R, 0)) { bOk = true; break; }
    if (bOk) {
      const b1 = await st();
      const off = [b1.x * R, b1.y * R];
      if (!near(Math.abs(b1.x), 0.6, 0.05) || !near(Math.abs(b1.y), 0.5, 0.05) || b1.W !== 1) fail(`black hole ${src}: ${JSON.stringify(b1)}`);
      if (!near3(b1.bh, [off[0], b1.Y_H + b1.oy + off[1], 0], 1e-4) || !near3(b1.disk, [off[0], b1.Y_H + off[1], 0], 1e-4)) fail(`hole ${b1.bh} / disc ${b1.disk}`);
      const lensW = await page.evaluate(() => window.__apple.state.fx.lensWorld && window.__apple.state.fx.lensWorld.toArray());
      if (!lensW || !near3(lensW, b1.bh, 1e-6)) fail(`screen-space lens at ${lensW}, hole at ${b1.bh}`);
    } else fail('no free spot beside the hole');

    // ── the pad between two phases: back to the lens (before the first phase it is not shown) ──
    await go('general', 0.05);
    if (await dockShows(page, 'Move the mass')) fail('the mass pad shows before the well');
    await go('general', 0.315);
    await dockKeys(page, 'Move the mass', ['ArrowLeft']);
    await page.waitForTimeout(500);
    await replayDone();
    await settle();
    const j1 = await st();
    if (!(j1.t > 0.38 && j1.t < 0.42) || j1.ph !== 1 || !near(j1.x, -0.12, 1e-6) || j1.W !== 1) fail(`pad from t 0.315: ${JSON.stringify(j1)}`);
    await page.keyboard.press('Home');
    await page.evaluate(() => document.activeElement?.blur());
    note(`lens: ring cover ${R0.cover.toFixed(2)} → ${R1.segs.length} arcs (cover ${R1.cover.toFixed(2)}), images r± ${R1.rPlus.toFixed(2)}/${R1.rMinus.toFixed(2)} vs ${R1.wantPlus.toFixed(2)}/${R1.wantMinus.toFixed(2)}; hand-back ${hand.toFixed(0)} ms; pad keys; hidden at 0.05; from t 0.315 → t ${j1.t.toFixed(3)}`);
  },
  async nuclear({ page, mobile, ids, go, fail, note, shot }) {
    const k = ids.indexOf('nuclear');
    const st = () => qa(page, k, 'state');
    const replayDone = () => page.waitForFunction(() => !window.__apple.replay.playing, null, { timeout: 15000 });
    const freeAt = (x, y) => page.evaluate(([x, y, sel]) => { const el = document.elementFromPoint(x, y); return !!el && !el.closest(sel); }, [x, y, BLOCK]);
    // the energy per fission, worked independently: ²³⁵U + n → ¹⁴¹Ba + ⁹²Kr + 3n, masses in u, 931.494 MeV/u
    const MEV = ((235.04393 + 1.008665) - (140.914411 + 91.926156 + 3 * 1.008665)) * 931.494;
    const want = (n) => { const e = n * MEV; return `fissions ${n} · ${e > 1000 ? `${(e / 1000).toFixed(2)} GeV` : `${Math.round(e)} MeV`}`; };
    /** Tap the first hit sphere (from the list) that is on screen and not under the page's text. */
    const tapNucleus = async (list) => {
      for (const i of list) {
        const h = await qa(page, k, 'hitAt', i);
        const p = await screenOf(page, k, h.x, h.y, h.z);
        if (p.x < 8 || p.y < 8 || p.x > page.viewportSize().width - 8 || p.y > page.viewportSize().height - 8) continue;
        if (!(await freeAt(p.x, p.y))) continue;
        await tap(page, mobile, p.x, p.y);
        return i;
      }
      return -1;
    };

    // scroll through the chain in small steps: the counter and the readout both reach 13
    await go('nuclear', 0.3);
    for (const t of [0.36, 0.42, 0.48, 0.54, 0.57]) await go('nuclear', t);
    const s0 = await st();
    if (!near(s0.mev, MEV, 0.01) || !near(MEV, 173.29, 0.01)) fail(`energy per fission ${s0.mev} vs ${MEV}`);
    if (s0.total !== 13 || s0.text !== want(13) || s0.ledger !== want(13)) fail(`after scrolling: ${JSON.stringify(s0)}`);
    // the nucleus: a real click (tap) replays the window; 13 more fissions
    await go('nuclear', 0.5);
    await shot('before');
    const hit = await tapNucleus([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    if (hit < 0) { fail('no nucleus free to tap'); return; }
    await page.waitForTimeout(600);
    const r = await page.evaluate(() => ({ playing: window.__apple.replay.playing, t: window.__apple.state.t }));
    if (!r.playing || r.t > 0.42) fail(`nucleus ${hit} tap did not replay (${JSON.stringify(r)})`);
    await page.waitForTimeout(1500);
    await shot('after');
    await replayDone();
    await page.waitForTimeout(500);
    const s1 = await st();
    if (s1.total !== 26 || s1.text !== want(26) || !near(s1.t, 0.535, 0.01)) fail(`after the tap: ${JSON.stringify(s1)}`);
    // in the Higgs field the button is gone; just after the chain it lands on the window and plays it
    await go('nuclear', 0.8);
    if (await dockShows(page, 'Fire a neutron')) fail('the neutron button shows in the Higgs field');
    await go('nuclear', 0.58);
    await dockKeys(page, 'Fire a neutron', ['Enter']);
    await page.waitForTimeout(700);
    await replayDone();
    await page.waitForTimeout(500);
    const s2 = await st();
    if (s2.total !== 39 || s2.text !== want(39) || !(s2.t > 0.5 && s2.t < 0.6) || s2.fires !== 2) fail(`button from t 0.58: ${JSON.stringify(s2)}`);
    await page.evaluate(() => document.activeElement?.blur());
    // the Rutherford nucleus does the same
    await go('nuclear', 0.2);
    const hit0 = await tapNucleus([0]);
    let s3 = null;
    if (hit0 === 0) {
      await page.waitForTimeout(700);
      await replayDone();
      await page.waitForTimeout(500);
      s3 = await st();
      if (s3.total !== 52 || !near(s3.t, 0.535, 0.01)) fail(`Rutherford nucleus tap: ${JSON.stringify(s3)}`);
    } else note('the Rutherford nucleus is under text at this width');
    note(`fission: ${MEV.toFixed(2)} MeV each; scroll → "${s0.text}"; nucleus ${hit} → "${s1.text}"; hidden in the Higgs field; button from t 0.58 → "${s2.text}"${s3 ? `; Rutherford nucleus → "${s3.text}"` : ''}`);
  },
  async cosmology({ page, w, mobile, ids, go, fail, note, shot }) {
    const k = ids.indexOf('cosmology');
    const H = mobile ? 844 : 900;
    const st = () => qa(page, k, 'state');
    const dTxt = (A) => `d = ${A.toFixed(2)} d₀ · v = H·d`;
    const free = async (xs, y) => {
      for (const x of xs) if (await page.evaluate(([x, y, sel]) => { const el = document.elementFromPoint(x, y); return !!el && !el.closest(sel); }, [x, y, BLOCK])) return x;
      return null;
    };
    const y = Math.round(H * (mobile ? 0.36 : 0.5));
    const xs = Array.from({ length: 24 }, (_, i) => Math.round(w * (0.04 + 0.038 * i)));
    const xL = await free(xs, y), xR = await free([...xs].reverse(), y);
    if (xL === null || xR === null || xR - xL < w * 0.4) { fail(`no free span to drag across (${xL}–${xR} at y ${y})`); return; }

    // 1. mid-expansion: a drag to the right stretches space further, and the two labels read live
    await go('cosmology', 0.4);
    await shot('before');
    const s0 = await st();
    if (s0.w > 0.01) fail(`at rest the reader already holds the clock (w ${s0.w})`);
    const x0 = Math.round(xL + (xR - xL) * 0.3), x1 = Math.round(xL + (xR - xL) * 0.75);
    await drag(page, mobile, x0, y, x1, y, 14);
    await page.waitForTimeout(900);
    const s1 = await st();
    if (s1.seg !== 0 || s1.w < 0.95 || !(s1.te > s0.t + 0.02) || !(s1.A > s0.A + 0.15)) fail(`drag right gave ${JSON.stringify(s1)} (from A ${s0.A.toFixed(2)})`);
    if (s1.d1 !== dTxt(s1.A) || s1.d2 !== dTxt(2 * s1.A) || (mobile ? s1.d1Op > 0 : s1.d1Op < 0.5)) fail(`live labels read "${s1.d1}" / "${s1.d2}" (opacity ${s1.d1Op}) for A ${s1.A.toFixed(3)}`);
    if (s1.out !== s1.d1) fail(`slider reads "${s1.out}", labels "${s1.d1}"`);
    await shot('after');
    // 2. it holds with no scroll
    await page.waitForTimeout(1500);
    const s2 = await st();
    if (s2.w < 0.95 || Math.abs(s2.te - s1.te) > 0.003) fail(`the hold slipped: ${JSON.stringify(s2)}`);
    // 3. keyboard on the slider: Home → the start of the expansion, End → its end
    await dockKeys(page, 'Expansion', ['Home']);
    await page.waitForTimeout(900);
    const s3 = await st();
    await dockKeys(page, 'Expansion', ['End']);
    await page.waitForTimeout(900);
    const s4 = await st();
    if (!near(s3.te, 0.3, 0.004) || s3.d1 !== dTxt(1) || !near(s4.te, 0.5, 0.004) || s4.d1 !== dTxt(2.2)) fail(`slider keys gave ${JSON.stringify(s3)} then ${JSON.stringify(s4)}`);
    await page.evaluate(() => document.activeElement?.blur());
    // 4. a scroll hands the clock back
    await go('cosmology', 0.42);
    await page.waitForTimeout(1400);
    const s5 = await st();
    if (s5.w > 0.02 || !near(s5.te, s5.t, 0.003)) fail(`after a scroll the reader still holds the clock: ${JSON.stringify(s5)}`);

    // 5. in the rewind: a drag to the left runs the film back towards the Big Bang
    await go('cosmology', 0.7);
    const r0 = await st();
    await drag(page, mobile, Math.round(xL + (xR - xL) * 0.7), y, Math.round(xL + (xR - xL) * 0.35), y, 14);
    await page.waitForTimeout(900);
    const r1 = await st();
    if (r1.seg !== 1 || r1.w < 0.95 || !(r1.te > r0.t + 0.02) || r1.age === r0.age || r1.ro < 0.9) fail(`drag left in the rewind gave ${JSON.stringify(r1)} (from ${JSON.stringify(r0)})`);
    await shot('rewind');
    await dockKeys(page, 'Expansion', ['Home']);
    await page.waitForTimeout(900);
    const r2 = await st();
    await dockKeys(page, 'Expansion', ['End']);
    await page.waitForTimeout(900);
    const r3 = await st();
    await page.evaluate(() => document.activeElement?.blur());
    // a = 10⁻¹⁰ in the radiation era: t = a² / (2 H₀ √Ω_r) ≈ 0.24 s, T = 2.725 K / a ≈ 2.7 × 10¹⁰ K
    if (!near(r2.te, 0.805, 0.004) || r2.a !== '1.0 × 10⁻¹⁰' || r2.age !== '0.24 seconds' || r2.T !== '2.7 × 10¹⁰ K') fail(`Home in the rewind gave ${JSON.stringify(r2)}`);
    if (!near(r3.te, 0.645, 0.004) || r3.a !== '1' || !/^13\.\d billion years$/.test(r3.age) || r3.T !== '2.725 K') fail(`End in the rewind gave ${JSON.stringify(r3)}`);
    note(`expansion: drag → A ${s1.A.toFixed(2)} "${s1.d1}"; keys → "${s3.d1}", "${s4.d1}"; scroll hands back (w ${s5.w.toFixed(3)}); rewind: drag → "${r1.age}", Home → a ${r2.a}, ${r2.age}, ${r2.T}; End → ${r3.age}, ${r3.T}`);
  },

};
