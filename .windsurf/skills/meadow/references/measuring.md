# Measuring inside Play

`scripts/listener.py` is a tiny loopback HTTP listener that appends every request to `/tmp/beacon/log.txt`. From the
document (temporarily):

    fetch('http://127.0.0.1:47831/f?' + encodeURIComponent(text), { mode: 'no-cors' })

It is the only read-out channel that needs neither a capture nor the user: use it for material success or failure,
for the engine's own errors (wrap `console.error` / `console.warn` temporarily), for the load checks, and for
timings. It only ever talks to this machine. Input can be tested the same way: dispatch synthetic pointer, wheel and
key events on the input layer from a TEMP function and send the camera state before and after.

- **Starting Play from the MCP**: `play()` opens Play, but the document boots only when that view renders: take one
  capture right after `play()` (it wakes the view), then read the listener. Without it the document can wait
  minutes. An HTML edit reloads a Play that is open and visible at once.
- **Frames**: an inline HTML-content document shares the page with the Play canvas, so a TEMP function can read
  it after a frame is drawn (two `requestAnimationFrame`s) with `canvas.toDataURL('image/jpeg', 0.9)` and POST it
  to the listener (`/img?name=...`, saved to `/tmp/beacon/<name>.jpg`). It needs no MCP screenshot and so uses none
  of the screenshot budget, and it cannot catch a reload. It shows the canvas only, not the HTML overlay.
- **Frame time**: `scripts/perf_probe.js` toggles groups of meshes and sends the median and 95th percentile of
  `requestAnimationFrame` deltas. It is capped at the display's refresh: "8.3 ms with and without the meadow" means
  "fits at 120 Hz", not "free".
- **GPU load** (macOS), when frame time is capped: sample
  `ioreg -r -d 1 -w 0 -c IOAccelerator | grep -o '"Device Utilization %"=[0-9]*'` a few times a second while the
  document announces its phases to the listener, then average per phase. The idle load drifts by several points
  between runs: compare two versions in the same session, repeat each phase (all / none, 3 times, 12 s each) and
  compare the paired differences.

One measurement of this design (Apple M3 Max, about 1500 x 1300 at 120 Hz, a scene with more around it): the frame
held 8.3 ms with or without the meadow; the horizon ring cost about 4 % GPU and the far ring about 3 %. Measure before
promising anything on a weaker machine. The first lever is always hiding a mesh of the outermost ring.

