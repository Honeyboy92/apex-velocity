# Phase 2 report: tyre-based driving physics and drifting

## What was added
- `js/physics.js` (new): two-axle tyre model. Slip angles with a grip curve that peaks and falls off, friction circle (drive, brake and
  handbrake share grip with cornering), weight transfer (acceleration, braking, aero downforce, cornering load), per-surface grip,
  suspension springs (pitch, roll, heave), traction control / ABS / counter-steer / spin-catcher assists, speed-sensitive steering.
  Runs at the game's fixed 90 Hz step. No DOM or WebGL, so it is unit-tested in Node.
- Per-car definitions (mass, wheelbase, weight distribution, CG height, yaw inertia, drive layout, drag, downforce, brakes, steering lock
  and rate, tyre grip and stiffness, roll balance, suspension, handbrake effect). Engine power and torque are derived from each car's
  Top Speed and Acceleration stats, so the garage bars and upgrades keep their meaning.
- `js/fx.js` (new): pooled particle system (fixed arrays, no allocation while driving) and a ring buffer of tyre marks.
  Smoke, dust, grass / snow flecks and sparks are triggered by the physics telemetry and the surface.
- `js/lab.js` (new): Handling Lab. Flat arena with drag strip, skidpad and 5 surface patches. Measures 0-100, 0-200, braking distance,
  peak lateral g, drift angle and score live.
- `js/world.js`: grass / dirt / snow run-off strips (6.5 m) after a red-white kerb, then a real guard rail with posts and reflectors.
  Lamp posts, palms, bridge pillars, trees and rocks were moved behind the rail.
- `js/game.js`: `updatePlayerSim`, rail collision, surfaces, tyre marks and smoke, AI speed plan, drift camera, lab hooks.
  The old driving code is kept as `updatePlayerClassic`.
- Settings -> Driving: Handling (Realistic / Classic), Assists (Off / Normal / High), Body roll (Lean in / Realistic).

## Restoring the original driving system
1. In the game: Settings -> Driving -> Handling -> Classic (nothing is deleted).
2. In Git: `git checkout pre-physics-v8` (tag made before any physics change). A folder copy was also made before the changes.

## Test results (actual)
- `node tests/physics-test.js`: 30 of 30 checks pass (output in docs/phase2-physics-test-output.txt).
- Browser regression (headless Chromium, real game loop): saved upgrades still raise top speed and grip (Bavaria 280 -> 297 km/h,
  tyre grip 2.20 -> 2.60); an old save without the new fields loads with defaults; all 6 cars drive in the Lab;
  AI and traffic run on all 3 maps with no NaN; Classic mode still works; an online race creates a remote car, smooths it
  and sends the sync message (plus the new drift flag `g`).
- Autopilot laps (tests/lap-test.js): 43-66 s per lap depending on map and car, with no off-road time at 50 % grip use.
  AI skill is scaled to the same grip limits so a good human is on par with the faster AI.

## Per-car handling (measured)
See the table at the top of docs/phase2-physics-test-output.txt: 0-100 km/h 1.97-2.80 s, 100-0 in 21-24 m, skidpad 1.84-2.59 g,
handbrake slide 29-50 degrees. Stallion (soft, RWD, heavy) rolls most and slides most; Aquila (AWD, stiff, high downforce) is the most stable.

## Known limits and approximations (not hidden)
- It is a two-axle model, not four independent tyres. There is no gearbox or clutch yet (a later step).
- Tyre grip is arcade-scaled (peak mu 1.7-2.5 before downforce) so the existing tracks stay drivable at their speeds. Real road tyres are about 1.0.
- Wetness lowers grip uniformly from the weather preset. Visible puddles do not change grip yet (Phase 4).
- Classic mode keeps the old invisible wall at the road edge (inside the new run-off strip); only Realistic mode uses the rail.
- Tyre marks and smoke are produced for the player; remote cars get smoke only; AI cars have none.
- The "Lean into turns" body roll is physically backwards (real cars lean outward). It is the default because you asked for it earlier; "Realistic" is a setting.
- Not measured: real frame rates on real GPUs or phones. Touch controls were tested by logic only.
