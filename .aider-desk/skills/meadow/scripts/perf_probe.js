// Frame-time probe for Spline Play, to paste TEMPORARILY into the HTML-content document's script (inside an async
// function, after the materials are applied). It shows and hides groups of objects, measures requestAnimationFrame
// deltas for each configuration and sends the results to scripts/listener.py on this machine.
//
//   python3 scripts/listener.py &          (then read /tmp/beacon/log.txt)
//
// Remember: frame time is capped at the display's refresh. Equal numbers mean "fits", not "free": for the real cost
// sample the GPU's utilisation outside the page while the phases below are announced (see references/measuring.md).
// Mark every pasted line `// TEMP` and remove them in the same turn.
async function perfProbe(spline, groups /* { name: [objectId, ...] } */, phases /* [[label, [group names shown]], ...] */) {
  const say = (s) => { try { fetch('http://127.0.0.1:47831/f?' + encodeURIComponent(String(s).slice(0, 700)), { mode: 'no-cors' }).catch(() => {}); } catch (e) {} };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const show = (names) => Promise.all(Object.entries(groups).flatMap(([name, ids]) => ids.map((id) => spline.updateObject(id, { visible: names.includes(name) }))));
  const measure = (ms) => new Promise((done) => {
    const d = []; let last = performance.now(); const t0 = last;
    const f = (now) => { d.push(now - last); last = now; if (now - t0 < ms) requestAnimationFrame(f); else { d.sort((a, b) => a - b); done({ median: d[d.length >> 1], p95: d[Math.floor(d.length * 0.95)], max: d[d.length - 1], frames: d.length }); } };
    requestAnimationFrame(f);
  });
  say('probe start, dpr ' + window.devicePixelRatio + ' ' + window.innerWidth + 'x' + window.innerHeight);
  await wait(6000); // let the materials compile
  for (const [label, names] of phases) {
    await show(names); await wait(900);
    const m = await measure(2500);
    say(label + ': median ' + m.median.toFixed(2) + ' ms, p95 ' + m.p95.toFixed(2) + ', max ' + m.max.toFixed(1) + ', ' + m.frames + ' frames');
  }
  await show(Object.keys(groups)); // leave everything on
  say('probe done');
}
// Example:
//   perfProbe(spline, { near: nearIds, far: farIds, flowers: flowerIds },
//     [['all', ['near', 'far', 'flowers']], ['none', []], ['near only', ['near']], ['all again', ['near', 'far', 'flowers']]]);
//
// The engine's own complaints, the same way (shader compile errors never reach an MCP capture):
//   for (const k of ['error', 'warn']) { const o = console[k].bind(console); console[k] = (...a) => { say(k + ' ' + a.map(String).join(' ')); o(...a); }; }
// Put that inside a function that only runs in the browser: offline tools that evaluate the script's top level have
// no real `window`.
