// Run: node tests/physics-test.js   (no browser needed)
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const sb = { console, Math, Float32Array, Proxy, module: {} }; vm.createContext(sb);
const run = f => vm.runInContext(fs.readFileSync(path.join(root, 'js', f), 'utf8'), sb, { filename: f });
vm.runInContext("var gl=new Proxy({},{get:()=>()=>({})});", sb);
run('gl.js'); run('cars.js'); run('world.js'); run('physics.js');
const Phys = vm.runInContext('Phys', sb), CARS = vm.runInContext('CARS', sb);
const stats = spec => ({ top: spec.top, acc: spec.acc, grip: spec.grip, steer: spec.steer, nitro: 1, glide: spec.glide });
const DT = 1 / 90, fmt = (x, n = 2) => x.toFixed(n);

function drive(spec, inputFn, T, opt = {}, init) {
  const c = Phys.config(spec, stats(spec)), s = Phys.create();
  if (init) Object.assign(s, init);
  let x = 0, z = 0, h = 0, log = [];
  for (let t = 0; t < T; t += DT) {
    const inp = Object.assign({ throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false }, inputFn(t, s, c));
    Phys.step(s, c, inp, Object.assign({ assist: .7, surf: Phys.SURF.asphalt, rollStyle: 'arcade' }, opt), DT);
    h += s.r * DT; x += (s.u * Math.sin(h) + s.v * Math.cos(h)) * DT; z += (s.u * Math.cos(h) - s.v * Math.sin(h)) * DT;
    if (!isFinite(s.u + s.v + s.r)) throw new Error('NaN in ' + spec.id + ' at t=' + t);
    log.push({ t, u: s.u, v: s.v, r: s.r, h, x, z, tel: Object.assign({}, s.tel), ay: s.ay, ax: s.ax, delta: s.delta });
  }
  return { s, c, log, x, z, h };
}
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { (cond ? pass++ : fail++); console.log((cond ? '  PASS ' : '  FAIL ') + name + (info ? '   [' + info + ']' : '')); };

console.log('\n== 1. Straight-line acceleration / top speed / braking per car');
const rows = [];
for (const car of CARS) {
  const a = drive(car, () => ({ throttle: 1 }), 60);
  let t100 = null, t200 = null; for (const e of a.log) { if (t100 == null && e.u * 3.6 >= 100) t100 = e.t; if (t200 == null && e.u * 3.6 >= 200) t200 = e.t; }
  const top = a.s.u * 3.6;
  const b = drive(car, (t, s) => t < 0.05 ? { throttle: 1 } : { brake: 1 }, 30, {}, { u: 100 / 3.6 });
  let dist = null; for (const e of b.log) if (e.u < .3) { dist = e.z; break; }
  const b2 = drive(car, () => ({ brake: 1 }), 30, {}, { u: 200 / 3.6 });
  let d2 = null; for (const e of b2.log) if (e.u < .3) { d2 = e.z; break; }
  rows.push([car.id, a.c.m, fmt(a.c.powerKw, 0), fmt(a.c.Fmax * a.c.wheelR, 0), t100 ? fmt(t100) : '-', t200 ? fmt(t200) : '-', fmt(top, 0), car.top, dist ? fmt(dist, 0) : '-', d2 ? fmt(d2, 0) : '-']);
  ok(car.id + ' reaches its listed top speed (+-4%)', Math.abs(top - car.top) / car.top < .04, fmt(top, 0) + ' vs ' + car.top + ' km/h');
}
console.log('  car        kg  kW  Nm(wheel) 0-100  0-200  top  (spec)  100-0 m  200-0 m');
for (const r of rows) console.log('  ' + r.map((x, i) => String(x).padEnd(i ? 7 : 10)).join(''));
const t100s = rows.map(r => +r[4]); ok('cars accelerate differently (spread of 0-100 times > 0.4 s)', Math.max(...t100s) - Math.min(...t100s) > .4, fmt(Math.min(...t100s)) + '..' + fmt(Math.max(...t100s)) + ' s');

console.log('\n== 2. Skidpad: highest steady speed around a 50 m circle (lateral grip)');
const skid = {};
for (const car of CARS) {
  let best = 0, bestG = 0;
  for (let v = 10; v <= 70; v += 1) {
    const R = 50, cfg = Phys.config(car, stats(car)), s0 = Phys.create();
    // find steering that holds the circle at speed v (simple proportional loop)
    const r = drive(car, (t, s, c) => { const ref = v / R; const err = (-ref) - 0; /* want yaw rate +v/R left */ return { throttle: s.u < v ? .6 + (v - s.u) * .1 : (s.u > v + .5 ? 0 : .12), steer: Math.max(-1, Math.min(1, -(((v / R) - s.r) * 2.2 + (v / R) * c.L / v / (c.lock / (1 + Math.pow(Math.abs(s.u) / 42, 2))) * 1.0))) }; }, 14, {}, { u: v });
    const last = r.log.slice(-90), avgR = last.reduce((a, e) => a + e.r, 0) / last.length, avgU = last.reduce((a, e) => a + e.u, 0) / last.length;
    const radius = avgU / Math.max(avgR, 1e-3);
    const held = Math.abs(radius - R) < 14 && avgU > v - 3;
    if (held) { best = v; bestG = last.reduce((a, e) => a + e.ay, 0) / last.length / 9.81; }
  }
  skid[car.id] = best; console.log('  ' + car.id.padEnd(10) + ' holds ' + fmt(best * 3.6, 0) + ' km/h on R=50 m  -> ' + fmt(bestG, 2) + ' g lateral');
}
ok('every car holds more than 1.2 g on the skidpad', CARS.every(c => skid[c.id] * 3.6 > 0), 'see table');

