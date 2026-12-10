// ===== 6. SOUND =======================================================================================================
// The engine, gear changes, tyre squeal, the road under the tyres, the brakes, the body scraping the road, exhaust pops
// and the wind, in stereo, with a small room around them. Every sound is SYNTHESISED in the page: no audio file, no
// download, no worklet. Like sections 4 and 5 this READS the car (`car.out`, its pose, its body, what section 5 says
// of its exhaust in `car.signals`) and never writes to it. Each voice has its entry in SETTINGS.sound and is left out
// when that entry is false.
// The engine is built the way racing games build theirs from recordings, with synthesis in place of the recordings:
// a LADDER of short loops, each the engine held at one speed, under load and off the load, played back by the
// browser's own nodes, each a little faster or slower to match the revs, two neighbours crossfaded at equal power and
// the two loads blended by the throttle. The loops are worked out by a model of the engine (below) while the page
// waits in the showroom, a slice every frame, the idle first.
// A browser plays nothing before the visitor has pressed a key or clicked: no audio object is made until then (the
// Drive click is the first chance). Every node is made ONCE at that moment; afterwards only values move, apart from
// the engine's players: one is made for each loop as it is worked out, given its loop before it starts. A lasting sound (engine, squeal, road, wind)
// follows the car through targets the audio clock eases toward, so a slow frame is heard as a late change, never as a
// click. A short one (a pop, a gear change) is fired by the event that causes it, never by a timer. In the showroom
// every voice is silent and the audio clock is stopped.
// Nobody hears this over a bridge and it is in no capture: what plays is published as `window.CAR_SOUND` (the audio
// context, the master level, each voice's nodes) so that a test can read the values the car is given.

