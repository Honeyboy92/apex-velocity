'use strict';
// =====================================================
// APEX VELOCITY - VEHICLE EFFECTS (Phase 2)
// * one pooled particle system (fixed Float32Array, no allocation while driving)
//   additive particles = sparks / glow, alpha particles = tyre smoke, dust, snow spray, grass flecks
// * tyre marks: a ring buffer of road-aligned quads that fade out
// Everything is driven by the physics telemetry (slip, wheelspin, surface), see game.js: vehicleEffects()
// =====================================================
const FX = (() => {
  const MAX = 1400, F = 16;                 // particles, floats per particle
  const A = new Float32Array(MAX * F);
  let n = 0;
  // layout: 0 x 1 y 2 z 3 vx 4 vy 5 vz 6 life 7 max 8 r 9 g 10 b 11 alpha 12 size 13 grow 14 kind(0 add,1 alpha) 15 gravity
  function emit(x, y, z, vx, vy, vz, life, r, g, b, a, size, grow, kind, grav) {
    if(!Visual.particles||Math.random()>particleRate())return;
    life*=Visual.life;size*=Visual.size;grow*=Visual.size;a*=Visual.opacity;
    vx*=Visual.velocity;vy*=Visual.velocity;vz*=Visual.velocity;
    const i = n < MAX ? n++ : (Math.random() * MAX) | 0, o = i * F;
    A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = vx; A[o + 4] = vy; A[o + 5] = vz; A[o + 6] = life; A[o + 7] = life;
    A[o + 8] = r; A[o + 9] = g; A[o + 10] = b; A[o + 11] = a; A[o + 12] = size; A[o + 13] = grow; A[o + 14] = kind; A[o + 15] = grav;
  }
  const rnd = () => Math.random() - .5;

  // sparks (the old spark() call is routed here)
  function spark(x, y, z, count, col, spread = 6, life = .6, size = .14) {
    for (let i = 0; i < count; i++) emit(x, y, z, rnd() * spread, Math.random() * spread * .5, rnd() * spread, life * (.6 + Math.random() * .5), col[0], col[1], col[2], 1, size, 0, 0, 9);
  }
  // tyre smoke: grey-white, expands and thins out
  function smoke(x, y, z, vx, vz, amount) {
    const g = .78 + Math.random() * .15;
    emit(x, y, z, vx * .25 + rnd() * .8, .5 + Math.random() * .9, vz * .25 + rnd() * .8, 1.1 + Math.random() * 1.1, g, g, g * 1.02, .26 * amount, .8 + Math.random() * .5, 2.6, 1, -.25);
  }
  // dust / grass / snow thrown up by wheels off the road
  function dust(x, y, z, vx, vz, col, amount) {
    emit(x, y, z, vx * .3 + rnd() * 1.6, .8 + Math.random() * 1.8, vz * .3 + rnd() * 1.6, .7 + Math.random() * .9, col[0], col[1], col[2], .34 * amount, .55 + Math.random() * .4, 1.8, 1, 2.2);
  }
  function flecks(x, y, z, vx, vz, col) {            // small solid bits (grass, gravel, snow crystals)
    emit(x, y, z, vx * .25 + rnd() * 3, 1.5 + Math.random() * 2.4, vz * .25 + rnd() * 3, .6 + Math.random() * .5, col[0], col[1], col[2], .9, .12, 0, 1, 12);
  }

  function update(dt) {
    for (let i = 0; i < n;) {
      const o = i * F;
      if ((A[o + 6] -= dt) <= 0) { n--; if (i !== n) A.copyWithin(o, n * F, n * F + F); continue; }
      const kind = A[o + 14], drag = kind ? Math.exp(-1.7 * dt) : 1;
      A[o + 3] *= drag; A[o + 5] *= drag;
      A[o + 4] = (A[o + 4] - A[o + 15] * dt) * (kind ? Math.exp(-.6 * dt) : 1);
      A[o] += A[o + 3] * dt; A[o + 1] += A[o + 4] * dt; A[o + 2] += A[o + 5] * dt;
      if (A[o + 1] < .03) { A[o + 1] = .03; A[o + 4] = kind ? 0 : A[o + 4] * -.3; }
      i++;
    }
  }
  const BA = new Float32Array(MAX * 8), BB = new Float32Array(MAX * 8);
  function draw(R, gl) {
    if(!Visual.particles)return;
    let na = 0, nb = 0;
    for (let i = 0; i < n; i++) {
      const o = i * F, t = A[o + 6] / A[o + 7], kind = A[o + 14], B = kind ? BB : BA, k = kind ? nb++ : na++, q = k * 8;
      B[q] = A[o]; B[q + 1] = A[o + 1]; B[q + 2] = A[o + 2]; B[q + 3] = A[o + 8]; B[q + 4] = A[o + 9]; B[q + 5] = A[o + 10];
      B[q + 6] = A[o + 11] * (kind ? Math.min(1, t * 2.2) * (1 - Math.max(0, 1 - t) * .4) : t);
      B[q + 7] = A[o + 12] + A[o + 13] * (1 - t);
    }
    if (nb) R.particles(BB, gl.POINTS, true, false, nb);
    if (na) R.particles(BA, gl.POINTS, true, true, na);
  }
  function clear() { n = 0; }

  /* ---------------- tyre marks ---------------- */
  const MM = 700, MS = new Float32Array(MM * 8);     // x0 z0 x1 z1 age surfaceKind width y
  let mHead = 0, mCount = 0, mMesh = null;
  const last = [null, null, null, null];             // last point per wheel slot, to join segments
  const MARK_COL = { road: [.012, .012, .014], dirt: [.30, .21, .12], sand: [.5, .38, .22], grass: [.03, .075, .03], snow: [.55, .6, .7] };
  const SURF_COL = { road: [.075, .078, .088], dirt: [.6, .45, .26], sand: [.64, .5, .3], grass: [.06, .13, .07], snow: [.88, .92, .97] };
  const KIND = ['road', 'dirt', 'sand', 'grass', 'snow'];
  const TTL = 22;

  function markPoint(slot, x, z, on, kindIdx, width, y) {
    const lp = last[slot];
    if (!on) { last[slot] = null; return; }
    if (lp && (x - lp[0]) ** 2 + (z - lp[1]) ** 2 > .08 && (x - lp[0]) ** 2 + (z - lp[1]) ** 2 < 36) {
      const o = mHead * 8;
      MS[o] = lp[0]; MS[o + 1] = lp[1]; MS[o + 2] = x; MS[o + 3] = z; MS[o + 4] = 0; MS[o + 5] = kindIdx; MS[o + 6] = width; MS[o + 7] = y;
      mHead = (mHead + 1) % MM; if (mCount < MM) mCount++;
      last[slot] = [x, z];
    } else if (!lp || (x - lp[0]) ** 2 + (z - lp[1]) ** 2 >= 36) last[slot] = [x, z];
  }
  function markStop() { last[0] = last[1] = last[2] = last[3] = null; }
  function marksClear() { mHead = 0; mCount = 0; markStop(); }
  function marksUpdate(dt) { for (let i = 0; i < mCount; i++) MS[i * 8 + 4] += dt; }

  function marksDraw(R, gl) {
    if (!mCount) return;
    if (!mMesh) { const m = new Mesh(); for (let i = 0; i < MM * 6; i++) m.v([0, -9, 0], [0, 1, 0], [0, 0, 0], 0); mMesh = m.build(gl); mMesh.data = new Float32Array(MM * 6 * 10); }
    const D = mMesh.data; let v = 0;
    for (let i = 0; i < mCount; i++) {
      const o = i * 8, age = MS[o + 4];
      if (age > TTL) continue;
      const x0 = MS[o], z0 = MS[o + 1], x1 = MS[o + 2], z1 = MS[o + 3], w = MS[o + 6] * .5, y = MS[o + 7], k = KIND[MS[o + 5] | 0];
      let dx = x1 - x0, dz = z1 - z0; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const nx = -dz * w, nz = dx * w, f = Math.max(0, age - TTL * .45) / (TTL * .55), mc = MARK_COL[k], sc = SURF_COL[k];
      const c = [mc[0] + (sc[0] - mc[0]) * f, mc[1] + (sc[1] - mc[1]) * f, mc[2] + (sc[2] - mc[2]) * f];
      const P = [[x0 - nx, y, z0 - nz], [x0 + nx, y, z0 + nz], [x1 + nx, y, z1 + nz], [x1 - nx, y, z1 - nz]];
      for (const q of [0, 1, 2, 0, 2, 3]) { const p = P[q], b = v * 10; D[b] = p[0]; D[b + 1] = p[1]; D[b + 2] = p[2]; D[b + 3] = 0; D[b + 4] = 1; D[b + 5] = 0; D[b + 6] = c[0]; D[b + 7] = c[1]; D[b + 8] = c[2]; D[b + 9] = 0; v++; }
    }
    if (!v) return;
    gl.bindVertexArray(mMesh.vao); gl.bindBuffer(gl.ARRAY_BUFFER, mMesh.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D, 0, v * 10);
    const keep = mMesh.n; mMesh.n = v;
    R.blend(true, false, .78); gl.depthMask(false); R.draw(mMesh); gl.depthMask(true); R.blend(false);
    mMesh.n = keep;
  }

  return { emit, spark, smoke, dust, flecks, update, draw, clear, markPoint, markStop, marksClear, marksUpdate, marksDraw, get count() { return n; }, get marks() { return mCount; } };
})();
if (typeof module !== 'undefined') module.exports = FX;
