# Apex Velocity • phases 5–7

Use C to cycle between two chase cameras, cockpit and hood. Z and X toggle the left and right indicators. Press the same key again to cancel. The cyan minimap lines trace alternative routes. The time-trial record namespace is trial-v10 so the shorter original lap times remain stored separately.

## Rebuilding the hard-surface parts

Reviewed [Sculta at 6b63c23](https://github.com/wrong-nebula/sculta/tree/6b63c235f32a2a57ebeb0b914f04cd6b4e669208). Its package declares GPL-3.0-or-later. This is an external authoring tool. No Sculta runtime, Rust libraries, WASM or upstream examples are packaged with the game. Native builds require a Rust toolchain. We used Node 26 and the matching standalone npm WASM CLI with install scripts disabled. From the game root, in PowerShell, run

    npm.cmd install --prefix "$env:TEMP\apex-sculta-tools" --ignore-scripts --no-audit --no-fund sculta-3d@0.5.1
    node tools/sculta/build.cjs "$env:TEMP\apex-sculta-tools\node_modules\sculta-3d\bin\sculta.mjs"
    node tests/content-test.js
    node tests/physics-test.js
    node tests/lap-test.js

The strict export checks watertightness. The converter reads OBJ in metres, retains indexed geometry and quantizes to 0.01 mm in js/parts.js. The face fan is for these convex exports only. Triangulate any concave additions upstream. The source is Z-up. Mesh.part maps each local basis into the game's Y-up, +Z-forward model coordinates. The rotor is centered on the X axle and rotates inside a fixed caliper. Sleeves point down the exhaust axis. Frames align with the road tangent. Car paint, metal, glass, asphalt, foliage and water use shader materials and spatial coordinates. The renderer has no UV texture channel, skeleton importer or GLB loader. Articulated human geometry and organic vegetation stay in the native procedural mesh pipeline. Car collisions use existing body envelopes, road spline and rails. Cosmetic pieces have no separate colliders.

## Verification and limits

The main loops measure 3.130, 3.674 and 4.057 km for City, Snow and Desert. They share progress coordinates with side lanes. Opponents follow the main circuit. Elevation is analytic, with grade forces for simulation driving. Water reflects the procedural environment and light bands. It does not render a second reflected scene. Precipitation and grip vary with the selected weather. Desktop headless Chrome checked rendering, including mirrors, tracks, branches, tunnels and vehicle switching. No physical mobile GPU or networked race was benchmarked. The lap benchmark uses a legacy AI reference and can report pacing differences.

## Coastal map plan only

Keep the three circuits as the release priority. Before enabling a fourth map, benchmark mobile frame time, check multiplayer progress at branch merges, and tune AI on the longer laps. Then prototype a coastal loop with a low beach road, long headland climbs and an elevated highway across two inlets. Give each junction a shared distance interval. Extend the water shader with depth-based shoreline colour, shallow surf and offshore swells. Use cliff collision boundaries, bridge rails, and a separate sea-level plane. Test transitions with both cockpit and flight cameras. No fourth track or coastal assets are loaded.