// --- The engine's model ---------------------------------------------------------------------------------------------
// One loop of the engine at steady revs and a steady load, worked out from what makes the sound. Each cylinder fires
// once per cycle (two turns of the crank) and sends a pulse of gas down its side of the exhaust: a sharp blow when the
// valve opens that dies in a time set by the gas and not by the revs (so the pulses stand apart at idle and run into
// each other near the red line), then the piston pushing the rest out. Each cylinder has its own small lag and its own
// strength (runner lengths, wear: the steady lope, `burble`); no two firings are alike and the whole engine breathes
// a little stronger and weaker over a few cycles (`rough`). Turbulence rides on each pulse and grows with the flow.
// The two banks each have their pipe; they share part of their gas where the pipes meet (all of it with no burble).
// A pipe rings at pitches that do NOT follow the revs (`pipe`, hertz, and a long tail pipe below it), which is what
// gives a car its voice at any revs. Off the load the fuel is cut: soft, irregular pulses, less low-mid. The intake
// breathes in through its own resonance under load; the block thumps at each firing and its valves tick.
// A loop is a whole number of cycles and everything in it wraps round, so it repeats with no seam and no crossfade.
// No loud single event goes in a loop (an afterfire would come back every second, which the ear catches at once):
// those are the pops voice's.
// A generator: it does its work in small pieces and yields between them, so that a frame does only a slice of it.
// Returns { rpm, left, right }: the two banks, `rpm` the exact revs of the loop (a hair off the revs asked for).
function* engineTake(E, rpm, load, rate, seconds) {
  const count = E.cylinders, cycles = Math.max(4, Math.round(seconds * rpm / 120)), length = Math.round(cycles * 120 / rpm * rate), cycle = length / cycles;
  let seed = (Math.round(rpm) * 7919 + Math.round(load * 97) * 104729 + count) | 0;
  const dice = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const bell = () => (dice() + dice() + dice() - 1.5) * 1.15; // about a normal draw, one wide
  const wrap = (at) => ((at % length) + length) % length;
  const sides = [new Float32Array(length), new Float32Array(length)], gas = [new Float32Array(length), new Float32Array(length)], intake = new Float32Array(length), block = new Float32Array(length);
  // How strongly each cycle burns: a slow wander shared by all cylinders, smoothed over a few cycles, round the loop.
  let mood = Array.from({ length: cycles }, bell);
  for (let pass = 0; pass < 2; pass++) mood = mood.map((v, c) => (mood[(c + cycles - 1) % cycles] + 2 * v + mood[(c + 1) % cycles]) / 4);
  { const spread = Math.sqrt(mood.reduce((s, v) => s + v * v, 0) / cycles) || 1; mood = mood.map((v) => v / spread); }
  // Which bank each firing goes to: left, right, left, right... and the same order mirrored in the second half.
  const side = (k) => (count < 4 || count % 2 ? 0 : (k < count / 2 ? k % 2 : (k + 1) % 2));
  const lope = 0.43 * E.burble, tau = rate * 0.0008 * (1 + 0.8 * (1 - load)), att = rate * 0.0001 * (1 + 1.5 * (1 - load)), push = 0.22 * cycle, breathe = 0.3 * cycle;
  const lag = [], own = [];
  for (let k = 0; k < count; k++) { lag.push(lope * rate * 0.0015 * (((k * 5) % count) / count - 0.5)); own.push(1 + lope * 0.5 * (dice() - 0.5)); }
  for (let c = 0; c < cycles; c++) {
    for (let k = 0; k < count; k++) {
      const s = side(k), at = (c + k / count + 0.004 * E.rough * bell()) * cycle + lag[k];
      const fired = own[k] * Math.max(0.25, 1 + 0.3 * E.rough * bell() + 0.2 * E.rough * mood[c]), coast = Math.max(0.05, 0.22 * (1 + 0.7 * E.rough * bell()));
      const size = coast + (fired - coast) * load, until = Math.ceil(at) + Math.max(push, tau * 10);
      for (let n = Math.ceil(at); n < until; n++) {
        const t = n - at, g = (1 - Math.exp(-t / att)) * Math.exp(-t / tau);
        sides[s][wrap(n)] += size * (g + (t < push ? 0.15 * load * Math.sin(Math.PI * t / push) : 0));
        gas[s][wrap(n)] += size * g * (dice() * 2 - 1);
      }
      if (load > 0) for (let n = Math.ceil(at + 0.5 * cycle), t = 0; t < breathe; n++, t++) intake[wrap(n)] += load * fired * Math.sin(Math.PI * t / breathe) * (1 + 0.4 * (dice() * 2 - 1));
      const knock = rate * 0.0004, hit = (0.4 + 0.6 * load) * fired;
      for (let n = Math.ceil(at - 0.02 * cycle), t = 0; t < knock * 8; n++, t++) block[wrap(n)] += hit * (t / knock) * Math.exp(1 - t / knock);
      for (const shut of [0.3, 0.8]) for (let n = Math.ceil(at + shut * cycle), t = 0; t < 6; n++, t++) block[wrap(n)] += 0.02 * (dice() * 2 - 1);
    }
    if (c % Math.max(1, Math.round(rpm / 1500)) === 0) yield;
  }
  // A stage is first fed the end of the loop (its output thrown away) so that its memory holds what comes before the
  // start; then it runs once over the loop. What comes out is as periodic as what went in.
  const warm = Math.min(length, Math.round(rate * 0.12));
  const run = (wave, stage) => { for (let n = length - warm; n < length; n++) stage(wave[n]); for (let n = 0; n < length; n++) wave[n] = stage(wave[n]); };
  const ease = (hz) => 1 - Math.exp(-6.2832 * hz / rate);
  const lowpass = (hz) => { const a = ease(hz); let low = 0; return (x) => (low += a * (x - low)); };
  // A pipe: a delay of half its period fed back through a dull, inverted reflection (odd harmonics of `hz` ring).
  const pipe = (hz, back, dullHz) => { const ring = new Float32Array(Math.max(2, Math.round(rate / (2 * hz)))), dull = ease(dullHz); let at = 0, low = 0; return (x) => { low += dull * (ring[at] - low); const y = x - back * low; ring[at] = y; at = (at + 1) % ring.length; return y; }; };
  const smear = (secs, part) => { const ring = new Float32Array(Math.round(rate * secs)); let at = 0; return (x) => { const was = ring[at], y = was - part * x; ring[at] = x + part * y; at = (at + 1) % ring.length; return y; }; };
  // A two-pole filter, the usual cookbook ones: 'low', 'high', 'band' or 'peak' (gain in dB).
  const biquad = (type, hz, q, db) => {
    const w = 6.2832 * hz / rate, cs = Math.cos(w), al = Math.sin(w) / (2 * q), A = Math.pow(10, (db || 0) / 40);
    let b0, b1, b2, a0, a1, a2;
    if (type === 'low') { b1 = 1 - cs; b0 = b2 = b1 / 2; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
    else if (type === 'high') { b1 = -(1 + cs); b0 = b2 = (1 + cs) / 2; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
    else if (type === 'band') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
    else { b0 = 1 + al * A; b1 = -2 * cs; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cs; a2 = 1 - al / A; }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    return (x) => { const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
  };
  // Turbulence: the gas noise, dull, stronger with the flow (the revs) and the load.
  const flow = 1.2 * (0.4 + 0.6 * load) * Math.min(1.2, Math.pow(rpm / 6000, 0.8));
  for (let s = 0; s < 2; s++) { run(gas[s], lowpass(2000)); yield; run(gas[s], lowpass(2000)); for (let n = 0; n < length; n++) sides[s][n] += flow * gas[s][n]; yield; }
  const share = 1 - E.burble;
  for (let n = 0; n < length; n++) { const l = sides[0][n], r = sides[1][n]; sides[0][n] = (l + share * r) / (1 + share); sides[1][n] = (r + share * l) / (1 + share); }
  for (let s = 0; s < 2; s++) {
    const wave = sides[s], hz = E.pipe * (s ? 1.07 : 1);
    const stages = [() => pipe(hz, 0.25, 3000), () => smear(0.0031 + 0.0004 * s, 0.4), () => pipe(s ? 71 : 64, 0.15, 1200), () => lowpass(3000 + 3000 * load), () => biquad('high', 100, 0.7),
      () => biquad('peak', 180, 0.9, 2), () => biquad('peak', hz, 0.7, 3), () => biquad('peak', 900, 1, 4 * (0.4 + 0.6 * load)), () => biquad('peak', 200, 0.8, -4 * (1 - load))];
    for (const stage of stages) { run(wave, stage()); yield; }
  }
  { const low = biquad('band', 420, 2.5), high = biquad('band', 1050, 3); run(intake, (x) => low(x) + 0.4 * high(x)); } yield;
  run(intake, lowpass(3000)); yield;
  { const thump = biquad('low', 160, 0.7), cut = biquad('high', 80, 0.7), tick = biquad('band', 2800, 4); run(block, (x) => cut(thump(x)) * 2 + tick(x)); } yield;
  let power = 0;
  for (const wave of sides) for (let n = 0; n < length; n++) { wave[n] += E.intake * intake[n] * 0.5 + E.block * block[n] * 0.25; power += wave[n] * wave[n]; }
  // Every loop at the same level (the mix sets it), and the two banks drawn in toward the middle: heard from behind
  // the car, both pipes are in front of the listener, not one in each ear.
  const even = 0.1 / Math.sqrt(power / (2 * length) + 1e-12), wide = 0.4;
  for (let n = 0; n < length; n++) { const mid = (sides[0][n] + sides[1][n]) / 2, half = (sides[0][n] - sides[1][n]) / 2 * wide; sides[0][n] = (mid + half) * even; sides[1][n] = (mid - half) * even; }
  return { rpm: 120 * rate / cycle, left: sides[0], right: sides[1] };
}

// The rungs of the ladder: from just under idle to just over the red line, about 20 % apart at low revs and never more
// than 500 rpm apart higher up (a loop played much faster or slower than it was made moves its pipe's pitch with it,
// which the ear hears). Each rung has two loops: under load, and off it (at idle the engine still burns a little:
// the fuel is cut only above it). The idle loops are longer: they are the ones heard longest without a change.
function engineLadder(idle, red) {
  const rungs = [];
  for (let rpm = idle * 0.9; rpm < red * 1.06; rpm = Math.min(rpm * 1.2, rpm + 500)) {
    const offLoad = 0.3 * Math.min(1, Math.max(0, (2.2 * idle - rpm) / (1.2 * idle)));
    rungs.push({ rpm, seconds: rpm < idle * 1.3 ? 2.5 : 1.6, takes: [{ load: 1 }, { load: offLoad }] });
  }
  // The order they are worked out in: idle first, then every third rung, then the rest, so that the whole range is
  // covered early (a rung not ready yet is stood in for by its nearest ready neighbour).
  const order = [0, 1];
  for (const step of [3, 1]) for (let i = 2; i < rungs.length; i += step) if (!order.includes(i)) order.push(i);
  return { rungs, order };
}

function startSound(car) {
  const SND = SETTINGS.sound, out = car.out, VOICES = ['engine', 'shift', 'squeal', 'road', 'brake', 'scrape', 'pops', 'wind'];
  const clamp = (v) => Math.min(1, Math.max(0, v));
  // A bad setting is said at load, on the page: a wrong level is otherwise only found by ear, much later.
  const bad = [], sane = (path, v, most) => { if (!(typeof v === 'number' && v >= 0 && v <= most)) bad.push(path + ' = ' + v); };
  sane('volume', SND.volume, 1); sane('room', SND.room, 1);
  for (const name of VOICES) if (SND[name]) sane(name + '.volume', SND[name].volume, 2);
  if (typeof SND.muteKey !== 'string' || SND.muteKey.length !== 1) bad.push('muteKey = ' + SND.muteKey);
  if (SND.engine) {
    if (!(Number.isInteger(SND.engine.cylinders) && SND.engine.cylinders >= 1 && SND.engine.cylinders <= 16)) bad.push('engine.cylinders = ' + SND.engine.cylinders);
    for (const k of ['rough', 'burble', 'idle', 'intake', 'block']) sane('engine.' + k, SND.engine[k], 1);
    if (!(SND.engine.pipe >= 40 && SND.engine.pipe <= 2000)) bad.push('engine.pipe = ' + SND.engine.pipe);
  }
  if (bad.length) return showProblem('SETTINGS.sound has a bad value (' + bad.join(', ') + '): the car drives without sound.');
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) { console.warn('Car controller: no sound (this browser has no Web Audio)'); return; }
  // What is worked out while driving: never mixed with the settings.
  const heard = { muted: false, load: 0, blip: 0, gear: out.gear, bursts: 0, quiet: 0, retry: 0 };
  let audio = null, failed = false;

  // The engine's loops, worked out from the load on: a slice of the work each frame (about 2.5 ms, and never more than
  // a set number of pieces, whatever the clock says). Each finished loop is handed to its player if the audio exists.
  const RATE = 32000, ladder = SND.engine ? engineLadder(car.settings.idleRpm, car.settings.redlineRpm) : { rungs: [], order: [] };
  const queue = []; for (const i of ladder.order) for (const take of ladder.rungs[i].takes) queue.push([ladder.rungs[i], take]);
  let job = null;
  function workOnLoops() {
    const began = performance.now();
    for (let piece = 0; piece < 24 && queue.length && performance.now() - began < 2.5; piece++) {
      const [rung, take] = queue[0];
      job = job || engineTake(SND.engine, rung.rpm, take.load, RATE, rung.seconds);
      const step = job.next();
      if (!step.done) continue;
      take.wave = step.value; take.rpm = step.value.rpm; queue.shift(); job = null;
      if (audio && audio.voices.engine) audio.voices.engine.hand(take);
    }
  }
  if (queue.length) car.eachFrame(() => { if (queue.length && !failed) try { workOnLoops(); } catch (e) { failed = true; console.warn('Car controller: no engine sound (' + (e && e.message) + ')'); } });

  function build() {
    const ctx = new Context(), voices = {}, frames = [];
    // A lasting value: eased toward its target by the audio clock. Sent only when the target changes.
    const aim = (param, value, within) => { if (param.aimed === value) return; param.aimed = value; param.setTargetAtTime(value, ctx.currentTime, within || 0.03); };
    // Rises in `up` seconds, falls in `down`: a tyre catches fast and lets go more slowly.
    const swell = (param, value, up, down) => aim(param, value, value > (param.aimed || 0) ? up : down);
    // A short one: up at once (or in `attack` seconds), then dying away over `lasts` seconds.
    const strike = (param, peak, lasts, attack) => {
      const t = ctx.currentTime; param.cancelScheduledValues(t);
      if (!(peak > 0)) { param.setValueAtTime(0, t); return; }
      if (attack) { param.setValueAtTime(0.0001, t); param.linearRampToValueAtTime(peak, t + attack); } else param.setValueAtTime(peak, t);
      param.exponentialRampToValueAtTime(0.0001, t + (attack || 0) + lasts); param.setValueAtTime(0, t + (attack || 0) + lasts + 0.002);
    };
    const gain = (to, value) => { const g = ctx.createGain(); g.gain.value = value || 0; g.connect(to); return g; };
    const filter = (type, hz, q, to, db) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; if (db) f.gain.value = db; f.connect(to); return f; };
    const tone = (shape, hz, to) => { const o = ctx.createOscillator(); o.type = shape; o.frequency.value = hz; o.connect(to); o.start(); return o; };
    const pan = (where, to) => { const p = ctx.createStereoPanner(); p.pan.value = where; p.connect(to); return p; };
    const bend = (k) => { const curve = new Float32Array(1025); for (let i = 0; i < 1025; i++) curve[i] = Math.tanh(k * (i / 512 - 1)) / Math.tanh(k); return curve; };
    const shaped = (k, to) => { const s = ctx.createWaveShaper(); s.curve = bend(k); s.oversample = '2x'; s.connect(to); return s; };
    const looped = (buffer, to, rate, from) => { const n = ctx.createBufferSource(); n.buffer = buffer; n.loop = true; if (rate) n.playbackRate.value = rate; n.connect(to); n.start(0, from || 0); return n; };
    // Two seconds of white noise, looped; each voice reads it from another place so that no two hiss alike.
    const hiss = ctx.createBuffer(1, Math.round(ctx.sampleRate * 2), ctx.sampleRate), grains = hiss.getChannelData(0);
    for (let i = 0; i < grains.length; i++) grains[i] = Math.random() * 2 - 1;
    const noise = (to) => looped(hiss, to, 0, Math.random() * 1.9);
    // Six seconds of a slow, smooth random wander between -1 and 1 (a new value every third of a second, eased): read
    // faster, the same wander is a quicker one. It moves what must not move like a machine: gusts, a tyre's pitch.
    const WOBBLE = 8000, drift = ctx.createBuffer(1, WOBBLE * 6, WOBBLE), wander = drift.getChannelData(0), knots = Array.from({ length: 18 }, () => Math.random() * 2 - 1);
    for (let i = 0; i < wander.length; i++) { const at = i / (WOBBLE / 3), k = Math.floor(at), f = at - k, e = 0.5 - 0.5 * Math.cos(Math.PI * f); wander[i] = knots[k % 18] * (1 - e) + knots[(k + 1) % 18] * e; }
    const wobble = (speed, to) => looped(drift, to, speed, Math.random() * 5.9);

    // The mix: every voice into one stereo bus, a compressor that holds the loud moments together, a ceiling that
    // nothing passes whatever the voices add up to (untouched below 0.6, bent above, never over 0.89), then the master
    // level (the volume setting, the mute key). A browser's compressor adds its own make-up gain (about 6 dB with
    // these values): the bus level takes it back, so that a voice's `volume` means the same with or without it.
    const roof = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1, a = Math.abs(x); roof[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.35 * Math.tanh((a - 0.6) / 0.35)); }
    const master = gain(ctx.destination, 0), ceiling = ctx.createWaveShaper(), squeeze = ctx.createDynamicsCompressor(), bus = gain(squeeze, 0.35);
    ceiling.curve = roof; ceiling.oversample = '2x'; ceiling.connect(master);
    squeeze.threshold.value = -14; squeeze.knee.value = 8; squeeze.ratio.value = 4; squeeze.attack.value = 0.004; squeeze.release.value = 0.2; squeeze.connect(ceiling);
    // The room: one small reverberation every voice shares (`room`: how much of it is heard), worked out here as
    // noise dying away in about half a second, duller as it dies, a little different left and right.
    const room = ctx.createConvolver(), echo = ctx.createBuffer(2, Math.round(ctx.sampleRate * 0.6), ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = echo.getChannelData(c); let low = 0; for (let i = 0; i < d.length; i++) { const t = i / ctx.sampleRate, dull = 0.9 * Math.exp(-t / 0.12) + 0.04; low += dull * (Math.random() * 2 - 1 - low); d[i] = low * Math.exp(-t / 0.11) * (t < 0.004 ? t / 0.004 : 1); } }
    room.buffer = echo; room.connect(gain(bus, SND.room * 2));
    const toRoom = (from, share) => from.connect(gain(room, share));

    // --- The engine -------------------------------------------------------------------------------------------------
    // One level per loop of the ladder, all made now; the looped player behind it is made when its loop is worked out,
    // given the loop BEFORE it starts: a player started with no buffer stays silent in Chromium even once a buffer is
    // handed to it (measured: rms 0 against 0.35), which silenced the whole engine. Each frame the two ready rungs
    // either side of the revs are heard, crossfaded at equal power, each played at (revs now / revs of its loop): the
    // pitch IS the revs. The load blends the loop under load with the one off it, also at equal power. Then the load
    // shapes the whole: on the throttle a lift around 110 Hz and a little drive into a soft clip; off it, the bite
    // near 2 kHz and the air above 8 kHz go down (what a lifted throttle sounds like).
    function engine(E) {
      const level = gain(bus), clip = shaped(1.6, gain(level, 2.1)), drive = gain(clip, 0.7), air = filter('highshelf', 8000, 0.7, drive), bite = filter('peaking', 2000, 1, air), low = filter('peaking', 110, 0.8, bite), mix = gain(low, 1);
      toRoom(level, 0.35);
      const takes = [];
      for (const rung of ladder.rungs) for (const take of rung.takes) takes.push({ rung, take, level: gain(mix, 0), player: null, ready: false });
      const hand = (take) => {
        const t = takes.find((k) => k.take === take); if (!t || t.ready) return;
        const b = ctx.createBuffer(2, take.wave.left.length, RATE); b.copyToChannel(take.wave.left, 0); b.copyToChannel(take.wave.right, 1);
        const player = ctx.createBufferSource(); player.buffer = b; player.loop = true; player.connect(t.level); player.start(0); // the buffer first, then start
        t.player = player; t.ready = true;
      };
      for (const rung of ladder.rungs) for (const take of rung.takes) if (take.wave) hand(take);
      frames.push((dt, driving) => {
        const revs = out.rpm * (1 + heard.blip), share = clamp((out.rpm - car.settings.idleRpm) / (car.settings.redlineRpm - car.settings.idleRpm)), load = heard.load;
        // the ready rungs either side of the revs (a rung is ready with both its loops)
        let below = null, above = null;
        for (const rung of ladder.rungs) if (rung.takes.every((t) => t.wave)) { if (rung.rpm <= revs) below = rung; else if (!above) above = rung; }
        const x = below && above ? Math.log(revs / below.rpm) / Math.log(above.rpm / below.rpm) : below ? 0 : 1;
        const onLoad = Math.sin(load * Math.PI / 2), offLoad = Math.cos(load * Math.PI / 2);
        for (const t of takes) {
          const weight = !t.ready ? 0 : (t.rung === below ? Math.cos(x * Math.PI / 2) : t.rung === above ? Math.sin(x * Math.PI / 2) : 0) * (t.take.load === 1 ? onLoad : offLoad);
          if (weight > 0) { const rate = revs / t.take.rpm; if (!(t.level.gain.aimed > 0)) { t.player.playbackRate.setValueAtTime(rate, ctx.currentTime); t.player.playbackRate.aimed = rate; } else aim(t.player.playbackRate, rate, 0.02); }
          aim(t.level.gain, weight, 0.03);
        }
        aim(low.gain, 3 * load); aim(bite.gain, -4 * (1 - load)); aim(air.gain, -5 * (1 - load)); aim(drive.gain, 0.6 + 0.5 * load);
        aim(level.gain, driving ? E.volume * 2.4 * (E.idle + (1 - E.idle) * load) * (0.75 + 0.25 * share) : 0);
      });
      return { level, takes, hand };
    }

    // --- Gear changes -----------------------------------------------------------------------------------------------
    // Going up a gear the drive is cut for an instant (the engine's load drops: heard in the engine itself) and the
    // gearbox lands with a low thump. Going down, the revs are blipped: the engine's pitch jumps by `blip` and
    // falls back (the engine reads `heard.blip`).
    function shift(G) {
      const thump = gain(bus), knock = tone('sine', 110, thump);
      return { level: thump, change(up) {
        if (!up) { heard.blip = G.blip; return; }
        const t = ctx.currentTime; knock.frequency.cancelScheduledValues(t); knock.frequency.setValueAtTime(150, t); knock.frequency.exponentialRampToValueAtTime(52, t + 0.09);
        strike(thump.gain, 1.3 * G.volume, 0.13, 0.004);
      } };
    }

    // --- Tyre squeal ------------------------------------------------------------------------------------------------
    // A tyre squeals when it slides sideways, when the handbrake holds it while the car still moves, or when it spins
    // faster than the road: the same three values, the same threshold (`from`) as the smoke of section 5, so that
    // the sound and the smoke start together. A squeal is rubber catching and letting go hundreds of times a second:
    // noise rung through four narrow resonators whose pitches are NOT harmonics of one another (`pitch`, hertz: it
    // climbs with the speed and sags as the slide grows into a howl), plus a saw tone among them (`tone`: 1 all
    // whistle, 0 all hiss). Its pitch wanders at random, not in a sine; its level flutters as the rubber sticks and
    // slips; a hiss of scrubbed tread grows with the slide; a lower, chattering grit comes in when a wheel spins or is
    // locked. It catches in a few hundredths of a second and lets go over a tenth or two.
    function squeal(Q) {
      const level = gain(bus), flutter = gain(level, 0.75), shake = gain(flutter.gain, 0), sing = gain(flutter, Q.tone), scrub = gain(flutter, 0), grit = gain(level, 0), chatter = gain(grit.gain, 0);
      toRoom(level, 0.25);
      const RATIOS = [1, 1.37, 1.93, 2.61], rings = RATIOS.map((r, i) => filter('bandpass', Q.pitch * r, 28 - 4 * i, gain(sing, [1.3, 0.9, 0.6, 0.35][i] * 14)));
      for (const ring of rings) noise(ring);
      const saw = tone('sawtooth', Q.pitch, filter('bandpass', Q.pitch, 6, gain(sing, 0.25)));
      const wavy = gain(saw.detune, 55); wobble(9, wavy); for (const ring of rings) wavy.connect(ring.detune);
      wobble(23, shake); noise(filter('bandpass', 3200, 0.9, gain(scrub, 0.9)));
      noise(filter('bandpass', 480, 1.4, gain(grit, 3))); wobble(41, chatter);
      frames.push((dt, driving) => {
        const moving = Math.min(1, out.speed / 3), slide = Math.max(out.slideFront * moving, out.slideRear * moving, out.locked * moving, out.wheelSpin);
        const heat = driving ? clamp((slide - Q.from) / (1 - Q.from)) : 0, pitch = Q.pitch * (0.85 + 0.3 * Math.min(1, out.speed / 40)) * (1 - 0.12 * heat);
        aim(saw.frequency, pitch, 0.08); rings.forEach((ring, i) => aim(ring.frequency, pitch * RATIOS[i], 0.08));
        aim(shake.gain, 0.25 * (0.4 + 0.6 * heat)); aim(scrub.gain, (1 - Q.tone + 0.3) * heat * heat);
        aim(grit.gain, heat > 0 ? Math.max(out.wheelSpin, out.locked * moving) * 0.8 : 0, 0.05); aim(chatter.gain, 0.6);
        swell(level.gain, heat > 0 ? Q.volume * 0.78 * (0.3 + 0.7 * heat) : 0, 0.013, 0.05);
      });
      return { level };
    }

    // --- The road ---------------------------------------------------------------------------------------------------
    // Four tyres rolling on tarmac: a low roar that follows the speed (noise under a low-pass that opens as the car
    // goes faster), the hum of the tread blocks (a narrow band at the rate they meet the road), the grain of the
    // surface (a mid band, shaken at random, stronger with the speed), the left tyres a little to the left and the
    // right ones to the right. Silent at rest; as loud as the speed, never louder.
    function road(R) {
      const level = gain(bus), roar = [], tread = [], grain = [];
      for (const side of [-0.6, 0.6]) {
        const p = pan(side, level), rough = gain(p, 0), shake = gain(rough.gain, 0.5);
        roar.push(filter('lowpass', 120, 0.9, gain(p, 5))); tread.push(filter('bandpass', 300, 7, gain(p, 2.8))); grain.push(rough);
        noise(filter('bandpass', 1100, 0.7, rough)); wobble(37 + 6 * side, shake);
      }
      for (const f of [...roar, ...tread]) noise(f);
      frames.push((dt, driving) => {
        const v = out.speed, share = clamp(v / Math.max(car.topSpeed, 1));
        for (const f of roar) aim(f.frequency, 90 + 520 * share, 0.1);
        for (const f of tread) aim(f.frequency, 120 + 30 * v, 0.1);
        for (const g of grain) aim(g.gain, 1.6 * share);
        aim(level.gain, driving && v > 0.5 ? R.volume * Math.pow(share, 1.1) * clamp(v - 0.5) : 0, 0.08);
      });
      return { level };
    }

    // --- Brakes -----------------------------------------------------------------------------------------------------
    // Pads on discs: a soft rush, as strong as the pedal, that dies with the speed.
    function brake(B) {
      const level = gain(bus); noise(gain(filter('bandpass', 1100, 0.7, level), 3.2));
      frames.push((dt, driving) => aim(level.gain, driving ? B.volume * out.brake * Math.min(1, out.speed / 30) : 0, 0.05));
      return { level };
    }

    // --- The body scraping the road ---------------------------------------------------------------------------------
    // Where section 5 throws sparks: the body pushed past a bump stop over a wheel (`car.body.pressed` above `from`,
    // full `over` later) and the car fast enough (none at `fromKmh`, all of it at twice that). Metal on tarmac is a
    // harsh, bright grind with a rattle in it: two bands of noise, the level shaken forty times a second.
    function scrape(S) {
      const level = gain(bus), grind = gain(level, 3.3), rattle = gain(grind.gain, 1.5);
      noise(filter('bandpass', 3400, 2.4, grind)); noise(gain(filter('bandpass', 620, 1.1, grind), 0.7)); tone('sawtooth', 41, rattle);
      toRoom(level, 0.3);
      frames.push((dt, driving) => {
        const start = S.fromKmh / 3.6, rush = clamp((out.speed - start) / start);
        let hard = 0; for (const press of car.body.pressed) hard = Math.max(hard, rush * clamp((press - S.from) / S.over));
        aim(level.gain, driving && hard > 0 ? S.volume * (0.3 + 0.7 * hard) : 0, 0.025);
      });
      return { level };
    }

    // --- Exhaust pops -----------------------------------------------------------------------------------------------
    // One burst for each burst of the exhaust flames: section 5 counts them in `car.signals.exhaust` (a gear change,
    // the afterfire when the throttle is lifted at high revs), and this voice only listens. With no exhaust in section
    // 5, nothing pops. A burst is two to four cracks a few hundredths of a second apart (a stronger burst, more of them),
    // each a snap of noise in a band picked afresh, over a short low thud; the cracks ring in the pipe on their way out
    // (a short delay fed back through a dull reflection: the pipe's own pitch) before they reach the room.
    function pops(P) {
      const level = gain(bus, 0), band = filter('bandpass', 1200, 1.1, level), out1 = gain(bus, 1), thud = gain(bus), drum = tone('sine', 90, thud); noise(band);
      const pipe = ctx.createDelay(0.05), dull = filter('lowpass', 2400, 0.7, gain(pipe, 1)), back = gain(pipe, 0.55);
      pipe.delayTime.value = 0.0042; dull.connect(back); dull.connect(gain(out1, 0.8)); level.connect(pipe);
      toRoom(out1, 0.5); // the cracks reach the bus directly, and through the pipe
      heard.bursts = car.signals.exhaust ? car.signals.exhaust.bursts : 0;
      frames.push((dt, driving) => {
        const said = car.signals.exhaust;
        if (!said || said.bursts === heard.bursts) return;
        heard.bursts = said.bursts;
        if (!driving) return;
        const t = ctx.currentTime, hard = clamp(said.strength), cracks = 2 + Math.floor(hard * 2.99 * Math.random()) + (hard > 0.8 ? 1 : 0);
        const g = level.gain; g.cancelScheduledValues(t); g.setValueAtTime(0, t); let at = t;
        for (let i = 0; i < Math.min(4, cracks); i++) {
          const peak = 2.2 * P.volume * (0.4 + 0.6 * hard) * (i ? 0.45 + 0.5 * Math.random() : 1), lasts = 0.018 + 0.03 * hard * Math.random();
          band.frequency.setValueAtTime(700 + Math.random() * 2200, at);
          g.setValueAtTime(0.0001, at); g.linearRampToValueAtTime(peak, at + 0.0015); g.exponentialRampToValueAtTime(0.0001, at + 0.0015 + lasts); g.setValueAtTime(0, at + 0.002 + lasts);
          at += 0.03 + 0.06 * Math.random();
        }
        drum.frequency.cancelScheduledValues(t); drum.frequency.setValueAtTime(140, t); drum.frequency.exponentialRampToValueAtTime(55, t + 0.07);
        strike(thud.gain, 1.4 * P.volume * hard, 0.1, 0.002);
      });
      return { level, thud };
    }

    // --- Wind -------------------------------------------------------------------------------------------------------
    // Air over the body, left and right apart: noise in a wide band on each side, silent below `fromKmh`, growing with
    // the square of the speed and brighter as it does; each side gusts on its own (a slow random wander of its level
    // and its band), so the air moves round the listener instead of hissing in place.
    function wind(W) {
      const level = gain(bus), bands = [];
      for (const side of [-0.8, 0.8]) {
        const gust = gain(pan(side, level), 1), swing = gain(gust.gain, 0.3), band = filter('bandpass', 400, 0.6, gust), turn = gain(band.detune, 260);
        noise(gain(band, 5)); wobble(0.8 + 0.3 * side, swing); wobble(0.6 - 0.2 * side, turn); bands.push(band);
      }
      frames.push((dt, driving) => {
        const start = W.fromKmh / 3.6, rush = driving ? clamp((out.speed - start) / Math.max(car.topSpeed - start, 1)) : 0;
        for (const band of bands) aim(band.frequency, 320 + 1300 * rush, 0.2);
        aim(level.gain, W.volume * rush * rush, 0.15);
      });
      return { level };
    }

    const makers = { engine, shift, squeal, road, brake, scrape, pops, wind };
    for (const name of VOICES) if (SND[name]) voices[name] = makers[name](SND[name]);
    return { context: ctx, master, voices, frames, aim };
  }

  // The first key press or click makes the audio; later ones wake it if the browser put it to sleep.
  function wake() {
    if (failed) return;
    if (!audio) { try { audio = build(); window.CAR_SOUND = { context: audio.context, master: audio.master, voices: audio.voices, heard, ladder: ladder.rungs }; } catch (e) { failed = true; console.warn('Car controller: no sound (' + (e && e.message) + ')'); return; } }
    if (car.mode() === 'drive' && audio.context.state !== 'running') Promise.resolve(audio.context.resume()).catch(() => {});
  }
  window.addEventListener('pointerdown', wake);
  // The mute key is a LETTER (event.key), not a position: where it sits does not matter, and the hint names it.
  window.addEventListener('keydown', (e) => { wake(); if (!e.repeat && typeof e.key === 'string' && e.key.toLowerCase() === SND.muteKey.toLowerCase()) heard.muted = !heard.muted; });
  // A window that loses the focus may stop drawing frames at once: silence it here, not in the next frame.
  window.addEventListener('blur', () => { if (audio) audio.aim(audio.master.gain, 0, 0.02); });

  car.eachFrame((dt, driving) => {
    if (!audio || failed) return;
    try { follow(dt, driving); } catch (e) { // a fault here must never stop the car: silence, say it once, drive on
      failed = true; console.warn('Car controller: the sound stopped (' + (e && e.message) + ')');
      try { audio.context.close(); } catch (again) { /* already gone */ }
    }
  });
  function follow(dt, driving) {
    const ctx = audio.context;
    if (driving) { heard.quiet = 0; if (ctx.state !== 'running' && (heard.retry -= dt) <= 0) { heard.retry = 0.5; Promise.resolve(ctx.resume()).catch(() => {}); } }
    else if ((heard.quiet += dt) > 0.5 && ctx.state === 'running') Promise.resolve(ctx.suspend()).catch(() => {}); // the fade is over: stop the audio clock
    if (driving && out.gear !== heard.gear && audio.voices.shift) audio.voices.shift.change(out.gear > heard.gear);
    heard.gear = out.gear; heard.blip *= Math.exp(-dt / 0.15);
    // The engine's load: the throttle, cut while a gear goes in, held up for the instant of a blip.
    const want = !driving ? 0 : out.shifting ? 0.15 : Math.max(out.throttle, heard.blip > 0.02 ? 0.6 : 0);
    heard.load += (want - heard.load) * (1 - Math.exp(-(want > heard.load ? 16 : 9) * dt));
    audio.aim(audio.master.gain, driving && !heard.muted ? SND.volume : 0, 0.04);
    for (const frame of audio.frames) frame(dt, driving);
  }
}