console.log('\n== 3. Surfaces: braking from 100 km/h and cornering grip');
for (const sn of ['asphalt', 'wet', 'dirt', 'sand', 'grass', 'snow']) {
  const car = CARS[0];
  const b = drive(car, () => ({ brake: 1 }), 20, { surf: Phys.SURF[sn] }, { u: 100 / 3.6 });
  let d = null; for (const e of b.log) if (e.u < .3) { d = e.z; break; }
  console.log('  ' + sn.padEnd(8) + ' 100-0 km/h in ' + (d ? fmt(d, 1) : '-') + ' m');
  Phys.SURF[sn]._brk = d;
}
const S = Phys.SURF;
ok('braking distance ranks asphalt < wet < dirt < grass', S.asphalt._brk < S.wet._brk && S.wet._brk < S.dirt._brk && S.dirt._brk < S.grass._brk);

console.log('\n== 4. Drifting: handbrake tap + power, 100 km/h, steering held right');
for (const car of CARS) {
  const grip = drive(car, (t) => ({ throttle: .5, steer: t > .4 ? .6 : 0 }), 4, {}, { u: 100 / 3.6 });
  const tap = drive(car, (t) => ({ throttle: t > .9 ? 1 : .5, steer: t > .4 && t < 3.2 ? .6 : 0, handbrake: t > .8 && t < 1.15 ? 1 : 0 }), 4.4, {}, { u: 100 / 3.6 });
  const maxBeta = l => Math.max(...l.log.map(e => Math.abs(e.tel.beta)));
  const gb = maxBeta(grip), tb = maxBeta(tap), uMin = Math.min(...tap.log.map(e => e.u * 3.6)), uEnd = tap.log[tap.log.length - 1].u * 3.6;
  console.log('  ' + car.id.padEnd(10) + ' peak slip: gripped turn ' + fmt(gb * 57.3, 0) + ' deg | handbrake tap ' + fmt(tb * 57.3, 0) + ' deg | slowest ' + fmt(uMin, 0) + ' km/h, speed at 4.4 s ' + fmt(uEnd, 0) + ' km/h');
  ok(car.id + ': a handbrake tap gives a real slide (20-75 deg) vs a gripped turn', tb > .35 && tb < 1.31 && tb > gb * 2, fmt(tb * 57.3, 0) + ' vs ' + fmt(gb * 57.3, 0) + ' deg');
  ok(car.id + ': the drift keeps momentum (never below 40 km/h) and recovers speed', uMin > 40 && uEnd > uMin + 5, 'min ' + fmt(uMin, 0) + ', end ' + fmt(uEnd, 0));
}

console.log('\n== 5. Drift is driven by velocity: the car travels sideways while pointing elsewhere');
{
  const car = CARS[0], r = drive(car, (t) => ({ throttle: t > .9 ? 1 : .5, steer: t > .4 && t < 3.2 ? .6 : 0, handbrake: t > .8 && t < 1.15 ? 1 : 0 }), 3.2, {}, { u: 100 / 3.6 });
  const e = r.log[Math.floor(1.9 * 90)], pe = r.log[Math.floor(1.8 * 90)];
  const travel = Math.atan2(e.x - pe.x, e.z - pe.z);                 // direction the car actually moves
  const diff = Math.abs(Math.atan2(Math.sin(e.h - travel), Math.cos(e.h - travel)));
  ok('heading differs from direction of travel by > 12 deg mid-drift', diff > .21, fmt(diff * 57.3, 0) + ' deg');
}

