// Offline stand-ins for the Spline run_code DSL and for the scene document's runtime (spline, three, TSL), so the
// checks can execute every recipe and the composed document without Spline. They catch wrong names, parenting in
// the same call, non-finite geometry, a TSL node used in JS arithmetic, and frame errors. They cannot judge a look.
import assert from 'node:assert/strict';
import vm from 'node:vm';

// ---- run_code DSL ----
export function fakeDSL() {
  const objects = [];
  let current = null, call = 0, vertices = 0;
  const make = (type, extra = {}) => {
    current = { type, name: type, call, position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, visible: true, parent: null, ...extra };
    objects.push(current);
    return current;
  };
  const finite = (p, what) => assert(Object.values(p).every(Number.isFinite), what + ' must be finite');
  const dsl = {
    add: (type) => make(type),
    mesh: (type, opts = {}) => { finite(opts, 'mesh options'); return make(type, { opts }); },
    customMesh(m) {
      assert(m.vertices.length > 0 && m.vertices.length % 3 === 0 && m.vertices.every(Number.isFinite), 'customMesh: finite vertices');
      const n = m.vertices.length / 3;
      assert(!m.uvs || (m.uvs.length === n * 2 && m.uvs.every(Number.isFinite)), 'customMesh: one finite uv per vertex');
      assert(m.indices.length % 3 === 0 && m.indices.every((i) => Number.isInteger(i) && i >= 0 && i < n), 'customMesh: indices');
      vertices += n;
      return make('customMesh', { mesh: m });
    },
    rename: (name) => { assert(current, 'rename before any object'); current.name = name; },
    position: (p) => { finite(p, 'position'); current.position = { ...p }; },
    rotation: (r) => { finite(r, 'rotation'); current.rotation = { ...r }; },
    scale: (s) => { finite(s, 'scale'); current.scale = { ...s }; },
    // select() does not reliably see what this same call built: such a result is marked stale.
    select: (fn) => objects.filter(fn).map((o) => (o.call === call ? { ...o, stale: true } : o)),
    // A parent picked by select() in the call that built it, or given by name, reparents nothing, silently.
    moveInto(parent, items) {
      assert(parent && typeof parent === 'object', 'moveInto: the parent is not an object handle (a name reparents nothing)');
      assert(!parent.stale, 'moveInto: parent "' + parent.name + '" was picked by select() in the call that built it');
      for (const o of [].concat(items)) { assert(o && o.type, 'moveInto: item is not an object handle'); o.parent = parent; }
    },
    group: () => make('Group'),
    light: (type) => make('Light', { isLight: true, light: type }),
    hide: () => { current.visible = false; },
    remove: () => {},
    report: () => {},
  };
  for (const f of ['background', 'fog', 'environment', 'updateLight', 'setPlayCamera', 'playControls', 'activateCamera', 'color', 'shading', 'shadows', 'opacity', 'layer', 'createMaterial', 'applyMaterial']) dsl[f] = () => {};
  return {
    objects,
    run(name, code) {
      call++; vertices = 0;
      vm.runInNewContext(code, { ...dsl, Math, Object, Array, Number, String, Error, JSON }, { filename: name, timeout: 8000 });
      return { vertices };
    },
  };
}

// ---- document runtime ----
// A TSL node: callable, any property is a node, any method returns a node. Used as a number in JS, it throws.
function node(label = 'node') {
  const store = { value: 0 };
  const fn = function () {};
  return new Proxy(fn, {
    get(_, k) {
      if (k === Symbol.toPrimitive || k === 'valueOf' || k === 'toString') return () => { throw new Error('a TSL node used in JS arithmetic (' + label + ')'); };
      if (k === 'then') return undefined;
      if (k === 'value') return store.value;
      return node(label + '.' + String(k));
    },
    set(_, k, v) {
      if (k !== 'value') throw new Error('set ' + String(k) + ' on a TSL node');
      if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('uniform ' + label + ' set to ' + v);
      store.value = v; return true;
    },
    apply: (_, __, args) => { for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(label + '(' + a + ')'); return node(label + '()'); },
  });
}

