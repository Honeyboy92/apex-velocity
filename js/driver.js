'use strict';
// =====================================================
// APEX VELOCITY - DRIVER CHARACTER (v8)
// A rigged human built from smooth lofted meshes (proper vertex normals, so it is shaded smoothly):
// torso, neck, head with face and hair, 2-joint arms with gloved hands, 2-joint legs with boots.
// Uses globals from gl.js (Mesh, M, V, clamp, lerp).
//
// Driver.build(opts)            -> parts
// Driver.draw(R, parts, base, pose)
// Driver.hand(base, pose, side) -> world position of a hand (side +1 = left, -1 = right)
// Driver.idle(t, seed)          -> relaxed standing pose
// Driver.free(gl, parts)
// pose: { lean, bob, turn, aL:[swing,spread], aR, eL, eR (elbow bend), tL, tR (forearm twist, + folds inward), lL, lR (leg swing), kL, kR (knee bend), headY, headX }
// =====================================================
const Driver = (() => {
  const TAU = Math.PI * 2, PI = Math.PI;
  const dk = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  /* ---------- smooth loft: stack of ellipse rings, angle 0 = +x, PI/2 = +z (front) ---------- */
  function loft(m, rings, seg, col, mat = 0) {
    const R = rings.map(r => ({ cx: 0, cz: 0, ...r, rx: Math.max(r.rx, .0006), rz: Math.max(r.rz, .0006) }));
    const P = (k, i) => { const r = R[k], t = (i % seg) / seg * TAU; return [r.cx + Math.cos(t) * r.rx, r.y, r.cz + Math.sin(t) * r.rz]; };
    const Nrm = (k, i) => {
      const k0 = Math.max(0, k - 1), k1 = Math.min(R.length - 1, k + 1);
      const a = P(k, i + 1), b = P(k, i - 1 + seg), up = P(k1, i), dn = P(k0, i);
      const t1 = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], t2 = [up[0] - dn[0], up[1] - dn[1], up[2] - dn[2]];
      let n = V.cross(t1, t2); const len = Math.hypot(n[0], n[1], n[2]);
      const p = P(k, i), r = R[k], o = [p[0] - r.cx, 0, p[2] - r.cz];
      if (len < 1e-9) return [0, k === 0 ? -1 : 1, 0];
      n = [n[0] / len, n[1] / len, n[2] / len];
      return (n[0] * o[0] + n[1] * o[1] + n[2] * o[2]) < 0 ? [-n[0], -n[1], -n[2]] : n;
    };
    const C = typeof col === 'function' ? col : () => col;
    for (let k = 0; k < R.length - 1; k++) for (let i = 0; i < seg; i++) {
      const c = C(k, (i + .5) / seg * TAU, R[k].y);
      const A = [P(k, i), Nrm(k, i)], B = [P(k, i + 1), Nrm(k, i + 1)], D = [P(k + 1, i + 1), Nrm(k + 1, i + 1)], E = [P(k + 1, i), Nrm(k + 1, i)];
      for (const q of [A, B, D, A, D, E]) m.v(q[0], q[1], c, mat);
    }
  }
  function ell(m, x, y, z, rx, ry, rz, col, mat = 0, nl = 7, seg = 12) {
    const rings = [];
    for (let j = 0; j <= nl; j++) { const th = -PI / 2 + PI * j / nl; rings.push({ y: y + ry * Math.sin(th), rx: rx * Math.cos(th), rz: rz * Math.cos(th), cx: x, cz: z }); }
    loft(m, rings, seg, col, mat);
  }
  const mkmesh = fn => { const m = new Mesh(); fn(m); return m; };

  /* ---------- body parts ---------- */
  function buildTorso(o) {
    const f = o.female;
    const sh = f ? .186 : .205, wa = f ? .132 : .15, hp = f ? .19 : .18;
    const rings = [
      { y: -.10, rx: hp * .92, rz: .105 }, { y: -.04, rx: hp, rz: .116 }, { y: .06, rx: hp * .93, rz: .108 },
      { y: .16, rx: wa, rz: .100 }, { y: .28, rx: f ? .15 : .17, rz: .112 }, { y: .40, rx: sh * .96, rz: .122, cz: .004 },
      { y: .49, rx: sh, rz: .118 }, { y: .55, rx: sh * .88, rz: .100 }, { y: .60, rx: .085, rz: .068 },
      { y: .625, rx: .058, rz: .053 }, { y: .68, rx: .052, rz: .05 }
    ];
    const suit = o.suit, acc = o.accent, belt = [.07, .07, .09];
    const col = (k, t, y) => {
      const front = Math.sin(t), side = Math.abs(Math.cos(t));
      if (k >= 9) return o.skin;                                          // neck
      if (k === 8) return acc;                                            // collar
      if (o.formal) {                                                     // jacket
        if (k === 7 && front > .55) return acc;
        return suit;
      }
      if (k === 3) return belt;                                           // belt
      if (front > .45 && Math.abs(Math.cos(t)) < .09 && k >= 1) return acc;   // centre zip stripe
      if (side > .82 && k >= 2 && k <= 6) return mix(suit, acc, .65);   // side panels
      if (k === 0 || k === 1) return dk(suit, .85);
      return suit;
    };
    const m = mkmesh(m => {
      loft(m, rings, 18, col);
      if (o.formal) {                                                     // shirt, tie and lapels
        m.box(0, .46, .121, .11, .30, .012, [.95, .95, .97]);
        m.box(0, .50, .13, .034, .24, .012, [.78, .08, .12]);
        m.box(-.07, .47, .124, .045, .32, .012, dk(suit, 1.15), 0, .22); m.box(.07, .47, .124, .045, .32, .012, dk(suit, 1.15), 0, -.22);
        m.box(0, .625, .06, .125, .02, .075, [.95, .95, .97]);
      } else {
        m.box(.075, .405, .124, .085, .045, .01, acc);                    // chest patches
        m.box(-.075, .405, .124, .06, .03, .01, [.95, .95, .98]);
        m.box(0, .38, -.12, .20, .12, .01, acc);                          // back logo
        m.box(0, .075, .108, .05, .035, .012, [.8, .8, .85], 5);          // belt buckle
      }
    });
    return m;
  }

  function buildHead(o) {
    const skin = o.skin, hair = o.hair;
    const rings = [
      { y: .005, rx: .028, rz: .045, cz: .06 }, { y: .03, rx: .062, rz: .08, cz: .045 }, { y: .07, rx: .082, rz: .095, cz: .035 },
      { y: .115, rx: .090, rz: .105, cz: .02 }, { y: .16, rx: .089, rz: .105, cz: .012 }, { y: .205, rx: .080, rz: .098 },
      { y: .24, rx: .058, rz: .08, cz: -.01 }, { y: .255, rx: .028, rz: .05, cz: -.012 }, { y: .262, rx: .004, rz: .01, cz: -.012 }
    ];
    const cheeks = [.95, .70, .64].map((v, i) => skin[i] * (i ? .97 : 1));
    return mkmesh(m => {
      loft(m, rings, 20, (k, t) => (k >= 1 && k <= 3 && Math.sin(t) > .55 && Math.abs(Math.cos(t)) > .45) ? mix(skin, [.86, .5, .46], .22) : skin);
      // eyes, brows, nose, mouth, ears
      for (const s of [-1, 1]) {
        ell(m, s * .037, .118, .121, .0175, .0115, .008, [.96, .96, .98], 0, 4, 8);
        ell(m, s * .037, .118, .127, .0085, .0085, .005, o.eye || [.20, .13, .08], 0, 4, 8);
        ell(m, s * .037, .118, .1305, .0036, .0036, .002, [.02, .02, .03], 0, 3, 6);
        m.box(s * .038, .146 + (s > 0 ? 0 : 0), .119, .042, .0075, .012, dk(hair, .8));
        ell(m,s*.036,.121,.134,.0018,.0019,.0016,[1,1,1],2,3,5);
        ell(m,s*.046,.098,.114,.025,.005,.006,dk(skin,.89),0,4,10);
        ell(m,s*.094,.109,.005,.008,.018,.013,dk(skin,.68),0,5,10);
        ell(m, s * .092, .105, .0, .008, .026, .018, mix(skin, [.8, .45, .4], .12), 0, 4, 8);
      }
      ell(m, 0, .088, .133, .012, .024, .017, dk(skin, .94), 0, 5, 8);
      ell(m, 0, .072, .146, .013, .011, .011, dk(skin, .92), 0, 4, 8);
      ell(m, 0, .043, .126, .027, .0085, .009, [.64, .30, .32], 0, 4, 10);
      for (const s of [-1, 1]) ell(m, s * .025, .048, .122, .009, .005, .007, [.62, .30, .32], 0, 3, 6);   // mouth corners: a relaxed smile
      if (o.mustache) m.box(0, .056, .132, .06, .012, .014, hair);
      // hair: a shell around the cranium; the front band is painted as skin so a forehead shows
      const hs = o.hairStyle | 0;
      if (hs !== 3) {
        const hr = [
          { y: .118, rx: .0935, rz: .108, cz: .017 }, { y: .16, rx: .094, rz: .109, cz: .01 }, { y: .205, rx: .086, rz: .103 },
          { y: .24, rx: .064, rz: .086, cz: -.01 }, { y: .256, rx: .033, rz: .056, cz: -.012 }, { y: .266, rx: .006, rz: .012, cz: -.012 }
        ];
        loft(m, hr, 20, (k, t) => (Math.sin(t) > .5 && k < 2 + (hs === 1 ? 0 : 1)) ? skin : hair);
        if (hs === 1) { ell(m, 0, .238, .045, .075, .032, .062, hair, 0, 5, 10); ell(m, .03, .225, .085, .045, .02, .03, hair, 0, 4, 8); }   // quiff
        if (hs === 2) {                                                                                                      // ponytail
          ell(m, 0, .185, -.115, .034, .04, .036, hair, 0, 4, 8);
          ell(m, 0, .12, -.15, .04, .08, .036, hair, 0, 5, 8);
          ell(m, 0, .045, -.145, .03, .06, .028, hair, 0, 5, 8);
          ell(m, 0, .185, -.108, .036, .012, .038, o.accent, 0, 3, 8);
        }
      }
    });
  }

  function buildArm(o) {              // RIGHT arm, hangs along -y from the shoulder, outer side is -x
    const suit = o.suit, acc = o.accent, glove = o.glove || dk(o.suit, .5), bare = !!o.formal;
    const up = mkmesh(m => {
      loft(m, [{ y: .045, rx: .05, rz: .048 }, { y: .02, rx: .064, rz: .06 }, { y: -.02, rx: .06, rz: .057 }, { y: -.11, rx: .052, rz: .05 }, { y: -.22, rx: .045, rz: .044 }, { y: -.30, rx: .042, rz: .041 }],
        14, (k, t) => (!o.formal && Math.cos(t) < -.86 && k >= 1) ? acc : o.suit);
    });
    const fore = mkmesh(m => {
      loft(m, [{ y: 0, rx: .042, rz: .041 }, { y: -.08, rx: .041, rz: .039 }, { y: -.17, rx: .035, rz: .034 }, { y: -.20, rx: .038, rz: .037 }, { y: -.215, rx: .037, rz: .036 }, { y: -.27, rx: .031, rz: .030 }],
        14, (k, t) => k >= 3 ? (bare ? [.96, .96, .98] : glove) : ((!o.formal && Math.cos(t) < -.86) ? acc : o.suit));
      const hc = bare ? o.skin : glove;
      ell(m, 0, -.315, .004, .034, .045, .019, hc, 0, 5, 10);              // palm
      ell(m, 0, -.358, .012, .03, .031, .0145, hc, 0, 5, 10);              // fingers
      ell(m, .033, -.30, .016, .0105, .026, .0105, hc, 0, 4, 8);           // thumb
    });
    return { up: up.build(gl), fore: fore.build(gl) };
  }

  function buildLeg(o) {              // RIGHT leg
    const suit = o.pants || o.suit, boot = o.boot || [.06, .06, .08], acc = o.accent;
    const thigh = mkmesh(m => {
      loft(m, [{ y: .03, rx: .075, rz: .075 }, { y: 0, rx: .092, rz: .092 }, { y: -.10, rx: .089, rz: .09 }, { y: -.25, rx: .073, rz: .072 }, { y: -.40, rx: .058, rz: .058 }, { y: -.44, rx: .054, rz: .055 }],
        14, (k, t) => (!o.formal && k >= 3 && Math.sin(t) > .55) ? dk(suit, .72) : (o.formal ? suit : suit));
    });
    const shin = mkmesh(m => {
      loft(m, [{ y: 0, rx: .054, rz: .055 }, { y: -.06, rx: .056, rz: .058, cz: -.004 }, { y: -.12, rx: .057, rz: .062, cz: -.009 }, { y: -.26, rx: .043, rz: .046 }, { y: -.36, rx: .036, rz: .038 }, { y: -.43, rx: .037, rz: .039 }],
        14, (k, t) => k >= 4 ? boot : suit);
      loft(m, [{ y: -.30, rx: .047, rz: .05 }, { y: -.34, rx: .049, rz: .052 }, { y: -.44, rx: .047, rz: .05 }], 14, boot);   // boot shaft
      ell(m, 0, -.465, .045, .043, .032, .09, boot, 0, 5, 12);
      ell(m, 0, -.472, .115, .04, .026, .05, boot, 0, 4, 10);
      m.box(0, -.495, .065, .088, .016, .27, [.12, .12, .14]);
      m.box(0, -.45, .01, .098, .012, .02, acc);
    });
    return { thigh: thigh.build(gl), shin: shin.build(gl) };
  }

  function buildHelmet(o) {
    const sh = o.helmet || [.9, .1, .12];
    const m = mkmesh(m => {
      loft(m, [{ y: -.095, rx: .11, rz: .13 }, { y: -.045, rx: .135, rz: .155 }, { y: .03, rx: .145, rz: .168 }, { y: .10, rx: .138, rz: .158 }, { y: .16, rx: .11, rz: .128 }, { y: .205, rx: .062, rz: .078 }, { y: .222, rx: .012, rz: .02 }],
        22, (k, t) => (Math.abs(Math.cos(t)) < .07 && k >= 2) ? [1, 1, 1] : sh, 5);
      ell(m, 0, .04, .105, .103, .047, .075, [.05, .07, .14], 3, 5, 14);      // visor
      for(const k of [-1,1]){
        m.cylX(k*.141,.043,.014,.035,.012,[.22,.24,.27],5,16);
        m.cylX(k*.149,.043,.014,.018,.012,[.05,.06,.07],0,12);
        for(let j=0;j<3;j++)m.box(k*(.038+j*.017),.138,.115-j*.006,.01,.023,.026,[.05,.05,.05]);
      }
      for(let i=-2;i<=2;i++)m.box(i*.012,-.075,.17,.007,.025,.008,[.18,.19,.2],5);
      m.box(0, -.075, .15, .08, .035, .04, [.1, .1, .12]);                     // chin vent
    });
    return m.build(gl);
  }

  /* ---------- public API ---------- */
  function build(o) {
    o = Object.assign({ suit: [.8, .1, .1], accent: [1, 1, 1], skin: [.9, .72, .6], hair: [.1, .08, .07], hairStyle: 0 }, o);
    const glove=mkmesh(m=>{
      ell(m,0,0,0,.046,.059,.043,o.suit,0,6,12);
      for(let i=0;i<4;i++)ell(m,-.021,(i-1.5)*.022,.024,.036,.012,.017,o.accent,0,4,8);
      ell(m,-.033,.029,-.01,.022,.03,.024,o.accent);
      m.box(.006,0,-.042,.04,.014,.005,o.accent);
    }).build(gl);
    return { o, glove, torso: buildTorso(o).build(gl), head: buildHead(o).build(gl), arm: buildArm(o), leg: buildLeg(o), helmet: o.noHelmet ? null : buildHelmet(o) };
  }
  function free(gl_, P) {
    if (!P) return;
    const kill = x => { if (x && x.buf) { gl_.deleteBuffer(x.buf); gl_.deleteVertexArray(x.vao); } };
    kill(P.glove); kill(P.torso); kill(P.head); kill(P.arm.up); kill(P.arm.fore); kill(P.leg.thigh); kill(P.leg.shin); kill(P.helmet);
  }

  // Resolve a pose into the full joint set (adds natural elbow / knee bends when they are not given)
  function joints(p) {
    const aL = p.aL || [0, .1], aR = p.aR || [0, -.1];
    return {
      lean: p.lean || 0, bob: p.bob || 0, turn: p.turn || 0, headY: p.headY || 0, headX: p.headX || 0,
      aL, aR,
      eL: p.eL !== undefined ? p.eL : .16 + Math.max(0, -aL[0]) * .5,
      eR: p.eR !== undefined ? p.eR : .16 + Math.max(0, -aR[0]) * .5,
      tL: p.tL || 0, tR: p.tR || 0,
      lL: p.lL || 0, lR: p.lR || 0,
      kL: p.kL !== undefined ? p.kL : .06 + Math.max(0, p.lL || 0) * 1.1,
      kR: p.kR !== undefined ? p.kR : .06 + Math.max(0, p.lR || 0) * 1.1
    };
  }
  const HIP = .93, SH = [.235, .53, 0];
  function frames(base, p) {
    const j = joints(p);
    const hip = M.mul(base, M.trs([0, HIP + j.bob, 0], j.turn, j.lean, 0));
    const f = { j, hip };
    for (const s of [1, -1]) {                          // +1 = left (+x), -1 = right (-x)
      const a = s > 0 ? j.aL : j.aR, e = s > 0 ? j.eL : j.eR;
      f[s > 0 ? 'shL' : 'shR'] = M.mul(hip, M.trs([s * SH[0], SH[1], 0], 0, a[0], a[1]));
      const tw = (s > 0 ? -1 : 1) * (s > 0 ? j.tL : j.tR);          // forearm twist: positive = elbow folds toward the body
      f[s > 0 ? 'elL' : 'elR'] = M.mul(M.mul(f[s > 0 ? 'shL' : 'shR'], M.trs([0, -.30, 0], tw, 0, 0)), M.trs([0, 0, 0], 0, -e, 0));
      const sw = s > 0 ? j.lL : j.lR, k = s > 0 ? j.kL : j.kR;
      f[s > 0 ? 'hpL' : 'hpR'] = M.mul(base, M.trs([s * .095, HIP + j.bob, 0], 0, sw, 0));
      f[s > 0 ? 'knL' : 'knR'] = M.mul(f[s > 0 ? 'hpL' : 'hpR'], M.trs([0, -.44, 0], 0, k, 0));
    }
    f.neck = M.mul(hip, M.trs([0, .645, .006], j.headY, j.headX, 0, [.93, .93, .93]));
    return f;
  }

  function draw(R, P, base, pose) {
    const f = frames(base, pose || {});
    R.draw(P.torso, f.hip);
    R.draw(P.head, f.neck);
    const mir = [-1, 1, 1];
    R.draw(P.arm.up, f.shR); R.draw(P.arm.fore, f.elR);
    R.draw(P.arm.up, M.mul(f.shL, M.trs([0, 0, 0], 0, 0, 0, mir))); R.draw(P.arm.fore, M.mul(f.elL, M.trs([0, 0, 0], 0, 0, 0, mir)));
    R.draw(P.leg.thigh, f.hpR); R.draw(P.leg.shin, f.knR);
    R.draw(P.leg.thigh, M.mul(f.hpL, M.trs([0, 0, 0], 0, 0, 0, mir))); R.draw(P.leg.shin, M.mul(f.knL, M.trs([0, 0, 0], 0, 0, 0, mir)));
    return f;
  }

  // world position of a hand (palm centre)
  function hand(base, pose, side) {
    const f = frames(base, pose || {});
    const m = M.mul(side > 0 ? f.elL : f.elR, M.trs([0, -.33, .01]));
    return [m[12], m[13], m[14]];
  }
  function helmetMatrix(base, pose, side) {           // helmet held in a hand
    const f = frames(base, pose || {});
    return M.mul(M.mul(side > 0 ? f.elL : f.elR, M.trs([0, -.40, .09], 0, 0, 0)), M.trs([0, 0, 0], 0, -.1, 0, [1, 1, 1]));
  }
  function drawHelmet(R, P, m) { if (P.helmet) R.draw(P.helmet, m); }

  // Relaxed standing pose: breathing, slow weight shift, looking around. Left hand holds a helmet.
  function idle(t, seed = 0) {
    const s = seed * 1.7;
    return {
      bob: Math.sin(t * 1.5 + s) * .004 - .004, lean: .02 + Math.sin(t * .8 + s) * .01, turn: Math.sin(t * .5 + s) * .05,
      headY: Math.sin(t * .6 + s) * .38, headX: Math.sin(t * .9 + s) * .05 + .02,
      aL: [.10 + Math.sin(t * 1.5 + s) * .015, .13], eL: .22,                         // hanging, holding the helmet
      aR: [.10, -.65 + Math.sin(t * .7 + s) * .02], eR: 1.4, tR: 1.2,                // right hand on the hip (elbow out)
      lL: .03, lR: -.02, kL: .05, kR: .09
    };
  }

  // A two-link reach solve keeps knuckles on the rim while the torso moves.
  function drive(R,P,base,cab,st,first){
    const angle=(st.steer||0)*1.52, lean=clamp(-(st.ax||0)*.004+(st.hit||0)*.15,-.09,.16);
    const shift=clamp(-(st.ay||0)*.002,-.05,.05);
    const rim=M.trs([.38,.9,.325],0,-.28,angle);
    const draw=(part,m)=>R.draw(part,M.mul(base,m));
    draw(first?cab.dash:cab.inner,M.id());
    draw(cab.wheel,rim);
    if(!first){
      draw(P.torso,M.trs([.38+shift,.432,-.25],0,lean-.115,0,[.89,1,.95]));
      draw(P.helmet,M.trs([.38+shift,1.117,-.31+lean*.65],-angle*.19,lean,shift,[.88,.91,.9]));
    }
    const segment=(part,a,b,len)=>{
      const d=V.sub(b,a),l=Math.hypot(...d),y=V.norm(V.sub(a,b));
      const x=V.norm(V.cross(y,[0,0,1])),z=V.cross(x,y);
      draw(part,new Float32Array([...x,0,...y.map(v=>v*l/len),0,...z,0,...a,1]));
    };
    for(const k of [-1,1]){
      const hand=[0,1,2].map(i=>rim[i]*k*.184+rim[4+i]*.025+rim[12+i]);
      const sh=[.38+shift+k*.199,.949,-.305+lean*.53];
      const dir=V.norm(V.sub(hand,sh)),down=[k*.46,-1,0];
      const perpendicular=V.norm(V.sub(down,dir.map(x=>x*V.dot(dir,down))));
      const bend=Math.sqrt(Math.max(.001,.345**2-V.dot(V.sub(hand,sh),V.sub(hand,sh))*.25));
      const elbow=V.lerp(sh,hand,.5).map((x,i)=>x+perpendicular[i]*bend);
      if(!first)segment(P.arm.up,sh,elbow,.30);
      segment(P.arm.fore,elbow,hand,.34);
      draw(P.glove,M.mul(rim,M.trs([k*.184,.025,-.012],0,0,0,[k,1,1])));
      if(!first){
        const knee=[.38+k*.115,.54,.17];
        segment(P.leg.thigh,[.38+k*.09,.44,-.23],knee,.42);
        segment(P.leg.shin,knee,[.38+k*.13,.23,.52],.44);
      }
    }
  }
  return { drive, build, free, draw, hand, helmetMatrix, drawHelmet, idle, frames, HIP };
})();
