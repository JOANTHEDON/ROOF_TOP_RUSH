// The line post, its bands (a lug and a bolt on each), the outrigger arms and a clip per barbed strand.
function post() {
  const steel = mk(), bands = mk(), arms = mk(), clips = mk(), R = FK.postR;
  rev(steel, [[-FK.buried, 0], [-FK.buried, R], [FK.postTop, R], [FK.postTop, 0]], 12);
  for (const y of FK.bands) {
    rev(bands, [[y - 0.0125, R + 0.0005], [y - 0.0125, 0.036], [y + 0.0125, 0.036], [y + 0.0125, R + 0.0005]], 12);
    box(bands, [0, y, 0.047], [0.013, 0.0115, 0.012]);
    rod(bands, [-0.023, y, 0.047], [0.023, y, 0.047], 0.0055, 6);
  }
  for (const sg of [-1, 1]) {
    const D = armDir(sg), N = armUp(sg), P = FK.pivot;
    tube(arms, [vadd(P, D, FK.socket - 0.02), vadd(P, D, FK.arm)], FK.armR, 8);
    for (const f of FK.clips) obox(clips, vadd(vadd(P, D, f * FK.arm), N, FK.armR + 0.004), [1, 0, 0], N, vcross([1, 0, 0], N), [0.012, 0.006, 0.009]);
  }
  emit('Post', 'Steel', steel, null, 'Post', { below: true });
  emit('Bands', 'Steel', bands, null, 'Post');
  emit('Arms', 'Steel', arms, null, 'Post');
  emit('Clips', 'Steel', clips, null, 'Post');
}
post();
