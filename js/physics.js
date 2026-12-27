'use strict';
// =====================================================
// APEX VELOCITY - VEHICLE DYNAMICS (Phase 2)
//
// A two-axle ("bicycle") model integrated in the car's own frame:
//   u = forward speed, v = sideways speed (left is positive), r = yaw rate (left is positive)
// Forces come from two tyres (front / rear axle):
//   * lateral force from a slip angle curve that peaks and then falls off, so a car that is pushed past the
//     limit really slides, and a car that is sliding has less grip than a car at the limit
//   * longitudinal force (engine, brakes, handbrake) shares the same grip budget (friction circle)
//   * axle load changes with acceleration / braking (weight transfer), downforce and cornering load
//   * grip is multiplied by the surface (asphalt, wet, dirt, grass, snow)
// Nothing here touches the DOM or WebGL, so it is unit-tested in Node (see tests/physics-test.js).
//
// Honest limits: it is a 2-axle model, not four independent tyres, and no engine/gearbox simulation.
// Engine power and torque are derived from each car's Top Speed / Acceleration stats so garage numbers
// and upgrades keep their meaning.
// =====================================================
const Phys = (() => {
  const G = 9.81, RHO = 1.2, PI = Math.PI;
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

  /* ---------- surfaces: grip multiplier, rolling resistance, effect colours ---------- */
  const SURF = {
    asphalt: { name: 'Asphalt', mu: 1.00, rr: .013, dust: null },
    wet:     { name: 'Wet asphalt', mu: .70, rr: .016, dust: null },
    dirt:    { name: 'Dirt', mu: .62, rr: .050, dust: [.62, .50, .34] },
    sand:    { name: 'Sand', mu: .55, rr: .075, dust: [.80, .66, .42] },
    grass:   { name: 'Grass', mu: .46, rr: .075, dust: [.36, .52, .25] },
    snow:    { name: 'Snow', mu: .38, rr: .060, dust: [.92, .95, 1.0] }
  };

  /* ---------- per-car definitions (every car has its own handling) ----------
     mass kg | wheelbase m | front = share of weight on the front axle | cgH = centre of gravity height m
     yawK = radius of gyration / wheelbase | layout RWD/AWD/FWD (awdFront = power share to the front axle)
     cdA = drag area (arcade-scaled) | clA = downforce area | aeroF = share of downforce on the front axle
     brakeG = peak braking demand in g | bias = front brake share | lock = steering lock in degrees
     steerRate = how fast the wheels turn rad/s | mu = peak tyre grip | alphaPeak = slip angle at peak grip (rad)
     relax = tyre relaxation length m | rollBal = share of roll stiffness on the front (higher = more understeer)
     susp = suspension stiffness (higher = less body motion) | hb = how much rear grip the handbrake removes */
  const DEF = {
    bavaria:   { mass: 1450, wb: 2.72, front: .52, cgH: .50, yawK: .47, layout: 'RWD', cdA: 1.05, clA: 1.5, aeroF: .45, brakeG: 1.30, bias: .62, lock: 32, steerRate: 3.4, mu: 2.20, alphaPeak: .150, relax: .60, rollBal: .52, susp: 1.00, hb: .55 },
    kurogane:  { mass: 1560, wb: 2.74, front: .54, cgH: .52, yawK: .48, layout: 'AWD', awdFront: .40, cdA: 1.10, clA: 1.8, aeroF: .46, brakeG: 1.35, bias: .63, lock: 30, steerRate: 3.2, mu: 2.40, alphaPeak: .140, relax: .62, rollBal: .56, susp: 1.15, hb: .50 },
    stallion:  { mass: 1700, wb: 2.85, front: .55, cgH: .55, yawK: .50, layout: 'RWD', cdA: 1.25, clA: 1.0, aeroF: .40, brakeG: 1.15, bias: .60, lock: 31, steerRate: 2.9, mu: 2.10, alphaPeak: .160, relax: .70, rollBal: .50, susp: .70, hb: .60 },
    marinelli: { mass: 1150, wb: 2.55, front: .44, cgH: .43, yawK: .43, layout: 'RWD', cdA: .95, clA: 1.6, aeroF: .42, brakeG: 1.40, bias: .58, lock: 34, steerRate: 4.6, mu: 2.50, alphaPeak: .130, relax: .50, rollBal: .47, susp: 1.30, hb: .55 },
    veloce:    { mass: 1380, wb: 2.78, front: .47, cgH: .46, yawK: .46, layout: 'RWD', cdA: .90, clA: 2.7, aeroF: .44, brakeG: 1.40, bias: .60, lock: 28, steerRate: 3.6, mu: 2.30, alphaPeak: .140, relax: .58, rollBal: .50, susp: 1.40, hb: .52 },
    aquila:    { mass: 1320, wb: 2.70, front: .46, cgH: .44, yawK: .45, layout: 'AWD', awdFront: .35, cdA: .85, clA: 3.1, aeroF: .45, brakeG: 1.45, bias: .60, lock: 28, steerRate: 3.8, mu: 2.50, alphaPeak: .130, relax: .55, rollBal: .50, susp: 1.50, hb: .50 }
  };

  // Build the full physical description of a car from its definition + its (upgraded) garage stats
  function config(spec, stats, opt = {}) {
    const d = DEF[spec.id] || DEF.bavaria, c = { id: spec.id, d };
    c.m = d.mass; c.L = d.wb;
    c.b = d.front * d.wb;                 // CG -> rear axle
    c.a = d.wb - c.b;                     // CG -> front axle
    c.Iz = d.mass * Math.pow(d.yawK * d.wb, 2);
    c.vmax = stats.top / 3.6;
    c.rr0 = .013;
    // drive: launch force from the Acceleration stat, wheel power so that drag + rolling resistance balance exactly at Top Speed
    c.Fmax = d.mass * stats.acc;
    c.P = c.vmax * (.5 * RHO * d.cdA * c.vmax * c.vmax + c.rr0 * d.mass * G);
    c.powerKw = c.P / 1000; c.crossover = c.P / c.Fmax;
    c.mu = d.mu * (stats.grip / spec.grip);                 // the "Tire Grip" upgrade lives in stats.grip
    c.lock = d.lock * PI / 180 * (stats.steer / spec.steer);
    c.B = 1.6 / d.alphaPeak;
    c.brakeMax = d.mass * G * 2 * d.brakeG;
    c.compound = d.susp >= 1.3 ? 'Track' : d.layout === 'AWD' ? 'All-season' : 'Sport';
    c.driveShare = d.layout === 'RWD' ? 0 : d.layout === 'FWD' ? 1 : d.awdFront;
    c.layout = d.layout; c.awdFront = d.awdFront == null ? .4 : d.awdFront;
    c.wheelR = .34;
    return c;
  }

  function create() {
    return {
      u: 0, v: 0, r: 0,
      delta: 0, steerS: 0, thr: 0, brk: 0, hb: 0,
      aF: 0, aR: 0,                       // filtered tyre slip angles
      ax: 0, ay: 0,                       // body accelerations (m/s^2), used for weight transfer
      pitch: 0, pv: 0, roll: 0, rvv: 0, heave: 0, hv: 0,
      spinF: 0, spinR: 0, wearF: 0, wearR: 0, distance: 0, road: 0,
      tel: {}                             // telemetry, rewritten every step
    };
  }

  /* One step. input: {throttle, brake, steer (right = +1), handbrake (0..1), boost (bool)}
     opt: {assist 0..1, touch bool, surf (SURF entry), wet 0..1, rollStyle 'arcade'|'real', nitro bool}
     returns nothing; state `s` is updated; use s.tel for what happened. */
  function step(s, c, inp, opt, dt) {
    const d = c.d, level = opt.assist ?? .7, A = opt.stability === false ? 0 : level, surf = opt.surf || SURF.asphalt;
    const m = c.m, a = c.a, b = c.b, L = c.L;
    const au = Math.abs(s.u), sgn = s.u >= 0 ? 1 : -1;

    /* ----- driver inputs, smoothed ----- */
    s.thr += (inp.throttle - s.thr) * Math.min(1, dt * (inp.throttle > s.thr ? 7 : 12));
    s.brk += (inp.brake - s.brk) * Math.min(1, dt * 10);
    s.hb += ((inp.handbrake || 0) - s.hb) * Math.min(1, dt * ((inp.handbrake || 0) > s.hb ? 14 : 5));
    // digital steering: ease toward the key, return to centre faster than turn-in
    const turnIn = opt.touch ? 4.2 : 5.2, back = opt.touch ? 6.5 : 8;
    const want = inp.steer, rate = (Math.abs(want) > Math.abs(s.steerS) && want * s.steerS >= 0) ? turnIn : back;
    s.steerS += clamp(want - s.steerS, -rate * dt, rate * dt);

    /* ----- steering angle: speed-sensitive lock, slew-limited, plus counter-steer assist ----- */
    const lockNow = c.lock / (1 + Math.pow(au / 42, 2));
    let dCmd = -s.steerS * lockNow;                                   // left-positive
    const beta = au > 4 ? Math.atan2(s.v, au) * sgn : 0;              // body slip angle (left-positive velocity direction)
    let dAssist = 0;
    if (A > 0 && au > 6) {
      dAssist = clamp(A * .95 * beta * sgn, -.34, .34) * clamp((au - 6) / 10, 0, 1);
      if (opt.touch) dAssist *= 1.15;
    }
    const dTarget = clamp(dCmd + dAssist, -c.lock * 1.25, c.lock * 1.25);
    const maxD = d.steerRate * (opt.touch ? 1.1 : 1) * dt * (1 + au / 40);
    s.delta += clamp(dTarget - s.delta, -maxD, maxD);
    const del = s.delta, cd = Math.cos(del), sd = Math.sin(del);

    /* ----- axle loads: static + aero + longitudinal & lateral transfer ----- */
    const Fdn = .5 * RHO * d.clA * s.u * s.u;
    const W = m * G;
    let FzF = W * d.front + Fdn * d.aeroF - s.ax * m * d.cgH / L;
    let FzR = W * (1 - d.front) + Fdn * (1 - d.aeroF) + s.ax * m * d.cgH / L;
    const FzF0 = W * d.front, FzR0 = W * (1 - d.front);
    FzF = Math.max(FzF, .15 * FzF0); FzR = Math.max(FzR, .15 * FzR0);
    const lt = Math.min(1, Math.abs(s.ay) / (2 * G));                  // lateral load transfer severity
    const hb = s.hb;
    const gripF = clamp(1 - .10 * lt * (d.rollBal / .5), .5, 1) * (1 - .05 * (FzF / FzF0 - 1));
    const gripR = clamp(1 - .10 * lt * ((1 - d.rollBal) / .5), .5, 1) * (1 - .05 * (FzR / FzR0 - 1)) * (1 - d.hb * hb);
    // Spatial road profile in metres. Compression changes available normal force.
    s.distance += au * dt;
    const rough = surf.dust ? .026 : .002;
    const road = rough * (Math.sin(s.distance * .82) + .5 * Math.sin(s.distance * 2.1))
      + (opt.kerb ? .046 + .014 * Math.sin(s.distance * 5) : 0);
    s.road = road;
    const load = clamp(1 + (road + s.heave - .012) * d.susp * 3 + s.hv * .18, .65, 1.32);
    const wet = opt.wet ?? (surf === SURF.wet ? 1 : 0);
    const waterLoss = c.compound === 'Track' ? .24 : c.compound === 'Sport' ? .16 : .09;
    const mu = c.mu * surf.mu * (1 - wet * waterLoss * clamp(au / 65, 0, 1)) * load;
    const muF = mu * gripF * (1 - .25 * s.wearF), muR = mu * gripR * (1 - .25 * s.wearR);
    const capF = muF * FzF, capR = muR * FzR;

    /* ----- longitudinal demand ----- */
    const boostF = inp.boost ? m * 14 : 0, boostP = inp.boost ? 1.8 : 1;
    let drive = 0;
    const reverse = s.u < .6 && s.brk > .05 && s.thr < .05;
    if (reverse) {
      drive = s.u > -14 ? -.4 * c.Fmax * s.brk : 0;
      s.tel.gear='R'; s.tel.rpm=1100+au*320; s.tel.wheelTorque=drive*c.wheelR;
    }
    else {
      // Automatic gearing keeps the engine in its torque band.
      const ratio = au / (c.vmax / Math.pow(1.38,5));
      const gear = opt.manualGear || clamp(1 + Math.floor(Math.log(Math.max(1,ratio)) / Math.log(1.38)), 1, 6);
      const wheelRPM=7400*ratio/Math.pow(1.38,gear-1);
      const rpm=clamp(wheelRPM,1100,7400);
      const torque = c.Fmax * c.wheelR * (1 - .14 * Math.pow((rpm-5500)/4500,2));
      s.tel.gear = gear; s.tel.rpm = rpm; s.tel.wheelTorque = torque;
      drive = s.thr * Math.min(torque / c.wheelR + boostF, c.P * boostP / Math.max(s.u, 1)) * (s.u < 0 ? .5 : 1);
    }
    if(opt.manualGear&&!reverse){
      const relative=au/(c.vmax/1.38**(6-opt.manualGear));
      const bog=clamp(relative*2+.9/opt.manualGear,.18,1);
      drive*=opt.shifting?0:bog*clamp((1.035-relative)*32,0,1);
      if(s.u>2&&s.thr<.04&&!opt.shifting)drive-=m*.92*relative;
    }
    // traction control (assist): hold wheel force just under what the driven tyres can transmit
    const share = c.driveShare;
    const driven = Math.min(share ? capF / share : Infinity, share < 1 ? capR / (1-share) : Infinity);
    if (level && opt.tc !== false && drive > 0) drive = Math.min(drive, driven * (.99 - .06 * level));
    // drift assist: past ~25 degrees of slide the throttle is feathered automatically, so a held-down key keeps the angle instead of spinning
    const betaAbs = Math.abs(au > 4 ? Math.atan2(s.v, au) : 0);
    if (A > 0 && drive > 0 && betaAbs > .42) drive *= clamp(1 - A * (betaAbs - .42) / .30, .15, 1);
    let brakeF = 0, brakeR = 0;
    if (!reverse && s.brk > .01 && s.u > .3) {
      const tot = s.brk * c.brakeMax * (.35 + .65 * Math.min(1, s.u / 4));
      brakeF = tot * d.bias; brakeR = tot * (1 - d.bias);
      if (level && opt.abs !== false) { brakeF = Math.min(brakeF, capF * .97); brakeR = Math.min(brakeR, capR * .97); }        // ABS
    } else if (!reverse && s.brk > .01 && s.u < -.3) { brakeF = brakeR = s.brk * m * 6; }
    if (hb > .01 && au > .3) brakeR += hb * capR * .55;
    // split drive between the axles
    // Share is fixed by the differential.
    const dirU = sgn;
    let reqF = share * drive - dirU * brakeF, reqR = (1-share) * drive - dirU * brakeR;
    // friction circle: whatever longitudinal force is used is not available sideways
    let usageF = Math.abs(reqF) / capF, usageR = Math.abs(reqR) / capR, spinF = false, spinR = false, lockF = false, lockR = false;
    let FxF = reqF, FxR = reqR;
    if (usageF > 1) { FxF = Math.sign(reqF) * capF * .86; usageF = .86; (drive !== 0 && Math.sign(reqF) === dirU) ? spinF = true : lockF = true; }
    if (usageR > 1) { FxR = Math.sign(reqR) * capR * .86; usageR = .86; (drive !== 0 && Math.sign(reqR) === dirU && hb < .5) ? spinR = true : lockR = true; }
    if (hb > .6 && au > 3 && usageR > .5) lockR = true;
    const latF = Math.sqrt(Math.max(0, 1 - usageF * usageF)), latR = Math.sqrt(Math.max(0, 1 - usageR * usageR));

    /* ----- tyre slip angles (with relaxation so grip builds smoothly) ----- */
    const vF = s.v + a * s.r, vR = s.v - b * s.r;
    const vxw = s.u * cd + vF * sd, vyw = vF * cd - s.u * sd;
    const alF = Math.atan2(vyw, Math.max(Math.abs(vxw), 1.2)) * (vxw < 0 ? -1 : 1);
    const alR = Math.atan2(vR, Math.max(au, 1.2)) * sgn;
    const kRel = 1 - Math.exp(-Math.max(au, .6) * dt / d.relax);
    s.aF += (alF - s.aF) * kRel; s.aR += (alR - s.aR) * kRel;
    const tyre = al => Math.sin(1.55 * Math.atan(c.B * al));
    let FyF = -capF * latF * tyre(s.aF), FyR = -capR * latR * tyre(s.aR);

    /* ----- body forces ----- */
    const drag = .5 * RHO * d.cdA * s.u * Math.abs(s.u);
    const rr = surf.rr * m * G * clamp(s.u / 1.5, -1, 1);
    const FxBody = FxF * cd - FyF * sd + FxR - drag - rr;
    let FyBody = FyF * cd + FxF * sd + FyR;
    let Mz = a * (FyF * cd + FxF * sd) - b * FyR;
    // standstill / crawl: tyres cannot generate slip-based force at zero speed, so add friction-like damping
    const crawl = clamp(1 - au / 3.5, 0, 1);
    if (crawl > 0) { FyBody += -m * s.v * 6 * crawl; Mz += -c.Iz * s.r * 6 * crawl; }
    // assist: a spin catcher. Strong slides beyond ~40 degrees are damped so a drift can be held but not looped
    const spinAssist = A > 0 ? clamp((Math.abs(beta) - .62) / .40, 0, 1) : 0;
    if (spinAssist > 0) Mz += -c.Iz * s.r * 5 * A * spinAssist;
    Mz += -c.Iz * s.r * .35;                                          // mild yaw damping (aero, suspension)
    // assist: yaw-rate limiter. A car cannot turn its velocity faster than the tyres allow, so a yaw rate far beyond that
    // is a spin, not a drift. The excess is damped; drift-sized rotation (up to ~1.6x the grip-limited rate) is left alone.
    if (A > 0 && au > 6) {
      const rMax = 1.6 * mu * G * (1 + Fdn / W) / au, ex = Math.abs(s.r) - rMax;
      if (ex > 0) Mz += -Math.sign(s.r) * c.Iz * (A * 22) * ex;
    }

    const axW = FxBody / m, ayW = FyBody / m;
    s.u += (axW + s.v * s.r) * dt;
    s.v += (ayW - s.u * s.r) * dt;
    s.r += (Mz / c.Iz) * dt;
    if (au < .15 && s.thr < .02 && s.brk < .02 && hb < .02 && Math.abs(s.v) < .3) { s.u *= Math.max(0, 1 - 6 * dt); s.v *= Math.max(0, 1 - 6 * dt); s.r *= Math.max(0, 1 - 6 * dt); }

    // body accelerations used next step for weight transfer (smoothed so it cannot oscillate)
    s.ax += (axW - s.ax) * Math.min(1, dt * 9);
    s.ay += (ayW - s.ay) * Math.min(1, dt * 9);

    /* ----- suspension: pitch / roll / heave springs driven by the real accelerations ----- */
    const K = 95 * d.susp, Cd = 2 * .5 * Math.sqrt(K);                // omega^2 = K, damping ratio .5
    const pitchT = clamp(-s.ax / G * .045 / d.susp * 1.0, -.09, .09);   // braking -> nose down (positive pitch)
    const ayRight = -s.ay;                                            // lateral accel toward the car's right
    const rollGain = .060 / d.susp;
    const rollT = clamp((opt.rollStyle === 'real' ? -1 : 1) * ayRight / G * rollGain, -.13, .13);
    const heaveT = -road + (.012 + .000028 * Math.max(0, au * au * d.clA / 4) / d.susp) + clamp(-s.ax / G * .01, -.01, .01);
    s.pv += ((pitchT - s.pitch) * K - s.pv * Cd) * dt; s.pitch += s.pv * dt;
    s.rvv += ((rollT - s.roll) * K - s.rvv * Cd) * dt; s.roll += s.rvv * dt;
    s.hv += ((heaveT - s.heave) * K * 1.4 - s.hv * Cd * 1.2) * dt; s.heave = clamp(s.heave + s.hv * dt, -.09, .115);

    /* ----- wheels: front spins with the road, driven rear spins faster under wheelspin, locks under the handbrake ----- */
    const wF = s.u / c.wheelR;
    let wR = wF;
    if (spinR) wR += 55 * sgn; if (spinR && c.layout === 'FWD') wR = wF;
    if (lockR || hb > .5) wR *= Math.max(0, 1 - hb * 1.0) * (lockR && hb <= .5 ? .15 : 1);
    let wFr = wF + (spinF ? 55 * sgn : 0); if (lockF) wFr *= .15;
    s.spinF += wFr * dt; s.spinR += wR * dt;

    /* ----- telemetry (for effects, HUD, Handling Lab, tests) ----- */
    const T = s.tel;
    T.speed = s.u; T.beta = beta; T.alphaF = s.aF; T.alphaR = s.aR; T.delta = del;
    T.gripF = clamp(Math.hypot(FyF, FxF) / Math.max(capF, 1), 0, 1.2); T.gripR = clamp(Math.hypot(FyR, FxR) / Math.max(capR, 1), 0, 1.2);
    T.slipF = Math.max(0, Math.abs(s.aF) / d.alphaPeak - 1);          // 0 = inside the limit, >0 sliding
    T.slipR = Math.max(0, Math.abs(s.aR) / d.alphaPeak - 1);
    T.spinR = spinR; T.spinF = spinF; T.lockR = lockR; T.lockF = lockF;
    T.latG = s.ay / G; T.lonG = s.ax / G; T.yawRate = s.r; T.FzF = FzF; T.FzR = FzR;
    T.surf = surf.name; T.mu = mu;
    const wear = dt * Math.min(1, au / 25) * (c.compound === 'Track' ? .003 : .002);
    s.wearF = Math.min(1,s.wearF + wear * Math.min(2,T.slipF + Number(spinF || lockF)));
    s.wearR = Math.min(1,s.wearR + wear * Math.min(2,T.slipR + Number(spinR || lockR)));
    T.condition = 1 - Math.max(s.wearF,s.wearR);
    T.drifting = (Math.abs(beta) > .17 && au > 9) || (T.slipR > .35 && au > 9);
    T.skid = Math.max(T.drifting ? Math.min(1.5, Math.abs(beta) * 2.2) : 0, T.slipR * .7, T.slipF * .5, spinR ? .8 : 0, lockR && au > 8 ? 1 : 0, lockF && au > 8 ? .8 : 0);
    T.drive = drive; T.power = Math.max(0, drive * s.u) / 1000;
  }

  /* Airborne / flight: no tyre forces. The car keeps its speed, yaw follows the steering, sideways speed bleeds off. */
  function stepAir(s, c, inp, opt, dt) {
    const au = Math.abs(s.u);
    s.steerS += clamp(inp.steer - s.steerS, -6 * dt, 6 * dt);
    const rT = -s.steerS * (opt.flight ? 1.05 : .5) * clamp(au / 14, 0, 1);
    s.r += (rT - s.r) * Math.min(1, dt * 4);
    s.v *= Math.exp(-1.6 * dt);
    s.u -= (.5 * RHO * c.d.cdA * s.u * Math.abs(s.u) / c.m) * dt * (opt.flight ? .35 : 1);
    if (opt.flight && inp.throttle > 0 && s.u < c.vmax + 8) s.u += inp.throttle * c.Fmax / c.m * .5 * dt;       // flight thrust
    s.delta += (-s.steerS * .3 - s.delta) * Math.min(1, dt * 8);
    s.ax *= Math.exp(-4 * dt); s.ay *= Math.exp(-4 * dt);
    s.aF *= Math.exp(-6 * dt); s.aR *= Math.exp(-6 * dt);
    s.spinF += s.u / c.wheelR * dt; s.spinR = s.spinF;
    s.tel.drifting = false; s.tel.skid = 0;
  }

  // world-frame helpers (heading h: forward = (sin h, cos h), left = (cos h, -sin h))
  function worldVel(s, h) { const sn = Math.sin(h), cs = Math.cos(h); return [s.u * sn + s.v * cs, s.u * cs - s.v * sn]; }
  function setWorldVel(s, h, vx, vz) { const sn = Math.sin(h), cs = Math.cos(h); s.u = vx * sn + vz * cs; s.v = vx * cs - vz * sn; }

  return { step, stepAir, create, config, worldVel, setWorldVel, SURF, DEF, G };
})();
if (typeof module !== 'undefined') module.exports = Phys;
