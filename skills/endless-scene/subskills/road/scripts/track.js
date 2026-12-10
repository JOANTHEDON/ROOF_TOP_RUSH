// Distances are in metres. Position, tangent and curvature agree across the pool wrap.
function trackOffset(s, cfg) {
  const k = 2 * Math.PI / (cfg.sections * cfg.length);
  return (cfg.bendAmplitude || 0) * (1 - Math.cos(k * s));
}

function trackSlope(s, cfg) {
  const k = 2 * Math.PI / (cfg.sections * cfg.length);
  return (cfg.bendAmplitude || 0) * k * Math.sin(k * s);
}

function advanceStation(s, travel, cfg) {
  const middle = s + travel / (2 * Math.hypot(1, trackSlope(s, cfg)));
  return (s + travel / Math.hypot(1, trackSlope(middle, cfg))) % (cfg.sections * cfg.length);
}

function sectionPose(index, station, cfg) {
  const cycle = cfg.sections * cfg.length, home = (index - cfg.behind) * cfg.length;
  const start = -cfg.behind * cfg.length - Math.max(4, 5 - cfg.camera.eye[0]);
  const dx = start + ((home - station - start) % cycle + cycle) % cycle;
  const dz = trackOffset(home, cfg) - trackOffset(station, cfg);
  const yaw = Math.atan(trackSlope(station, cfg)), c = Math.cos(yaw), s = Math.sin(yaw);
  return {position: {x: (c * dx + s * dz) * cfg.unitsPerMetre, y: 0,
                     z: (c * dz - s * dx) * cfg.unitsPerMetre},
          rotation: {y: yaw * 180 / Math.PI}};
}
