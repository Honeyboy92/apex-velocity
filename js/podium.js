'use strict';
// =====================================================
// APEX VELOCITY - PODIUM CEREMONY (v6)
// Top 3 cars drive onto a stage, each driver pops out of the roof, celebrates, jumps down and
// walks to the podium. A presenter then hangs medals on them and hands the winner the trophy.
// Everything is a pure function of the clock, so "Skip" just jumps to the final scene.
// Uses globals from game.js (R, gl, room, drawCar, $, fx, fxc, state) and gl.js / cars.js.
// =====================================================
const Podium = (() => {
  const PI = Math.PI;
  const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const easeOut = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
  const lerpA = (a, b, t) => a + wrapA(b - a) * t;

  const K = { arr0: 1.8, arrGap: 1.3, arrDur: 2.6, popGap: 3.0, walkSpeed: 2.4, presSpeed: 2.0, award: 1.9, carZ: -8, rowZ: -13, startX: 27 };
  const COL = {
    1: { c: [1, .80, .25], css: '#fbbf24', label: '1ST PLACE', ord: '1st' },
    2: { c: [.86, .89, .96], css: '#cbd5e1', label: '2ND PLACE', ord: '2nd' },
    3: { c: [.80, .50, .25], css: '#d97706', label: '3RD PLACE', ord: '3rd' }
  };
  // podium slots seen from the front camera: 2nd on the left, 1st in the middle, 3rd on the right
  const SLOT = { 1: { x: 0, h: 1.25 }, 2: { x: -2.6, h: .85 }, 3: { x: 2.6, h: .55 } };
  const ENV = { sunDir: [.25, .85, .5], sunCol: [1, .93, .82], sky: [.46, .50, .70], ground: [.14, .12, .20], fog: [.03, .035, .06], lamp: [1, .9, 1], fogD: .012, wet: 1, dim: .6 };
  const SKINS = [[.96, .80, .69], [.80, .58, .42], [.58, .40, .28], [.90, .70, .55]];
  const HAIRS = [[.10, .08, .07], [.36, .21, .10], [.76, .60, .26], [.16, .16, .19]];

  let S = null, stage = null, assets = null;

  /* ---------------- mesh helpers ---------------- */
  function lathe(m, prof, n, col, mat = 0) { // profile [[radius, y], ...] spun around the Y axis
    for (let k = 0; k < prof.length - 1; k++) {
      const [r0, y0] = prof[k], [r1, y1] = prof[k + 1];
      for (let i = 0; i < n; i++) {
        const a = i / n * 6.2832, b = (i + 1) / n * 6.2832;
        const P = (r, y, t) => [Math.cos(t) * r, y, Math.sin(t) * r];
        m.quad(P(r0, y0, a), P(r0, y0, b), P(r1, y1, b), P(r1, y1, a), col, mat);
      }
    }
  }
  function ell(m, x, y, z, rx, ry, rz, col, mat = 0, nl = 6, nn = 10) {
    const P = (th, ph) => [x + rx * Math.cos(th) * Math.cos(ph), y + ry * Math.sin(th), z + rz * Math.cos(th) * Math.sin(ph)];
    for (let i = 0; i < nl; i++) {
      const t0 = -PI / 2 + PI * i / nl, t1 = -PI / 2 + PI * (i + 1) / nl;
      for (let j = 0; j < nn; j++) {
        const p0 = j / nn * 6.2832, p1 = (j + 1) / nn * 6.2832;
        m.quad(P(t0, p0), P(t0, p1), P(t1, p1), P(t1, p0), col, mat);
      }
    }
  }
  const dark = c => c.map(v => v * .55);

  function buildPerson(o) {
    const torso = new Mesh(), armL = new Mesh(), armR = new Mesh(), legL = new Mesh(), legR = new Mesh();
    const pants = o.pants || o.suit, glove = o.glove || dark(o.suit);
    torso.box(0, .30, 0, .42, .60, .24, o.suit);
    torso.box(0, .02, 0, .44, .10, .26, [.07, .07, .09]);
    if (o.shirt) {
      torso.box(0, .44, .125, .13, .22, .012, [.95, .95, .97]);
      torso.box(0, .53, .135, .11, .05, .02, [.85, .05, .12]);   // bow tie
    } else {
      torso.box(0, .40, .125, .30, .07, .012, o.accent);          // chest stripe
      torso.box(0, .15, .125, .05, .22, .012, o.accent);
    }
    torso.box(0, .64, 0, .12, .07, .12, o.skin);
    ell(torso, 0, .80, 0, .115, .135, .125, o.skin);
    ell(torso, 0, .865, -.012, .125, .095, .133, o.hair);
    torso.box(-.045, .81, .118, .03, .03, .015, [.05, .05, .07]);
    torso.box(.045, .81, .118, .03, .03, .015, [.05, .05, .07]);
    for (const [m, g] of [[armL, 1], [armR, 1]]) {
      m.box(0, -.27, 0, .11, .54, .13, o.suit);
      m.box(0, -.59, 0, .10, .12, .12, o.shirt ? o.skin : glove);
      ell(m, 0, 0, 0, .075, .075, .075, o.suit, 0, 4, 6);         // shoulder
    }
    for (const m of [legL, legR]) {
      m.box(0, -.43, 0, .16, .86, .19, pants);
      m.box(0, -.89, .05, .17, .09, .30, [.06, .06, .08]);
    }
    return { torso: torso.build(gl), armL: armL.build(gl), armR: armR.build(gl), legL: legL.build(gl), legR: legR.build(gl) };
  }
  function freePerson(P) {
    if (!P) return;
    for (const k in P) { gl.deleteBuffer(P[k].buf); gl.deleteVertexArray(P[k].vao); }
  }

  function buildAssets() {
    const mk = fn => { const m = new Mesh(); fn(m); return m.build(gl); };
    const a = { medal: {}, ribbon: null, trophy: null, cushion: null };
    for (const p of [1, 2, 3]) a.medal[p] = mk(m => { lathe(m, [[0, -.014], [.085, -.014], [.085, .014], [0, .014]], 16, COL[p].c, 5); lathe(m, [[.07, .014], [.07, .02], [0, .02]], 16, dark(COL[p].c), 5); });
    a.ribbon = mk(m => { m.quad([-.14, .26, 0], [-.10, .26, 0], [.012, .05, 0], [-.012, .05, 0], [.1, .2, .9], 0); m.quad([.10, .26, 0], [.14, .26, 0], [.012, .05, 0], [-.012, .05, 0], [.85, .1, .2], 0); });
    a.trophy = mk(m => {
      m.box(0, .02, 0, .26, .04, .26, [.18, .13, .06], 0);
      lathe(m, [[.10, .04], [.10, .07], [.035, .11], [.03, .26], [.07, .29], [.07, .32]], 14, COL[1].c, 5);
      lathe(m, [[.07, .32], [.16, .40], [.19, .56], [.17, .62], [.13, .60], [.12, .42], [0, .34]], 16, COL[1].c, 5);
      m.box(-.205, .50, 0, .03, .17, .04, COL[1].c, 5); m.box(.205, .50, 0, .03, .17, .04, COL[1].c, 5);
      ell(m, 0, .70, 0, .06, .06, .06, [1, .95, .6], 2, 4, 8);
    });
    a.cushion = mk(m => { m.box(0, 0, 0, .46, .05, .26, [.55, .05, .10], 0); m.box(0, -.03, 0, .5, .02, .3, [.9, .75, .3], 0); });
    return a;
  }
  function getAssets() { return assets || (assets = buildAssets()); }

  function buildStage() {
    const solid = new Mesh(), glow = new Mesh(), beams = new Mesh();
    // podium blocks with a metal top and a glowing front stripe
    for (const p of [1, 2, 3]) {
      const { x, h } = SLOT[p], c = COL[p].c;
      solid.box(x, h / 2, -1.5, 2.2, h, 2.0, [.13, .14, .18], 0);
      solid.box(x, h + .025, -1.5, 2.26, .05, 2.06, c, 5);
      glow.box(x, h * .5, -.485, 1.7, .14, .02, c, 2);
      glow.box(x, h - .12, -.485, 2.1, .04, .02, c, 2);
    }
    // stage deck, backdrop and side screens
    solid.box(0, .03, -3, 15, .06, 9, [.07, .075, .1], 0);
    solid.box(0, 6.5, -22, 64, 13, .6, [.03, .035, .05], 0);
    for (let i = 0; i < 27; i++) {
      const x = -26 + i * 2, hgt = 5 + ((i * 7) % 5) * 1.2, col = i % 3 === 0 ? [1, .2, .6] : (i % 3 === 1 ? [.1, .85, 1] : [.5, .35, 1]);
      glow.box(x, hgt / 2 + .3, -21.6, .5, hgt, .1, col, 2);
    }
    glow.box(0, 12.3, -21.5, 40, .2, .1, [1, .85, .3], 2);
    // light truss with spots, and a glowing ring around the stage
    solid.box(0, 11, -8, 34, .3, .3, [.05, .05, .07], 0);
    for (const sx of [-12, -6, 0, 6, 12]) {
      glow.box(sx, 10.7, -8, .6, .3, .6, [1, .95, .8], 2);
      const tx = sx * .25, bc = sx === 0 ? [.55, .5, .4] : (sx < 0 ? [.25, .4, .6] : [.55, .3, .45]);
      for (let s = 0; s < 14; s++) {
        const a = s / 14 * 6.2832, b = (s + 1) / 14 * 6.2832;
        beams.tri([sx, 10.6, -8], [tx + Math.cos(a) * 1.7, 0, -1.5 + Math.sin(a) * 1.7], [tx + Math.cos(b) * 1.7, 0, -1.5 + Math.sin(b) * 1.7], bc, 6);
      }
    }
    for (let i = 0; i < 56; i++) {
      const a = i / 56 * 6.2832, b = (i + 1) / 56 * 6.2832, P = (t, r) => [Math.cos(t) * r, .02, -3 + Math.sin(t) * r];
      glow.quad(P(a, 7.4), P(a, 7.55), P(b, 7.55), P(b, 7.4), i % 2 ? [.1, .85, 1] : [1, .2, .65], 2);
    }
    return { solid: solid.build(gl), glow: glow.build(gl), beams: beams.build(gl) };
  }
  function getStage() { return stage || (stage = buildStage()); }

  /* ---------------- timeline ---------------- */
  function hashName(s) { let h = 7; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; }

  function makeTimeline(list) {
    // list: [{name, racer, place}] best first, at most 3. Show 3rd -> 2nd -> 1st.
    const order = list.slice(0, 3).map((e, i) => ({ ...e, place: i + 1 })).reverse();
    const n = order.length;
    const W = order.map((e, i) => {
      const sp = e.racer.model.spec, s = sp.s, slot = SLOT[e.place];
      const cx = e.place === 1 ? 0 : (e.place === 2 ? -7 : 7);
      const hsh = hashName(e.name);
      const arr0 = K.arr0 + i * K.arrGap;
      const p0 = K.arr0 + (n - 1) * K.arrGap + K.arrDur + 1.5 + i * K.popGap;
      const roofY = s.roof, zc = (s.cabF + s.cabR) / 2;
      const roof = [cx, roofY, K.carZ + zc];
      const side = cx > 0 ? -1 : 1;
      const G = [cx + side * 1.9, 0, K.carZ + zc + .6];                 // where the driver lands
      const B = [slot.x, 0, -3.3];                                     // behind the podium block
      const walkT = Math.hypot(B[0] - G[0], B[2] - G[2]) / K.walkSpeed;
      return {
        ...e, spec: sp, cx, slot, hsh, arr0, p0, roofY, roof, G, B, walkT,
        L1: K.startX - (cx + 6), La: 8.6,
        T: [slot.x, slot.h, -1.5],
        tWalk: p0 + 3.2, tClimb: p0 + 3.2 + walkT, tDone: p0 + 3.2 + walkT + .7,
        person: buildPerson({
          suit: e.racer.paint, accent: [1, 1, 1], skin: SKINS[hsh % 4], hair: HAIRS[(hsh >>> 3) % 4]
        })
      };
    });
    // presenter walks in after the last driver is almost on the podium
    const pres0 = W[n - 1].p0 + 3.0;
    const E = [13, 0, 3.6];
    const segs = []; let cur = E, t = pres0;
    for (const w of W) {
      const stand = [w.slot.x + 1.3, 0, .75];
      const d = Math.hypot(stand[0] - cur[0], stand[2] - cur[2]), dur = d / K.presSpeed;
      segs.push({ type: 'walk', from: cur, to: stand, t0: t, t1: t + dur });
      t += dur;
      segs.push({ type: 'award', pos: stand, w, t0: t, t1: t + K.award });
      w.medalT = t + K.award * .55;
      w.awardT0 = t; w.awardT1 = t + K.award;
      t += K.award; cur = stand;
    }
    const trophy = { t0: t + .1, t1: t + 1.1 };
    const END = trophy.t1 + 5.6;
    return { W, segs, pres0, E, trophy, END, presenter: buildPerson({ suit: [.07, .09, .17], accent: [1, 1, 1], skin: SKINS[1], hair: [.6, .6, .62], shirt: true }) };
  }

  /* ---------------- poses ---------------- */
  function carPose(w, t) {
    if (t < w.arr0) return null;
    const u = seg(t, w.arr0, w.arr0 + K.arrDur), s = easeOut(u) * (w.L1 + w.La);
    let x, z, h, v = 1;
    if (s <= w.L1) { x = K.startX - s; z = K.rowZ; h = -PI / 2; v = 0; }
    else {
      v = clamp((s - w.L1) / w.La, 0, 1);
      const P0 = [w.cx + 6, K.rowZ], C = [w.cx, K.rowZ], P2 = [w.cx, K.carZ], o = 1 - v;
      x = o * o * P0[0] + 2 * o * v * C[0] + v * v * P2[0];
      z = o * o * P0[1] + 2 * o * v * C[1] + v * v * P2[1];
      h = Math.atan2(2 * o * (C[0] - P0[0]) + 2 * v * (P2[0] - C[0]), 2 * o * (C[1] - P0[1]) + 2 * v * (P2[1] - C[1]));
    }
    const cel = t > w.p0 && t < w.p0 + 2.4 ? Math.abs(Math.sin((t - w.p0) * 11)) * .05 : 0;
    return {
      pos: [x, 0, z], h, paint: w.racer.paint, finish: w.racer.finish, spin: s / .38, steer: -.6 * (1 - v) * (s > w.L1 ? 1 : 0),
      pitch: .03 * seg(u, .55, .8) * (1 - seg(u, .8, 1)), squat: cel, wing: 0, roll: 0
    };
  }

  const CHEER = (t, side) => [-PI + .12 * Math.sin(t * 9 + side), side * (.38 + .12 * Math.sin(t * 7))];
  function charPose(w, t) {
    const u = t - w.p0;
    if (u < 0) return null;
    const out = { x: w.roof[0], y: 0, z: w.roof[2], yaw: 0, lean: 0, bob: 0, aL: [0, .1], aR: [0, -.1], lL: 0, lR: 0, medal: t >= w.medalT, onPodium: false };
    const roofY = w.roofY;
    if (u < .9) {                                                  // rise out of the roof
      const k = ease(u / .9);
      out.y = lerp(roofY - 1.95, roofY - .95, k); out.aL = [-PI * k, .3 * k]; out.aR = [-PI * k, -.3 * k];
    } else if (u < 2.0) {                                          // wave and cheer
      out.y = roofY - .95 + Math.abs(Math.sin(u * 10)) * .05; out.aL = CHEER(t, 1); out.aR = CHEER(t + 1.3, -1);
    } else if (u < 2.6) {                                          // climb onto the roof
      const k = ease((u - 2.0) / .6); out.y = lerp(roofY - .95, roofY, k); out.aL = CHEER(t, 1); out.aR = CHEER(t + 1.3, -1);
    } else if (u < 3.2) {                                          // jump down
      const k = (u - 2.6) / .6;
      out.x = lerp(w.roof[0], w.G[0], k); out.z = lerp(w.roof[2], w.G[2], k);
      out.y = lerp(roofY, 0, k * k) + Math.sin(PI * k) * 1.0; out.aL = [-PI * .7, .8]; out.aR = [-PI * .7, -.8]; out.lL = -.5 * Math.sin(PI * k); out.lR = .5 * Math.sin(PI * k);
    } else if (t < w.tClimb) {                                     // walk to the back of the podium
      const k = (t - w.tWalk) / (w.tClimb - w.tWalk), sw = Math.sin(t * 10);
      out.x = lerp(w.G[0], w.B[0], k); out.z = lerp(w.G[2], w.B[2], k); out.y = 0;
      const want = Math.atan2(w.B[0] - w.G[0], w.B[2] - w.G[2]);
      out.yaw = lerpA(0, want, ease((t - w.tWalk) / .3));
      out.lL = sw * .65; out.lR = -sw * .65; out.aL = [-sw * .7, .1]; out.aR = [sw * .7, -.1]; out.bob = Math.abs(sw) * .03; out.lean = .08;
    } else if (t < w.tDone) {                                      // hop up onto the block
      const k = (t - w.tClimb) / .7;
      out.x = lerp(w.B[0], w.T[0], k); out.z = lerp(w.B[2], w.T[2], k);
      out.y = lerp(0, w.T[1], ease(k)) + Math.sin(PI * k) * .6;
      const want = Math.atan2(w.B[0] - w.G[0], w.B[2] - w.G[2]);
      out.yaw = lerpA(want, 0, ease(k)); out.aL = [-PI * .8 * k, .5 * k]; out.aR = [-PI * .8 * k, -.5 * k];
    } else {                                                       // on the podium
      out.x = w.T[0]; out.y = w.T[1]; out.z = w.T[2]; out.onPodium = true;
      const holdingTrophy = w.place === 1 && S && t >= S.tl.trophy.t1;
      if (holdingTrophy) { out.aL = [-PI + .05, .22]; out.aR = [-PI + .05, -.22]; out.bob = Math.abs(Math.sin(t * 6)) * .04; }
      else if (t >= w.awardT0 && t < w.awardT1) { out.lean = .1; out.aL = [0, .12]; out.aR = [0, -.12]; }
      else { out.aL = CHEER(t, 1); out.aR = CHEER(t + 1.3, -1); out.bob = Math.abs(Math.sin(t * 7 + w.hsh)) * .03; }
    }
    return out;
  }

  function presenterPose(t) {
    const tl = S.tl;
    const o = { x: tl.E[0], z: tl.E[2], yaw: PI + .6, lL: 0, lR: 0, aL: [-.9, .1], aR: [-.9, -.1], bob: 0, vis: t >= tl.pres0, ext: 0, giving: false };
    if (!o.vis) return o;
    let last = tl.segs[tl.segs.length - 1];
    for (const sg of tl.segs) {
      if (t >= sg.t0 && t < sg.t1) {
        if (sg.type === 'walk') {
          const k = (t - sg.t0) / (sg.t1 - sg.t0), sw = Math.sin(t * 8.5);
          o.x = lerp(sg.from[0], sg.to[0], k); o.z = lerp(sg.from[2], sg.to[2], k);
          o.yaw = Math.atan2(sg.to[0] - sg.from[0], sg.to[2] - sg.from[2]);
          o.lL = sw * .55; o.lR = -sw * .55; o.bob = Math.abs(sw) * .025;
        } else {
          const w = sg.w, k = (t - sg.t0) / (sg.t1 - sg.t0);
          o.x = sg.pos[0]; o.z = sg.pos[2];
          o.yaw = Math.atan2(w.T[0] - sg.pos[0], w.T[2] - sg.pos[2]);
          o.ext = Math.sin(PI * clamp(k * 1.25, 0, 1));
          o.aL = [-.9 - .5 * o.ext, .1]; o.aR = [-.9 - .5 * o.ext, -.1];
        }
        return o;
      }
    }
    if (t >= last.t1) {                                            // finished the medals: turn to the winner, give the trophy
      const w = last.w;
      o.x = last.pos[0]; o.z = last.pos[2]; o.yaw = Math.atan2(w.T[0] - o.x, w.T[2] - o.z);
      const k = seg(t, tl.trophy.t0, tl.trophy.t1);
      o.giving = true; o.ext = Math.sin(PI * k);
      o.aR = [-.9 - .6 * o.ext, -.1];
      if (t > tl.trophy.t1 + .6) { o.aL = [-.2, .1]; o.aR = [-.2, -.1]; }
    }
    return o;
  }

  /* ---------------- cameras ---------------- */
  function buildShots(tl) {
    const { W, segs } = tl, shots = [];
    const first = W[0], lastArr = W[W.length - 1].arr0 + K.arrDur;
    shots.push({ t0: 0, t1: first.arr0 - .2, fn: u => ({ eye: [0, 3.2 - u * .8, 13 - u * 1.5], tgt: [0, 1.6, -3], fov: .85 }) });
    shots.push({
      t0: first.arr0 - .2, t1: lastArr + .3, fn: (u, t) => {
        let lead = W[0]; for (const w of W) if (t >= w.arr0) lead = w;
        const c = carPose(lead, t) || { pos: [K.startX, 0, K.rowZ] };
        return { eye: [13 - u * 4, 1.5, -4.5 + u * 3], tgt: [c.pos[0], 1.0, c.pos[2]], fov: .8 };
      }
    });
    const pop0 = W[0].p0;
    shots.push({ t0: lastArr + .3, t1: pop0 - .3, fn: u => ({ eye: [0, 2.4 - u * .5, 12 - u * 2], tgt: [0, 1.6, -6], fov: .85 }) });
    for (const w of W) {
      const dir = w.cx > 0 ? -1 : 1;
      shots.push({
        t0: w.p0 - .3, t1: w.p0 + 2.9, fn: u => ({
          eye: [w.cx + dir * (3.2 + u * .6), w.roofY + .3, w.roof[2] + 5.2 - u * .5],
          tgt: [w.cx, w.roofY + .75 + u * .2, w.roof[2]], fov: .85
        })
      });
    }
    const lastP = W[W.length - 1];
    shots.push({ t0: lastP.p0 + 2.9, t1: segs[0].t1 - .3, fn: u => ({ eye: [-.5 + u, 2.0, 9 - u], tgt: [0, 1.7, -1.5], fov: .9 }) });
    segs.forEach((sg, si) => {
      if (si === 0) return;                                        // the wide shot above covers the presenter walking in
      if (sg.type === 'walk') shots.push({ t0: sg.t0 - .3, t1: sg.t1 - .3, fn: (u, t) => { const p = presenterPose(t); return { eye: [p.x * .5, 1.7, 8.2], tgt: [p.x, 1.3, p.z - 1], fov: .9 }; } });
      else {
        const w = sg.w, dir = w.slot.x >= 0 ? 1 : -1;
        shots.push({ t0: sg.t0 - .3, t1: sg.t1 - .3, fn: u => ({ eye: [w.slot.x + dir * (2.9 - u * .4), w.slot.h + .8, 3.0], tgt: [w.slot.x + .5 * (sg.pos[0] - w.slot.x), w.slot.h + 1.35, -.6], fov: .85 }) });
      }
    });
    const tr = tl.trophy, win = W[W.length - 1];
    shots.push({ t0: tr.t0 - .3, t1: tr.t1 + 1.0, fn: u => ({ eye: [1.4 - u * .6, 1.5, 3.6], tgt: [0, 2.7, -1.5], fov: .9 }) });
    shots.push({
      t0: tr.t1 + 1.0, t1: 1e9, fn: (u, t) => {
        const a = .5 - clamp((t - tr.t1 - 1) / 4.6, 0, 1) * 1.0;
        return { eye: [Math.sin(a) * 9.5, 2.6, Math.cos(a) * 9.5 - 1.5], tgt: [0, 1.8, -1.5], fov: .85 };
      }
    });
    return shots;
  }
  function camera(t) {
    const shots = S.shots; let pick = shots[0];
    for (const sh of shots) if (t >= sh.t0 && sh.t0 >= pick.t0) pick = sh;
    const u = clamp((t - pick.t0) / Math.max(.01, Math.min(pick.t1 - pick.t0, 12)), 0, 1);
    return pick.fn(u, t);
  }

  /* ---------------- particles ---------------- */
  function burst(x, y, z, n, kind) {
    const gold = [[1, .85, .3], [1, .6, .1], [1, .95, .7]];
    for (let i = 0; i < n; i++) {
      const col = kind === 'gold' ? gold[i % 3] : [.4 + Math.random() * .6, .4 + Math.random() * .6, .4 + Math.random() * .6];
      const sp = kind === 'rain' ? 1.5 : 6;
      S.parts.push({
        x: x + (Math.random() - .5) * (kind === 'rain' ? 10 : .6), y, z: z + (Math.random() - .5) * (kind === 'rain' ? 6 : .6),
        vx: (Math.random() - .5) * sp, vy: kind === 'rain' ? -1 - Math.random() * 2 : 3 + Math.random() * sp, vz: (Math.random() - .5) * sp,
        life: kind === 'rain' ? 4 : 1.8 + Math.random(), max: 3, col, size: .12 + Math.random() * .1, flutter: Math.random() * 6
      });
    }
  }
  function stepParts(dt) {
    for (const q of S.parts) {
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      q.vy -= 5 * dt; q.vx += Math.sin(S.t * 5 + q.flutter) * dt * .8; q.vy = Math.max(q.vy, -3);
      if (q.y < .03) { q.y = .03; q.vy = 0; q.vx *= .8; q.vz *= .8; }
      q.life -= dt;
    }
    S.parts = S.parts.filter(q => q.life > 0).slice(-700);
  }

  /* ---------------- events (sound + particles); skipped when the person taps Skip ---------------- */
  function buildEvents(tl) {
    const ev = [];
    for (const w of tl.W) {
      ev.push({ t: w.arr0 + .2, fn: () => Sound.rev() });
      ev.push({ t: w.p0 + .6, fn: () => { burst(w.roof[0], w.roofY + .5, w.roof[2], 90, 'conf'); Sound.beep(520, .25, 'triangle', .22, 500); } });
      ev.push({ t: w.medalT, fn: () => { const c = charPose(w, w.medalT); burst(w.T[0], w.T[1] + 1.5, w.T[2] + .2, 40, 'gold'); Sound.beep(880, .5, 'sine', .25, 400); Sound.beep(1320, .6, 'sine', .15, 300); } });
    }
    const tr = tl.trophy;
    ev.push({
      t: tr.t1, fn: () => {
        burst(0, 9, -1.5, 260, 'rain'); burst(0, 2.8, -1.5, 80, 'gold');
        [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => Sound.beep(f, .5, 'triangle', .25, 0), i * 130));
      }
    });
    for (let k = 0; k < 8; k++) ev.push({ t: tr.t1 + .8 + k * .55, fn: () => { burst((Math.random() - .5) * 8, 9, -1.5, 60, 'rain'); burst((Math.random() - .5) * 6, 4 + Math.random() * 3, -4, 30, 'gold'); Sound.beep(300 + Math.random() * 500, .2, 'square', .08, -150); } });
    return ev.sort((a, b) => a.t - b.t).map(e => ({ ...e, done: false }));
  }

  /* ---------------- captions ---------------- */
  function captionAt(t) {
    const tl = S.tl;
    for (const w of tl.W) {
      if (t >= w.p0 - .3 && t < w.p0 + 2.9) return { w, big: COL[w.place].label, who: w.name };
      if (t >= w.awardT0 && t < w.awardT1 + .3) return { w, big: COL[w.place].ord.toUpperCase() + ' · MEDAL', who: w.name };
    }
    if (t >= tl.trophy.t0 - .3) { const win = tl.W[tl.W.length - 1]; return { w: win, big: 'CHAMPION', who: win.name }; }
    return null;
  }

  /* ---------------- drawing ---------------- */
  function drawPerson(P, base, p) {
    const bob = p.bob || 0, hip = M.mul(base, M.trs([0, .92 + bob, 0], 0, p.lean || 0, 0));
    R.draw(P.torso, hip);
    R.draw(P.armL, M.mul(hip, M.trs([.27, .52, 0], 0, p.aL[0], p.aL[1])));
    R.draw(P.armR, M.mul(hip, M.trs([-.27, .52, 0], 0, p.aR[0], p.aR[1])));
    R.draw(P.legL, M.mul(base, M.trs([.11, .92 + bob, 0], 0, p.lL || 0, 0)));
    R.draw(P.legR, M.mul(base, M.trs([-.11, .92 + bob, 0], 0, p.lR || 0, 0)));
  }

  function trophyPos(t) {
    const tl = S.tl, win = tl.W[tl.W.length - 1], pr = presenterPose(tl.trophy.t0), tr = tl.trophy;
    const c = Math.cos(pr.yaw), s = Math.sin(pr.yaw);
    const rel = [-.27, 1.0, .5];
    const hand = [pr.x + rel[0] * c + rel[2] * s, rel[1], pr.z - rel[0] * s + rel[2] * c];
    if (t < tr.t0) { const p = presenterPose(t); const cc = Math.cos(p.yaw), ss = Math.sin(p.yaw); return [p.x + rel[0] * cc + rel[2] * ss, rel[1], p.z - rel[0] * ss + rel[2] * cc]; }
    const dest = [win.T[0], win.T[1] + 2.05, win.T[2]];
    if (t < tr.t1) { const k = seg(t, tr.t0, tr.t1); return [lerp(hand[0], dest[0], k), lerp(hand[1], dest[1], ease(k)) + Math.sin(PI * k) * 1.1, lerp(hand[2], dest[2], k)]; }
    return [dest[0], dest[1] + Math.abs(Math.sin(t * 6)) * .04, dest[2]];
  }

  function render(dt) {
    const t = S.t, A = getAssets(), st = getStage();
    const c = camera(t), W = R.canvas.width, H = R.canvas.height;
    const vp = M.mul(M.persp(c.fov, W / H, .1, 300), M.look(c.eye, c.tgt));
    gl.viewport(0, 0, W, H); gl.clearColor(.02, .025, .045, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    R.begin(vp, c.eye, ENV);

    const cars = S.tl.W.map(w => [w, carPose(w, t)]).filter(x => x[1]);
    for (const [w, cp] of cars) drawCar(R, w.racer.model, { ...cp, mirror: true });
    R.blend(true, false, .9); R.draw(room.floor); R.blend(false);
    R.draw(st.solid);
    R.draw(st.glow);

    for (const w of S.tl.W) {
      const cp = charPose(w, t); w._cp = cp;
      if (!cp) continue;
      drawPerson(w.person, M.trs([cp.x, cp.y, cp.z], cp.yaw), cp);
      if (cp.medal) {                                              // medal on the chest, swinging a little
        const mb = M.trs([cp.x, cp.y + .92 + .33 + (cp.bob || 0), cp.z], cp.yaw);
        R.draw(A.ribbon, M.mul(mb, M.trs([0, .1, .145], 0, 0, 0)));
        R.draw(A.medal[w.place], M.mul(mb, M.trs([0, .12, .16 + Math.sin(t * 3) * .01], 0, PI / 2, 0, [1.6, 1.6, 1.6])));
      }
    }
    // presenter, tray of medals and trophy
    const pp = presenterPose(t);
    if (pp.vis) {
      drawPerson(S.tl.presenter, M.trs([pp.x, 0, pp.z], pp.yaw), pp);
      const base = M.trs([pp.x, 0, pp.z], pp.yaw);
      {
        const ext = pp.ext || 0;
        R.draw(A.cushion, M.mul(base, M.trs([.27, 1.06 + ext * .12, .46 + ext * .1])));
        S.tl.W.forEach((w, i) => { if (t < w.medalT) R.draw(A.medal[w.place], M.mul(base, M.trs([.27 + (i - 1) * .13, 1.1 + ext * .12, .46 + ext * .1], 0, 0, 0, [.8, .8, .8]))); });
      }
    }
    if (pp.vis) {
      const tp = trophyPos(t);
      R.draw(A.trophy, M.trs(tp, t >= S.tl.trophy.t1 ? t * 1.4 : 0, 0, 0, [1.35, 1.35, 1.35]));
    }

    for (const [w, cp] of cars) drawCar(R, w.racer.model, cp);
    R.blend(true, true); gl.depthMask(false);
    for (const [w, cp] of cars) R.draw(w.racer.model.glow, M.trs([cp.pos[0], 0, cp.pos[2]], cp.h));
    R.draw(st.beams);
    gl.depthMask(true); R.blend(false);

    const pts = [];
    for (const q of S.parts) pts.push(q.x, q.y, q.z, q.col[0], q.col[1], q.col[2], clamp(q.life * .8, 0, 1), q.size);
    R.particles(pts, gl.POINTS, true);
    overlay(vp, c);
  }

  /* ---------------- 2D overlay: name tags, numbers, captions, cinematic bars ---------------- */
  function overlay(vp, c) {
    const w = fxc.width = innerWidth, h = fxc.height = innerHeight, t = S.t;
    const P = (x, y, z) => {
      const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
      if (cw <= .2) return null;
      return [((vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) / cw * .5 + .5) * w, (.5 - (vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) / cw * .5) * h, cw];
    };
    const font = (px, wt = 800) => `${wt} ${Math.round(px)}px system-ui,-apple-system,Segoe UI,sans-serif`;
    fx.textAlign = 'center'; fx.textBaseline = 'middle';

    // big rank numbers on the podium blocks
    for (const p of [1, 2, 3]) {
      if (!S.tl.W.some(x => x.place === p) || t < S.tl.W[0].p0 - 1) continue;
      const q = P(SLOT[p].x, SLOT[p].h * .5, -.47); if (!q) continue;
      const px = SLOT[p].h * .6 * h / (2 * q[2] * Math.tan(c.fov / 2));
      fx.font = font(px, 900); fx.lineWidth = Math.max(2, px * .06); fx.strokeStyle = '#0008'; fx.fillStyle = COL[p].css;
      fx.strokeText(String(p), q[0], q[1]); fx.fillText(String(p), q[0], q[1]);
    }
    // user name tags above every driver
    for (const wn of S.tl.W) {
      const cp = wn._cp; if (!cp || t < wn.p0 + .7) continue;
      const q = P(cp.x, cp.y + 2.25, cp.z); if (!q) continue;
      const px = clamp(.34 * h / (2 * q[2] * Math.tan(c.fov / 2)) * 2.2, 13, 30);
      const label = String(wn.name).toUpperCase().slice(0, 18);
      fx.font = font(px, 800);
      const tw = fx.measureText(label).width, bw = tw + px * 1.9, bh = px * 1.55, bx = q[0] - bw / 2, by = q[1] - bh;
      fx.fillStyle = '#0b1020dd'; fx.beginPath(); fx.roundRect ? fx.roundRect(bx, by, bw, bh, bh / 2) : fx.rect(bx, by, bw, bh); fx.fill();
      fx.lineWidth = 2; fx.strokeStyle = COL[wn.place].css; fx.stroke();
      fx.fillStyle = COL[wn.place].css; fx.beginPath(); fx.arc(bx + bh * .55, by + bh / 2, bh * .32, 0, 7); fx.fill();
      fx.fillStyle = '#0b1020'; fx.font = font(px * .8, 900); fx.fillText(String(wn.place), bx + bh * .55, by + bh / 2 + 1);
      fx.fillStyle = '#fff'; fx.font = font(px, 800); fx.textAlign = 'left'; fx.fillText(label, bx + bh * 1.05, by + bh / 2 + 1); fx.textAlign = 'center';
    }
    // cinematic bars, lower third and fade in
    const bar = h * .075 * ease(t / .8);
    fx.fillStyle = '#000'; fx.fillRect(0, 0, w, bar); fx.fillRect(0, h - bar, w, bar);
    const cap = captionAt(t);
    if (cap) {
      const col = COL[cap.w.place].css, bh = Math.min(70, h * .11), by = h - bar - bh - 14, bw = Math.min(w - 24, 440), bx = (w - bw) / 2;
      fx.fillStyle = '#0b1020d0'; fx.fillRect(bx, by, bw, bh); fx.fillStyle = col; fx.fillRect(bx, by, 6, bh);
      fx.textAlign = 'left'; fx.fillStyle = col; fx.font = font(bh * .27, 800); fx.fillText(cap.big, bx + 20, by + bh * .32);
      fx.fillStyle = '#fff'; fx.font = font(bh * .4, 900); fx.fillText(String(cap.who).slice(0, 22), bx + 20, by + bh * .70); fx.textAlign = 'center';
    }
    if (t < .8) { fx.fillStyle = `rgba(0,0,0,${1 - t / .8})`; fx.fillRect(0, 0, w, h); }
    const el = $('podiumContinue'); if (el) el.hidden = t < S.tl.trophy.t1 + 1.2;
  }

  /* ---------------- public API ---------------- */
  // list: [{name, racer}] best first. done() runs when the person taps Continue (or on any error).
  function start(list, done) {
    try {
      if (S) end(true);
      const tl = makeTimeline(list);
      S = { t: 0, tl, done, parts: [], shots: null, events: null, skipped: false };
      S.shots = buildShots(tl); S.events = buildEvents(tl);
      state = 'podium';
      for (const id of ['hud', 'touch', 'cluster', 'pause', 'results']) { const e = $(id); if (e) e.hidden = true; }
      $('podiumSkip').hidden = false; $('podiumContinue').hidden = true;
      Sound.engine(900, 0);
    } catch (e) {
      console.error('Podium failed, showing results instead:', e);
      S = null; done && done();
    }
  }

  function frame(dt) {
    if (!S) return;
    try {
      const end = S.tl.END;
      S.t = Math.min(end, S.t + dt);
      for (const e of S.events) if (!e.done && S.t >= e.t) { e.done = true; if (!S.skipped) e.fn(); }
      stepParts(dt);
      render(dt);
    } catch (e) {
      console.error('Podium render error:', e);
      end(false);
    }
  }

  function skip() {
    if (!S) return;
    S.skipped = true;
    S.t = S.tl.END - .01;
    S.parts = [];
    burst(0, 9, -1.5, 160, 'rain');
    $('podiumSkip').hidden = true;
  }

  function end(silent) {
    if (!S) return;
    const s = S; S = null;
    for (const w of s.tl.W) freePerson(w.person);
    freePerson(s.tl.presenter);
    $('podiumSkip').hidden = true; $('podiumContinue').hidden = true;
    fxc.width = fxc.width;
    if (!silent && s.done) s.done();
  }

  return { start, frame, skip, end, active: () => !!S, _timeline: makeTimeline };
})();
