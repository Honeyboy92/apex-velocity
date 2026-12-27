'use strict';
// =====================================================
// APEX VELOCITY - ONLINE RACING (v6)
// Every player drives their own car and broadcasts its position ~8 times a second over the
// lobby's Supabase Realtime channel. Other players' cars are smoothed on screen. No traffic or
// car-to-car collisions online (they would desync), so it is a pure race to the line.
// =====================================================
const Online = (() => {
  let ch = null, acc = 0, prev = null;
  const HZ = 8;

  const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
  const safeHex = h => (typeof h === 'string' && /^#[0-9a-fA-F]{6}$/.test(h)) ? h : '#888888';

  function setChannel(c) { ch = c; }

  // The host's start message arrives here on every device
  function onStart(cfg) {
    if (!cfg || !currentLobby || cfg.lobby !== currentLobby.id) return;
    if (race || state !== 'lobby') return;                 // already racing or still in a ceremony
    const room = document.getElementById('lobbyRoom'); if (room) room.remove();
    if (typeof closeMultiplayerMenu === 'function') closeMultiplayerMenu();
    startRace('online', cfg);
  }

  // Use the host's map and weather for this race, remember ours to put back afterwards
  function applyConfig(cfg) {
    prev = { map: Save.d.map, weather: Save.d.weather };
    if (MAPS[cfg.map] && cfg.map !== Save.d.map) changeMap(cfg.map);
    if (WEATHER[cfg.weather]) { Save.d.weather = cfg.weather; Save.store(); }
  }
  function restore() {
    if (!prev) return;
    const p = prev; prev = null;
    if (MAPS[p.map] && p.map !== Save.d.map) changeMap(p.map);
    Save.d.weather = p.weather; Save.store();
  }

  // Another player's position update
  function onState(m) {
    if (!m || !race || race.mode !== 'online' || !currentPlayer || m.p === currentPlayer.id) return;
    if(![m.d,m.a,m.v,m.h??0,m.y??0,m.s??0].every(Number.isFinite))return;
    if(Math.abs(m.a)>100||Math.abs(m.v)>250||Math.abs(m.d)>1e7)return;
    let a = race.remotes.find(x => x.pid === m.p);
    if(a&&m.t!=null&&m.t<a.msg?.t)return;
    if (!a) {
      const spec = CARS.find(c => c.id === m.c) || CARS[0];
      const cu = { color: safeHex(m.k), finish: (m.f | 0) % 3, neon: '#22d3ee', rim: 0, spoiler: 1 };
      a = makeRacer(buildCar(gl, spec, cu), cu, m.d, m.a);
      a.pid = m.p; a.remote = true; a.dh = 0; a.finT = null; a.gone = false;
      race.remotes.push(a);
    }
    a.name = String(m.u || 'Player').slice(0, 20);
    a.msg = m; a.msgAt = performance.now(); a.gone = false;
    a.dhT = wrapA((m.h || 0) - trackAt(m.d, m.a).h);
    if (m.fin && a.finT == null) a.finT = +m.t || 0;
  }

  // Smooth the other cars toward their latest message (called every physics step)
  function update(dt) {
    const r = race; if (!r || r.mode !== 'online') return;
    const now = performance.now();
    for (const a of r.remotes) {
      const m = a.msg; if (!m) continue;
      if (now - a.msgAt > 7000) { a.gone = true; continue; }      // closed the tab or lost connection
      const age = Math.min(.6, (now - a.msgAt) / 1000), k = Math.min(1, dt * 9);
      const td = m.d + m.v * age;
      a.dist += (td - a.dist) * k;
      a.lat += (m.a - a.lat) * k;
      a.dh += (wrapA(a.dhT - a.dh)) * k;
      const q = trackAt(a.dist, a.lat);
      a.x = q.x; a.z = q.z; a.h = q.h + a.dh;
      a.y += ((m.y || 0) - a.y) * k;
      a.vf = m.v;a.brake=!!m.b; a.steer += ((m.s || 0) - a.steer) * k;
      a.wing += ((m.w ? 1 : 0) - a.wing) * Math.min(1, dt * 5);
      a.spin += a.vf * dt / .38;
      const rt = a.wing > .5 ? a.steer * .6 : a.steer * Math.min(1, Math.abs(a.vf) / 50) * .11;
      a.roll += (rt - a.roll) * Math.min(1, dt * 6);
      if (m.g && a.y < .3 && typeof FX !== 'undefined' && Math.random() < dt * 28) FX.smoke(a.x - Math.sin(a.h) * 1.4 + Math.cos(a.h) * (Math.random() - .5) * 1.6, .18, a.z - Math.cos(a.h) * 1.4 - Math.sin(a.h) * (Math.random() - .5) * 1.6, Math.sin(a.h) * a.vf * .3, Math.cos(a.h) * a.vf * .3, 1);
    }
  }

  function send() {
    const r = race; if (!ch || !r || !currentPlayer || ch.state !== 'joined') return;
    const p = r.player, cu = Save.custom(r.spec.id);
    ch.send({ type: 'broadcast', event: 'state', payload: {
      p: currentPlayer.id, u: currentPlayer.username, c: r.spec.id, k: cu.color, f: cu.finish, g: (p.ph && p.ph.tel.skid > .3 && p.y < .2) ? 1 : 0,
      d: +p.dist.toFixed(2), a: +p.lat.toFixed(2), h: +p.h.toFixed(3), v: +p.vf.toFixed(2), y: +p.y.toFixed(2),
      b:p.ph.brk>.1?1:0,s: +p.steer.toFixed(2), w: p.wing > .5 ? 1 : 0, t: +r.t.toFixed(2), fin: r.finished ? 1 : 0
    } }).catch(() => {});
  }
  function tick(dt) {                          // once per frame from the game loop
    if (!race || race.mode !== 'online') return;
    acc += dt; if (acc < 1 / HZ) return; acc = 0; send();
  }
  function flush() { acc = 0; send(); }

  const others = () => race ? race.remotes.filter(a => !a.gone) : [];
  const allDone = () => others().every(a => a.finT != null);

  return { setChannel, onStart, onState, applyConfig, restore, update, tick, flush, others, allDone };
})();