export function fakeThree() {
  const uniforms = [];
  let previous = 0;
  const tsl = new Proxy({}, {
    get(_, k) {
      if (k === 'uniform') return (v) => { const u = node('uniform'); u.value = v; uniforms.push(u); return u; };
      if (k === 'Fn') return (f) => () => { const r = f({ needsPreviousData: () => true }); return r || node('Fn'); };
      if (k === 'positionPrevious') return new Proxy(node('positionPrevious'), { get: (o, p) => (p === 'assign' ? () => { previous++; } : o[p]) });
      return node(String(k)); // TSL exports are functions (vec3, mix) or nodes (time, positionLocal): a node is both
    },
  });
  class Material { constructor() { this.isMaterial = true; } }
  const three = {
    tsl, DoubleSide: 2, SRGBColorSpace: 'srgb', RepeatWrapping: 1000, MirroredRepeatWrapping: 1002,
    MeshBasicNodeMaterial: Material, MeshStandardNodeMaterial: Material, MeshPhysicalNodeMaterial: Material,
    Color: class { constructor(h) { assert(/^#[0-9a-f]{6}$/i.test(h), 'Color(' + h + ')'); } multiplyScalar() { return this; } },
  };
  return { three, uniforms, previousAssigns: () => previous };
}

// Runs a composed document's script against the objects a fake DSL built, for `frames` frames at 60 fps.
export async function runDocument(script, objects, { frames = 600, freezeAt = null, textures = {}, each = null } = {}) {
  const { three, previousAssigns } = fakeThree();
  const updates = new Map(), materials = new Map(), banners = [];
  let id = 0;
  const live = objects.map((o) => ({ id: 'o' + id++, name: o.name }));
  let next = []; // every requestAnimationFrame callback of the coming frame (a merged document runs two loops)
  const spline = {
    ready: Promise.resolve(),
    getAllObjects: async () => live,
    findObjectByName: async (n) => live.find((o) => o.name === n) || null,
    getTexture: async (n) => (textures[n] ? { texture: { image: {}, name: n } } : null),
    createCustomMaterial: async (fn) => { const m = fn(three); assert(m && m.isMaterial, 'createCustomMaterial must return a node material'); return m; },
    setMaterial: async (oid, m) => { materials.set(oid, m); },
    updateObject: (oid, change) => {
      assert(live.some((o) => o.id === oid), 'updateObject on an unknown id');
      for (const k of ['position', 'rotation', 'scale']) if (change[k]) assert(Object.values(change[k]).every(Number.isFinite), k + ' must be finite');
      updates.set(oid, { ...(updates.get(oid) || {}), ...change });
    },
    cloneObject: async (oid, o) => { const c = { id: 'o' + id++, name: o.name }; live.push(c); return c; },
  };
  const el = () => ({ style: {}, textContent: '', appendChild() {}, addEventListener() {} });
  const banner = { style: {}, set textContent(v) { banners.push(v); }, get textContent() { return banners.at(-1) || ''; } };
  const window = { innerWidth: 1920, innerHeight: 1080, addEventListener() {}, KIT_FREEZE: freezeAt };
  const context = {
    spline, window, performance: { now: () => clock }, console,
    document: { getElementById: (k) => (k === 'kit-banner' && banners.length ? banner : null), createElement: () => banner, body: { appendChild() {} }, addEventListener() {} },
    requestAnimationFrame: (f) => { next.push(f); }, setTimeout: () => 0, Object, Array, Number, String, Promise, Error, Map, Set, JSON, RegExp,
    Math: Object.assign(Object.create(Math), { random: (() => { let r = 12345; return () => ((r = (1664525 * r + 1013904223) >>> 0) / 4294967296); })() }), // seeded
  };
  let clock = 0;
  vm.runInNewContext(script, context, { filename: 'scene.html', timeout: 8000 });
  for (let i = 0; i < 50; i++) await new Promise((r) => setImmediate(r));
  assert(next.length || banners.length, 'the document never started its frame loop');
  const byName = (n) => { const o = live.find((x) => x.name === n); return o ? updates.get(o.id) : undefined; };
  let loops = next.length;
  for (let f = 0; f < frames && next.length; f++) {
    clock = f * 1000 / 60;
    const run = next; next = []; for (const cb of run) cb(clock);
    if (each) each(f, clock / 1000, (n) => { const o = live.find((x) => x.name === n); return o ? updates.get(o.id) : undefined; });
  }
  return { banners, updates, materials, byName, live, previousAssigns, stopped: next.length < loops, loops, context };
}

// The <script> bodies of a composed HTML document.
export const scripts = (html) => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
