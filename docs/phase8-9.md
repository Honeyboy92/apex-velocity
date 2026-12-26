# Camera and graphics guide

Press C or tap the camera control for chase and cockpit. Shift+C or right-click the camera control cycles cinematic and hood views. Settings → Graphics Quality contains expandable camera, illumination, water, atmosphere, particle and grading controls. High enables the additional rendering passes. Low retains the cameras, pooled effects, car contact shadows and the original lightweight shading.

Chase uses an exponential heading response, slip compensation, a swept boom against the track corridor, and a height adjustment for nearby traffic. Camera switching blends the outgoing frame over the new view. The collision check uses road boundaries and vehicle positions, not arbitrary triangle intersections. The cockpit combines a live reversed rear view, dashboard telemetry, a windscreen tint and animated arms. Exterior wing mirrors use environmental shading.

## Rendering path

* Material IDs select a GGX microfacet response, roughness, metallic factor and base colour. Procedural road detail perturbs the normal and spatial noise modulates ambient lighting. The engine has no authored tangent-space normal or baked AO maps.
* A player-centred directional depth pass and a wet-weather headlamp depth pass use 3×3 filtered depth comparisons. Sun coverage is local. Individual streetlights do not cast shadow maps.
* A generated linear 256×128 RGBA16F equirectangular radiance image includes a bright solar disc and environment-specific light. Roughness selects mip levels. This is procedural image-based lighting with approximate filtering, not a photographic HDR capture. High renders to a floating-point colour target where available, with an RGBA8 fallback.
* The mirrored view reflects the camera across y = −1.8 m. Its shader clips geometry below water and excludes water itself. The main pass projects the resulting texture onto the river or lake with ripples and edge fading. Wet roads keep the vehicle-mirroring pass. Desert has no water target updates.
* Height fog integrates transmittance and in-scattering along each visible fragment’s camera ray with 2–8 samples. Distance fog remains at the far horizon. Fog tint, density, height and integration distance are adjustable.
* Wet tyre spray, debris, drifting smoke, gravel, leaves and exhaust use the fixed particle pool. Rain and snow stream through a reusable vertex array. Count, opacity, velocity, size and lifetime settings affect pooled emission. Weather streaks use a separate periodic simulation.
* The final pass combines bloom, exposure, white balance, saturation, contrast, three tonal ranges and highlight compression. The coastal palette is reserved for a future map.

## Verification

Run python tests/render-test.py with Playwright and Chrome installed. The test serves localhost only, blocks remote requests and freezes automatic animation. It compares 480×270 WebGL readbacks at a fixed river view, with a threshold of three summed RGB code values. The test raises on unchanged images or GL errors. The final run recorded 78,758 changed pixels for PBR, 4,498 for shadows, 63,007 for image lighting, 6,943 for planar water, 114,510 for fog, 998 for particles, 103,111 for grading and 128,843 combined. The float target was active. This establishes that the effects change output. It does not measure visual realism or device frame rates.

The test also switches views in high-speed, airborne and impact states on each circuit, checks Low, and reloads a saved setting. Run node tests/content-test.js and node tests/physics-test.js for geometry and handling regressions.
