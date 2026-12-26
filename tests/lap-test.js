// Run: node tests/lap-test.js   -- an autopilot laps each map with each car on the new physics and is compared with the AI cars' pace
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const sb = { console, Math, Float32Array, Proxy, module: {} }; vm.createContext(sb);
const run = f => vm.runInContext(fs.readFileSync(path.join(root, 'js', f), 'utf8'), sb, { filename: f });
vm.runInContext("var gl=new Proxy({},{get:()=>()=>({})});", sb);
run('gl.js'); run('cars.js'); run('world.js'); run('physics.js');
const api = vm.runInContext('({Phys,CARS,MAPS,setMap,getTrack:()=>TRACK,trackAt,nearest,wrapI,HALF,NS,clamp})', sb);
const { Phys, CARS, MAPS, setMap, trackAt, nearest, wrapI, HALF, NS, clamp } = api;
const stats = s => ({ top: s.top, acc: s.acc, grip: s.grip, steer: s.steer });
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const DT = 1 / 90, G = 9.81;
const AP = { corner: +(process.env.CORNER || .55), look: +(process.env.LOOK || .5), brake: +(process.env.BRAKE || .6) };
const out = [];
for (const mapId of Object.keys(MAPS)) {
  setMap(mapId); const TRACK = api.getTrack();
  // what the AI cars of the game do on this map (their own speed rule), for reference
  const aiLap = k => { let t = 0, d = 0, v = 0; const base = 80 * (.86 + k * .03); while (d < TRACK.len) { const i = wrapI(d / TRACK.step), curve = Math.abs(TRACK.pts[wrapI(i + 22)].curve) + Math.abs(TRACK.pts[i].curve) * .4; const tgt = base / (1 + curve * .75); v += clamp(tgt - v, -28 * DT, 10 * DT); d += v * DT; t += DT; } return t; };
  for (const car of CARS) {
    const c = Phys.config(car, stats(car)), s = Phys.create();
    const th = TRACK.pts[0]; let x = th.x, z = th.z, h = th.h, dist = 0, hint = 0, lapT = null, t = 0, off = 0, maxBeta = 0, maxLat = 0;
    // speed plan: grip-limited corner speed + braking distance
    const kappa = TRACK.pts.map((p, i) => Math.abs(wrap(TRACK.pts[(i + 6) % NS].h - TRACK.pts[(i + NS - 6) % NS].h)) / (12 * TRACK.step));
    const vlim = kappa.map(k => { let v = c.vmax; for (let n = 0; n < 6; n++) { const aL = AP.corner * c.mu * G * (1 + .5 * 1.2 * c.d.clA * v * v / (c.m * G)); v = Math.min(c.vmax, Math.sqrt(aL / Math.max(k, 1e-5))); } return v; });
    const ds = TRACK.step, vplan = vlim.slice();
    for (let pass = 0; pass < 3; pass++) for (let i = NS - 1; i >= 0; i--) { const v1 = vplan[(i + 1) % NS], aB = AP.brake * c.mu * G * (1 + .5 * 1.2 * c.d.clA * v1 * v1 / (c.m * G)) * .9; vplan[i] = Math.min(vplan[i], Math.sqrt(v1 * v1 + 2 * aB * ds)); }
    let timeAcc = 0;
    while (t < 140) {
      const n = nearest(x, z, hint, 30); hint = n.i; const lat = n.lat;
      const Ld = 6 + AP.look * Math.max(s.u, 0), look = trackAt(((hint * TRACK.step) + n.along + Ld), 0);
      const want = Math.atan2(look.x - x, look.z - z), err = wrap(want - h);
      const lockNow = c.lock / (1 + Math.pow(Math.abs(s.u) / 42, 2));
      const dDes = Math.atan2(2 * c.L * Math.sin(err), Ld);
      const vt = vplan[wrapI(hint + Math.max(2, s.u * .35 / TRACK.step))];
      const inp = { steer: clamp(-dDes / lockNow, -1, 1), throttle: s.u < vt - .3 ? 1 : (s.u < vt + .5 ? .25 : 0), brake: s.u > vt + 1.5 ? clamp((s.u - vt) / 6, 0, 1) : 0, handbrake: 0 };
      Phys.step(s, c, inp, { assist: .7, surf: Math.abs(lat) > HALF ? Phys.SURF.grass : Phys.SURF.asphalt }, DT);
      h += s.r * DT; x += (s.u * Math.sin(h) + s.v * Math.cos(h)) * DT; z += (s.u * Math.cos(h) - s.v * Math.sin(h)) * DT; t += DT;
      dist += s.u * DT; if (Math.abs(lat) > HALF) { if (off === 0 && process.env.DEBUG) console.log('  first off-road at t=' + t.toFixed(1) + ' dist=' + dist.toFixed(0) + ' u=' + (s.u * 3.6).toFixed(0) + 'kmh lat=' + lat.toFixed(1) + ' beta=' + (s.tel.beta * 57.3).toFixed(0) + ' plan=' + (vt * 3.6).toFixed(0) + ' steer=' + inp.steer.toFixed(2) + ' delta=' + (s.delta * 57.3).toFixed(1)); off += DT; } maxBeta = Math.max(maxBeta, Math.abs(s.tel.beta)); maxLat = Math.max(maxLat, Math.abs(s.ay) / G);
      if (dist >= TRACK.len) { lapT = t; break; }
    }
    out.push({ map: mapId, car: car.id, lap: lapT, off, maxBeta, maxLat, ai: [aiLap(0), aiLap(4)] });
  }
}
console.log('map      car        lap(s)  off-road(s)  max slip  max lat g   AI lap range (their pace rule)');
let bad = 0;
for (const r of out) {
  const inRange = r.lap && r.lap < r.ai[0] * 1.35 && r.lap > r.ai[1] * .8;
  console.log(r.map.padEnd(8), r.car.padEnd(10), (r.lap ? r.lap.toFixed(1) : 'DNF').padEnd(7), r.off.toFixed(1).padEnd(12), (r.maxBeta * 57.3).toFixed(0).padStart(3) + ' deg   ', r.maxLat.toFixed(2).padEnd(10), r.ai[1].toFixed(1) + ' - ' + r.ai[0].toFixed(1) + (inRange ? '' : '   <-- outside the AI window'));
  if (!r.lap) bad++;
}
process.exit(bad ? 1 : 0);