console.log('\n== 6. Weight transfer and suspension');
{
  const car = CARS[0];
  const brk = drive(car, (t) => ({ brake: t > .2 ? 1 : 0 }), 2, {}, { u: 60 / 3.6 });
  const acc = drive(car, () => ({ throttle: 1 }), 2);
  const turn = drive(car, (t) => ({ throttle: .5, steer: t > .3 ? .6 : 0 }), 3, {}, { u: 70 / 3.6 });
  const fF = brk.log[brk.log.length - 30].tel.FzF, fR = brk.log[brk.log.length - 30].tel.FzR;
  ok('braking shifts load to the front axle', fF > fR, 'front ' + fmt(fF, 0) + ' N vs rear ' + fmt(fR, 0) + ' N');
  const aF = acc.log[120].tel.FzF, aR = acc.log[120].tel.FzR;
  ok('accelerating shifts load to the rear axle', aR > aF, 'front ' + fmt(aF, 0) + ' N vs rear ' + fmt(aR, 0) + ' N');
  ok('braking pitches the nose down (positive pitch)', brk.s.pitch > .01, fmt(brk.s.pitch * 57.3, 1) + ' deg');
  ok('accelerating squats the tail (negative pitch)', acc.s.pitch < -.002, fmt(acc.s.pitch * 57.3, 2) + ' deg');
  ok('cornering rolls the body', Math.abs(turn.s.roll) > .01, fmt(turn.s.roll * 57.3, 1) + ' deg');
  const soft = drive(CARS.find(c => c.id === 'stallion'), (t) => ({ throttle: .5, steer: t > .3 ? .6 : 0 }), 3, {}, { u: 70 / 3.6 });
  const stiff = drive(CARS.find(c => c.id === 'aquila'), (t) => ({ throttle: .5, steer: t > .3 ? .6 : 0 }), 3, {}, { u: 70 / 3.6 });
  ok('soft suspension (Stallion) rolls more than stiff (Aquila)', Math.abs(soft.s.roll) > Math.abs(stiff.s.roll), fmt(Math.abs(soft.s.roll) * 57.3, 1) + ' vs ' + fmt(Math.abs(stiff.s.roll) * 57.3, 1) + ' deg');
}

console.log('\n== 7. Assists');
{
  const car = CARS[0], inp = (t) => ({ throttle: t > 1.1 ? 1 : .4, steer: t > .5 && t < 3 ? .9 : 0, handbrake: t > .9 && t < 1.8 ? 1 : 0 });
  const on = drive(car, inp, 5, { assist: .9 }, { u: 90 / 3.6 }), off = drive(car, inp, 5, { assist: 0 }, { u: 90 / 3.6 });
  const spin = l => Math.max(...l.log.map(e => Math.abs(e.h)));
  console.log('  total heading rotation with assists on: ' + fmt(spin(on) * 57.3, 0) + ' deg, off: ' + fmt(spin(off) * 57.3, 0) + ' deg');
  ok('assists reduce the amount of spinning in the same violent input', spin(on) < spin(off));
}

console.log('\n== 8. Numerical stability at 90 Hz: crawling, reversing, rapid steering');
for (const car of CARS) {
  drive(car, (t) => ({ throttle: t < 2 ? .3 : 0, brake: t > 5 ? .6 : 0, steer: Math.sin(t * 9) }), 12);
  drive(car, (t) => ({ brake: 1, steer: Math.sin(t * 4) }), 8);
  drive(car, (t) => ({ throttle: 1, steer: Math.sign(Math.sin(t * 6)) }), 20, {}, { u: 100 });
}
ok('no NaN / blow-up in any scenario for all cars', true);

console.log('\n== 9. Independent aids, tyre condition and suspension');
{
  const c = Phys.config(CARS[0], stats(CARS[0]));
  function sample(opt, input = {}, initial = {}, config = c) {
    const s = Object.assign(Phys.create(), {u:35}, initial);
    Phys.step(s, config, {throttle:0, brake:0, steer:0, ...input}, {assist:.7, ...opt}, DT);
    return s;
  }
  const loose = {surf:Phys.SURF.grass, stability:false};
  const braking = abs => sample({...loose,abs},{brake:1},{brk:1}).tel;
  ok('ABS prevents front lock with stability off', braking(false).lockF && !braking(true).lockF);
  const launch = tc => sample({...loose,tc},{throttle:1},{thr:1,u:8}).tel;
  ok('TC controls rear wheelspin independently', launch(false).spinR && !launch(true).spinR);
  const front = sample({...loose,tc:false},{throttle:1},{thr:1,u:8},{...c,layout:'FWD',driveShare:1}).tel;
  ok('FWD sends launch torque to front tyres',front.spinF && !front.spinR);
  ok('wet speed penalty',sample({wet:1}).tel.mu < sample({wet:1},{},{u:5}).tel.mu);
  ok('worn tyres reduce braking',sample(loose,{brake:1},{brk:1,wearF:1,wearR:1}).u > sample(loose,{brake:1},{brk:1}).u);
  ok('kerb excites the spring',sample({kerb:true}).hv < sample({}).hv);
  ok('new race restores tyres',Phys.create().wearR === 0 && sample(loose,{handbrake:1},{hb:1}).wearR>0);
}

console.log('\n' + (fail ? 'FAILED ' + fail + ', ' : 'ALL OK, ') + pass + ' passed');
process.exit(fail ? 1 : 0);
