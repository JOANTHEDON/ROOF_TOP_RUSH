// run_code 4 of 4: the camera, the sun, the atmosphere, and a read of the flora bounds (built by the calls before:
// each must report bounds size [30000, 3000, 30000]). Paste as is; then check with get_scene that 'Meadow Flora' sits
// at 0,0,0 and holds 18 meshes. The light's size and shadowResolution must match the document's MEADOW_SHADOW.
select('Meadow Ground'); // guard: throws in any file but the meadow's (the bridge edits the focused file)
add('PerspectiveCamera'); rename('Meadow Camera'); setPlayCamera('Meadow Camera'); playControls('none');
select(o => o.isLight); // (reuses the scene's Directional Light; it aims at the origin, so its position is the sun's direction)
position({ x: 0.9077 * 4000, y: 0.342 * 4000, z: 0.2432 * 4000 });
updateLight({ intensity: 1.35, color: '#ffe0b5', size: 9000, shadows: true, shadowResolution: 2048, shadowRadius: 2 });
background('#c9d6de'); fog({ useBackgroundColor: true, near: 2500, far: 9500 });
environment({ ambient: { color: '#b9cde0', intensity: 0.65 } });
getGeometry('Flora Grass 8', { count: 0 });
getGeometry('Flora Flower Heads 2', { count: 0 });
getGeometry('Meadow Motes', { count: 0 });
