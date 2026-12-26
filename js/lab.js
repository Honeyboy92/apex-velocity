'use strict';
// =====================================================
// APEX VELOCITY - HANDLING LAB (Phase 2)
// A flat test arena for comparing cars and surfaces with the new tyre physics:
//   * drag strip with a marker every 100 m (acceleration and braking tests)
//   * skidpad (50 m radius circle) for cornering and drifting
//   * five surface patches: wet asphalt, dirt, sand, grass, snow
// The panel measures 0-100 / 0-200 km/h, braking distance, peak lateral g and drift angle live.
// Uses game.js globals: race, startRace, leaveRace, CARS, Save, Phys, SURF_CUR, keys, Mesh, M, gl.
// =====================================================
const Lab = (() => {
  let idx = 0, mesh = null, panel = null, hudT = 0, T = null;
  const PATCH = [   // kind, x0, z0, x1, z1, colour
    ['wet', 120, 0, 200, 80, [.03, .04, .075]], ['dirt', 120, 100, 200, 180, [.60, .45, .26]], ['sand', 120, 200, 200, 280, [.66, .52, .30]],
    ['grass', 120, 300, 200, 380, [.06, .14, .07]], ['snow', 120, 400, 200, 480, [.90, .93, .97]]
  ];
  const START = [0, -30], SKID = [-150, 350, 50];

  function build() {
    if (mesh) return mesh;
    const g = new Mesh(), pa = new Mesh(), ln = new Mesh(), W = [.9, .9, .92];
    g.quad([-1400, -.02, -1400], [-1400, -.02, 1400], [1400, -.02, 1400], [1400, -.02, -1400], [.075, .078, .09], 4);
    for (const [, x0, z0, x1, z1, col] of PATCH) pa.quad([x0, .01, z0], [x0, .01, z1], [x1, .01, z1], [x1, .01, z0], col, 0);
    const line = (x0, z0, x1, z1, w = .25) => { const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = -dz / l * w / 2, nz = dx / l * w / 2; ln.quad([x0 - nx, .02, z0 - nz], [x0 + nx, .02, z0 + nz], [x1 + nx, .02, z1 + nz], [x1 - nx, .02, z1 - nz], W, 0); };
    line(-14, 0, 14, 0, .6);                                                 // start line
    for (let k = 1; k <= 10; k++) line(-14, k * 100, 14, k * 100, .5);      // 100 m markers
    line(-14, 0, -14, 1000, .3); line(14, 0, 14, 1000, .3);
    for (let k = 0; k < 64; k++) { const a = k / 64 * 6.2832, b = (k + 1) / 64 * 6.2832; line(SKID[0] + Math.cos(a) * SKID[2], SKID[1] + Math.sin(a) * SKID[2], SKID[0] + Math.cos(b) * SKID[2], SKID[1] + Math.sin(b) * SKID[2], .4); }
    for (const [, x0, z0, x1, z1] of PATCH) { line(x0, z0, x1, z0, .3); line(x0, z1, x1, z1, .3); line(x0, z0, x0, z1, .3); line(x1, z0, x1, z1, .3); }
    mesh = { ground: g.build(gl), patches: pa.build(gl), lines: ln.build(gl) };
    return mesh;
  }

  // which surface is under the car? fills SURF_CUR (shared with the race code) and returns it
  function surfaceAt(x, z) {
    let kind = 'asphalt';
    for (const [k, x0, z0, x1, z1] of PATCH) if (x >= x0 && x <= x1 && z >= z0 && z <= z1) { kind = k; break; }
    const S = Phys.SURF[kind];
    SURF_CUR.name = S.name; SURF_CUR.mu = S.mu; SURF_CUR.rr = S.rr; SURF_CUR.dust = S.dust; SURF_CUR.key = kind === 'wet' ? 'road' : kind;
    return SURF_CUR;
  }
  function constrain(p) { const d = Math.hypot(p.x, p.z); if (d > 1300) { p.x *= 1300 / d; p.z *= 1300 / d; p.vf *= .5; } p.lat = 0; p.dist += p.vf * .01; }

  function reset(r, at) {
    const p = r.player, s = p.ph;
    const [x, z] = at || START;
    p.x = x; p.z = z; p.h = 0; p.y = 0; p.vf = 0; p.vl = 0; p.vy = 0;
    Object.assign(s, { u: 0, v: 0, r: 0, delta: 0, steerS: 0, thr: 0, brk: 0, hb: 0, aF: 0, aR: 0, ax: 0, ay: 0, pitch: 0, pv: 0, roll: 0, rvv: 0, heave: 0, hv: 0 });
    r.nitro = 1; r.flight = false; FX.marksClear();
    T = { acc: { st: -1, t0: 0, t100: null, t200: null }, brk: { on: false }, lat: 0, drift: { on: false, t: 0, max: 0, score: 0, last: null }, topKmh: 0 };
  }

  function onStart(r) { build(); reset(r); mount(r); }
  function onLeave() { if (panel) { panel.remove(); panel = null; } window.removeEventListener('keydown', onKey); }

  function onKey(e) {
    if (!race || race.mode !== 'lab') return;
    if (e.code === 'KeyT') reset(race);
    else if (e.code === 'BracketRight') cycle(1); else if (e.code === 'BracketLeft') cycle(-1);
  }
  function cycle(d) { idx = (idx + d + CARS.length) % CARS.length; leaveRace(); startRace('lab'); }
  function teleport(i) { const q = PATCH[i]; reset(race, [(q[1] + q[3]) / 2, q[2] + 10]); }
  function setAssist(v) { race.assistOverride = v; mount(race); }
  function setRoll(v) { Save.d.rollStyle = v; Save.store(); mount(race); }

  function step(r, dt) {
    const p = r.player, s = p.ph, t = s.tel, kmh = Math.abs(p.vf) * 3.6, gas = keys.KeyW || keys.ArrowUp || (isTouch && !touch.brake), brake = keys.KeyS || keys.ArrowDown || touch.brake;
    const a = T.acc;
    if (kmh < 1.5) { a.st = 0; }
    if (a.st === 0 && kmh > 3 && gas) { a.st = 1; a.t0 = r.t; a.t100 = null; a.t200 = null; }
    if (a.st === 1) { if (a.t100 == null && kmh >= 100) a.t100 = r.t - a.t0; if (a.t200 == null && kmh >= 200) a.t200 = r.t - a.t0; if (!gas && kmh < 90) a.st = 2; }
    T.topKmh = Math.max(T.topKmh, kmh);
    const b = T.brk;
    if (!b.on && brake && kmh >= 50) { b.on = true; b.v0 = kmh; b.x = p.x; b.z = p.z; b.t0 = r.t; }
    if (b.on) { if (kmh < 1.5) { b.on = false; b.dist = Math.hypot(p.x - b.x, p.z - b.z); b.time = r.t - b.t0; b.done = b.v0; } else if (!brake && kmh > b.v0 * .98) b.on = false; }
    T.lat = Math.max(T.lat, Math.abs(t.latG || 0));
    const d = T.drift;
    if (t.drifting && p.y < .2) { d.on = true; d.t += dt; d.max = Math.max(d.max, Math.abs(t.beta)); d.score += Math.abs(t.beta) * kmh * dt * .1; }
    else if (d.on) { d.on = false; if (d.t > .6) d.last = { t: d.t, max: d.max, score: d.score }; d.t = 0; d.max = 0; d.score = 0; }
    hudT -= dt; if (hudT <= 0) { hudT = .12; refresh(r); }
  }

  const f = (x, n = 2) => (x == null ? '–' : x.toFixed(n));
  function bar(v) { return '<i><b style="width:' + Math.round(Math.min(1, v) * 100) + '%;background:' + (v > .98 ? '#ef4444' : v > .85 ? '#f59e0b' : '#22d3ee') + '"></b></i>'; }
  function refresh(r) {
    if (!panel) return;
    const q = panel.querySelector('#labLive'), p = r.player, t = p.ph.tel, c = r.cfg, a = T.acc, b = T.brk, d = T.drift;
    if (!q) return;
    q.innerHTML =
      '<div class="lab-row"><span>Speed</span><b>' + Math.round(Math.abs(p.vf) * 3.6) + ' km/h</b></div>' +
      '<div class="lab-row"><span>Tyres</span><b>' + c.compound + ' · ' + Math.round(100*(t.condition??1)) + '%</b></div>' +
      '<div class="lab-row"><span>Surface</span><b>' + (t.surf || '') + ' · grip ×' + f(t.mu / (c.mu || 1), 2) + '</b></div>' +
      '<div class="lab-row"><span>Lateral / long. g</span><b>' + f(t.latG, 2) + ' / ' + f(t.lonG, 2) + '</b></div>' +
      '<div class="lab-row"><span>Slip angle (body)</span><b>' + f(Math.abs(t.beta || 0) * 57.3, 0) + '°</b></div>' +
      '<div class="lab-row"><span>Front tyres</span>' + bar(t.gripF || 0) + '</div><div class="lab-row"><span>Rear tyres</span>' + bar(t.gripR || 0) + '</div>' +
      '<div class="lab-row"><span>Axle load F / R</span><b>' + Math.round((t.FzF || 0) / 100) / 10 + ' / ' + Math.round((t.FzR || 0) / 100) / 10 + ' kN</b></div>' +
      '<div class="lab-sep">Measured</div>' +
      '<div class="lab-row"><span>0–100 km/h</span><b>' + (a.st === 1 && a.t100 == null ? f(r.t - a.t0) + ' …' : f(a.t100) + ' s') + '</b></div>' +
      '<div class="lab-row"><span>0–200 km/h</span><b>' + (a.st === 1 && a.t200 == null ? f(r.t - a.t0) + ' …' : f(a.t200) + ' s') + '</b></div>' +
      '<div class="lab-row"><span>Braking ' + (b.done ? Math.round(b.done) + '→0' : '') + '</span><b>' + (b.on ? 'braking…' : (b.dist != null ? f(b.dist, 1) + ' m · ' + f(b.time) + ' s' : '–')) + '</b></div>' +
      '<div class="lab-row"><span>Peak lateral g</span><b>' + f(T.lat) + ' g</b></div>' +
      '<div class="lab-row"><span>Top speed</span><b>' + Math.round(T.topKmh) + ' km/h</b></div>' +
      '<div class="lab-row"><span>Drift</span><b>' + (d.on ? f(d.max * 57.3, 0) + '° · ' + f(d.t, 1) + ' s' : d.last ? 'last ' + f(d.last.max * 57.3, 0) + '° · ' + f(d.last.t, 1) + ' s · ' + Math.round(d.last.score) + ' pts' : '–') + '</b></div>';
  }

  function mount(r) {
    if (panel) panel.remove();
    const c = r.cfg, spec = r.spec, A = r.assistOverride != null ? r.assistOverride : assistLevel(), roll = Save.d.rollStyle === 'real' ? 'real' : 'arcade';
    panel = document.createElement('div'); panel.id = 'labPanel'; panel.className = 'lab-panel';
    panel.innerHTML =
      '<div class="lab-head"><b>🧪 Handling Lab</b><button class="lab-x" id="labExit">✕ Exit</button></div>' +
      '<div class="lab-car"><button id="labPrev">‹</button><div><b>' + spec.name + '</b><small>' + Math.round(c.m) + ' kg · ' + c.layout + ' · ' + Math.round(c.powerKw) + ' kW · ' + Math.round(c.Fmax * c.wheelR) + ' Nm at the wheels</small></div><button id="labNext">›</button></div>' +
      '<div id="labLive"></div>' +
      '<div class="lab-sep">Surface (teleport)</div><div class="lab-chips">' +
      '<button id="lbAsph">Asphalt</button>' + PATCH.map((q, i) => '<button data-i="' + i + '" class="lbS">' + Phys.SURF[q[0]].name.replace(' asphalt', '') + '</button>').join('') + '</div>' +
      '<div class="lab-sep">Settings</div><div class="lab-chips">' +
      '<button class="lbA' + (A === 0 ? ' on' : '') + '" data-a="0">Assists off</button><button class="lbA' + (A > 0 && A < .8 ? ' on' : '') + '" data-a=".7">Assists 70%</button><button class="lbA' + (A >= .8 ? ' on' : '') + '" data-a=".95">Assists 95%</button>' +
      '<button class="lbR' + (roll === 'arcade' ? ' on' : '') + '" data-r="arcade">Lean into turns</button><button class="lbR' + (roll === 'real' ? ' on' : '') + '" data-r="real">Realistic roll</button></div>' +
      '<p class="lab-help">W/S gas·brake · A/D steer · Space handbrake · Shift nitro · T reset · [ ] change car</p>';
    document.body.appendChild(panel);
    panel.querySelector('#labExit').onclick = () => toLobby();
    panel.querySelector('#labPrev').onclick = () => cycle(-1); panel.querySelector('#labNext').onclick = () => cycle(1);
    panel.querySelector('#lbAsph').onclick = () => reset(race);
    panel.querySelectorAll('.lbS').forEach(b => b.onclick = () => teleport(+b.dataset.i));
    panel.querySelectorAll('.lbA').forEach(b => b.onclick = () => setAssist(+b.dataset.a));
    panel.querySelectorAll('.lbR').forEach(b => b.onclick = () => setRoll(b.dataset.r));
    window.removeEventListener('keydown', onKey); window.addEventListener('keydown', onKey);
    refresh(r);
  }

  return { build, onStart, onLeave, surfaceAt, constrain, step, car: () => CARS[idx], idx: () => idx, setIdx: i => { idx = i; }, get mesh() { return build(); }, hud: () => { } };
})();
