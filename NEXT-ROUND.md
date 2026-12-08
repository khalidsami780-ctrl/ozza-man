# Next round queue (from main, Dec 5 2026, 11:05-11:32 PM)

Live stamp at write time: **mxawtcvc** (deployed). APK built from mxawtcvc,
3,631,774 bytes, md5 b245866acdb4963df2a669308866bcc8, game.js md5
c78b09a8376ccb9a91d59ce910349fa7. ozza-man production must not move until main says so.

## Unproven claim to settle first
win.mp4 / prod.mp4 / local-audio.mp4 all measured flat (RMS -20.9..-21.6 dB every
0.25 s window). Chant + announcer not measurable. Cause candidates:
- AudioContext suspended during capture
- clips not decoded when the win fires (only 1 of 6 keys present after 3.5 s in a
  synthetic-click check; honk() silently returns false when the buffer is missing)
Proof run: harness with rain+wind gains forced to 0, log actx.state, decoded key
list and honk() return at the moment of the win, then per-window peak/RMS and the
measured chant-to-announcer gap.

## Functional round (in order)
1. Mute bug: initAudio sets master gain 1.8 without consulting saved mute state
   (localStorage 'ozza-muted'), so beds play under a muted icon. Use muted ? 0 : 1.8
   on every audio-init path.
2. End-of-run races: one endRun(won, delay) + a runId token checked by every delayed
   callback (defeatBoss -> showOver 1250 ms, celebrate setTimeouts, begin() showHint
   4200 ms).
3. Objective counter legibility: block needs RINGS_PER_BLOCK (4) rings; blockRings is
   tracked but not displayed. Show 4 ring pips per block under the counter. Also
   instrument a full run logging the counter and the distance to the next light block
   every second, to answer whether it increments at all.
4. Dr. Zalam meter: drifts 2.8/s (loss in ~36 s). Level 1 no fail state (the owner's
   decision): cut the drift or pause it while a chain is alive. Freeze/hide the meter
   during the boss fight on every level.
5. Audio hardening: stop swallowing load errors; log r.ok, content-type and byte
   length per clip; resume the context on visibilitychange; schedule the announcer on
   actx.currentTime + chant duration instead of a 3400 ms wall-clock timeout.
6. Visible objective: five big bulbs instead of a thin bar, a beacon/arrow plus a cue
   on the next block.
7. Buttons: >=88 px, icons (bolt for نور, flame for تسريع), press animation,
   navigator.vibrate where allowed.
8. Auto-aim: bolt locks onto the nearest drone ahead.
9. Reward feedback: ring sparkle + rising chime that climbs with the chain; light
   block flash + spoken "برافو يا أوزة" (bravo.mp3 already normalised to -2.9 dBFS
   peak, 2.12 s, 32 kHz mono, sitting in public/audio).
10. Start-screen mute button, state shared with the in-play one (HUD is hidden on the
    start screen, so it needs a standalone control).
11. Upright, centred hero pose on the win screen instead of freezing him mid-lean.
12. Level 1 forgiving hits: hero spins, a heart comes back; three hearts stay on
    Levels 2 and 3.

## Realism pass (own deploy, after the functional round)
- FogExp2 deep blue-purple, density ~0.0062, fog:false on lamp glow points.
- Overcast sky: stars out, moon disc out, dim halo at most, low-cloud colours with a
  warm underlit horizon. (the owner's direct decision.)
- Wet road: roughness map, puddles ~0.08, dry patches ~0.55, roughness 1, metalness 0,
  near-black emissive, higher envMapIntensity, per-frame normal offset for ripple.
- Hero rim: fresnel emissive, cool blue one side, warm orange the other; drop
  heroFill/heroRim on mobile. Cape stays the clearest thing on screen.
- Rain near layer: ~250 larger, faster points with a wider streak texture.
- Grade: NeutralToneMapping vs ACES vs AgX on seeded frames; ambient 0.55 -> ~0.35.
- Helwan detail: Arabic shop signs, laundry lines, minaret silhouette, فانوس,
  overhead cables, rooftop tanks, dishes; spring motion on cape and afro.
- Street life: pedestrians on pavements (never hittable, never blocking), balcony and
  window silhouettes, parked cars with dim taillights or hazards, a cart or two, kids
  near a doorway. Cheap: billboards or instanced low-poly, no per-figure materials, no
  skeletal animation. People react to the hero: cheering, waving, pointing, looking up,
  bigger reaction on a win or a boss kill. If too expensive, parked cars and balcony
  silhouettes first, skip walkers.
- Performance guardrails: pixel ratio cap 1.5, shared materials, instanced buildings and
  lamps, one or two dynamic lights, no real-time shadows, additive sprite halos.
- Still open: the lamp-head white block (Claude could not trace it; halo reduced to 2.9
  and head to 0.34x0.13x0.26 with emissive 1.45 in mxawtcvc, not yet re-verified).
- Do NOT remove stars/moon before the owner's answer (now answered: remove).
- Out of scope: scroll refactor, point-light count, relightDistrict texture disposal,
  HDR load changes, adaptive-quality measurement.

## Rules
- Claude patches arrive as proposals: read, check against the actual file and three.js
  version, build, verify in a recorded run. Report what was dropped and why.
- Every clip ships with a beat-by-beat one-line description.
- Record and check frame rate before calling visual work done.
- Deploy: `npx wrangler pages deploy` from public/. Credentials are supplied at run time from the
  owner's vault and never live in this repo.

# Dec 7 2026, 12:22 AM - next build is the graphics pass (the owner: "ممكن تخلي الجرافيك بتاعها عالي")
Live baseline for that build: stamp mxc8zeo2, game.js md5 1db0ecb02f8b4eac43122fcd4da916ce.
Rollback set for the previous build (mxb0pgnw) is at /downloads/rollback-mxb0pgnw.

## Correctness first, from main's review of the 590x1280 recording
1. Hero vanishes from frame for stretches during play. Cause found: in animate(), `const blink = invuln > 0 &&
   Math.floor(time * 14) % 2 === 0; hero.visible = !blink;` - the damage blink hides the whole hero at 14 Hz
   for the full 1.7 s of invulnerability. Not a camera or framing bug and not a scripted intro. Fix: never hide
   him; flash a tint/emissive or a fast opacity flicker on the materials instead, and shorten the visible
   invulnerability window. Verify at 590x1280 that he is in frame in every sampled second after a hit.
2. Hard-left reads as tipping over rather than banking: the roll clamp (bank 0.20) is inside limits but the
   legs stay under him. Try legs trailing / torso counter-rotation first, then a smaller clamp (0.14) if the
   pose still reads wrong.

## Graphics pass levers, in this order (frame rate outranks beauty)
1. Sharpness: mobile dprCap is 1 (LOWQ 0.62). Try 1.25-1.5 with the adaptive scaler as the guard.
2. Light and glow: tune the existing bloom/exposure path for lamp glow and the gold rings.
3. Wet road: env map intensity, roughness variation, puddle strength, rain ripples.
4. Street and hero detail: materials, sign/window variety, ring and cape detail, only if draw calls stay flat.
Not without evidence: real-time shadows on mobile, more lights, higher-poly street geometry.
Measure relative fps between builds plus __ozzaStats calls/tris, and compare frames side by side at 590x1280.

# Dec 7 2026, 12:29 AM - shipped tonight (live: stamp mxcevfpe, game.js md5 70dfcceb829a965ada86d392d1875f05)
- Ring magnet removed: rings are fixed in world space again. Hit radius 2.9 and the pz/r.z crossing test kept.
- Damage blink replaced: hero.visible is always true; heroMats pulse a red-white emissive flash during invuln and
  restore their original emissive afterwards. No more vanishing hero.
- Mobile dprCap 1 -> 1.4 with the adaptive scaler as guard. UNMEASURED on real hardware: the recording box renders
  at device pixel ratio 1, so this lever never engages there. Check frame time on a real phone before keeping it.
- Rollback sets: /downloads/rollback-mxc8zeo2 (pre-tonight) and /downloads/rollback-mxb0pgnw (before tonight's cycle).

## Still to do, in order (graphics pass, tomorrow)
1. Light and glow: tune the existing bloom/exposure path for lamp glow and the gold rings.
2. Wet road: env map intensity, roughness variation, puddle strength, rain ripples.
3. Street and hero detail: materials, sign/window variety, ring and cape detail, only if draw calls stay flat.
Then: hero lean read at hard-left (trail the legs / counter-rotate torso before dropping bank below 0.20).

# Dec 7 2026, 12:34 AM - super move shipped (live: stamp mxcf3wri, game.js md5 5ac703d1972ec1a85ddc487875963886)
- Rings charge the نور button (superT, +0.10 per ring). CSS --ch fill on .ozza-fire plus .full glow/pulse.
- fireBolt() fires fireSuper() at full charge: flash, shake, clears drones in front (z -90..2), 26 boss damage,
  invuln 0.9, Zizo hint. Ten rings to fill. Debug hooks: __ozzaDebug.super(), superSet(v).
- Hit flash softened to 0.42/0.55 after the first version read as the hero turning red.
- Still owed: light and glow, then wet road (graphics ask). Then the district map, planned in three cycles:
  1) saved stars + map screen + unlock plumbing, 2) stars from real play (difficulty rules), 3) map polish.

# Dec 7 2026, 3:39 PM - light and glow shipped (live: stamp mxdbe75k, game.js md5 8c6507b49b7e21a5d46aef8c768f3ec5)
- Glow cloud: PointsMaterial size 5.0 -> 6.2, opacity 0.26 -> 0.34. Ring halo opacity 0.55 -> 0.7.
- Road: roughness 0.24 -> 0.22, normalScale 0.55 -> 0.72, envMapIntensity 0.8 -> 0.75.
- REJECTED: mobile bloom (UnrealBloomPass at half res). Tried 0.58/1.02, 0.30/1.18, 0.22/1.30 - every setting
  washed the street orange and destroyed the night mood, because rain streaks + lamp pools bloom into one haze.
  It is a look problem, not a frame-rate problem. Bloom stays desktop-only. sizePostFx() helper stays for that.
- Still owed: a real road reflection (not just streaks), street/hero detail, then district map stage 1.

# Dec 7 2026, 3:45 PM - visual overhaul approved, staged A-E. Live: stamp mxdbjny4, game.js md5 842f2e4024b766acb339453218fab3bc
Hit flash fixed (emissive add 0.12, flash rides heroRim; heroRim is no longer inside the isMobile check).
src/main.js currently equals the live build. Rollback sets: /downloads/rollback-mxcf3wri, /downloads/rollback-mxc8zeo2.

## Stage A - the city (next session starts here)
What exists today, verified in source:
- Buildings are Kenney GLTF prefabs (building-small-a..d, garage) turned into prefabs by toPrefab(), instanced per type
  in buildInstances() with a random per-instance tint. One shared desaturated material (sharedMat).
- Windows: addWindows() pushes ONE column per floor on the street-facing face only (lx = -halfX), 2-6 columns
  per building, 1.1x1.4 planes, per-instance colour (dark / warm 1.02,0.66,0.3 / cool 0.8,0.86,1.0), one InstancedMesh
  using winTex (a plain 96x128 gradient).
- Balconies, rails, laundry, signs, awnings exist as instanced/merged props; SIGN_ITEMS is a small list.
Plan for Stage A:
1. Window coverage: add windows to the side faces of corner buildings and to the second visible face, and add a
   second column pass so facades read as a grid, not one vertical line. Keep everything in the same InstancedMesh.
2. Window atlas: draw 4 variants (frame + mullion, curtain, blind, dark) on one canvas atlas and use 4 small
   InstancedMeshes (4 draw calls) instead of one, with per-instance colour variation on top. This is what stops the
   "texture slapped on a box" read.
3. Ledges: an instanced thin box under each floor line on the street-facing face.
4. AC units and rooftop clutter: instanced small boxes with a tiny fan disc, deterministic placement per building.
5. Signage: widen SIGN_ITEMS and use more atlas cells so the street stops repeating.
6. Verify: matched 590x1280 frames of the same stretch of street before/after, plus one wider shot showing several
   buildings at once. Draw calls must stay within about +6 of today (check __ozzaStats.calls; it is 178-181 today).

## Then B (hero contact shadow + follow rim + material), C (real road reflection), D (fog gradient + key/rim lights), E (camera).
District map stays agreed and unstarted.

# Dec 7 2026, 4:49 PM - Stage A (the city) shipped (live: stamp mxddsfhh, game.js md5 448db7f1384b3c26d60e90dc268a6ef5)
Rollback set for the previous build: /downloads/snapshots/mxdbjny4 (md5 842f2e40).
- addWindows() now walks all four local faces and keeps the ones whose world normal points at the road
  (wnx * (p.inward||-1) > 0.35, inward=1 for the left bank) or at the camera (wnz > 0.35). 3,000 window quads.
- winAtlas: 2x2 of 128px cells (frame+mullion / curtain / blind / dark glass). Four InstancedMeshes share one
  MeshBasicMaterial, UVs remapped per variant, deterministic hash2() variant + colour pick (no Math.random, so
  frames stay matched between builds).
- Instanced box clutter (ledgeMesh, name 'ledges', 725): floor ledges (0.16 tall, 0.34 deep, at floorY+0.05),
  AC units (~55% of faces, below the window line), roof tank + 2 boxes on the top floor only.
- Ground floor road side: lit shopfront quad (min(3.6, span*0.62) x 1.85 at y 1.95) + a dark doorway. Same meshes.
- Signage: 36 SIGN_ITEMS on a 8x4 atlas of 192x64 cells (3:1, matches the 4.6x1.5 quad, no more stretched text).
  signGeoFor(cell,w,h) does the UV mapping. Projecting sign (2.9x0.95 at y 5.55, normal +z) + bracket on every
  building; its cell comes from hash2(), NOT rnd(), to keep the street layout identical between builds.
- hash2(a,b) exists because rnd() is one global stream: any extra rnd() call shifts every later building.
  Never add rnd() calls inside buildSegment when a before/after comparison is needed.
- Draw calls: mobile 177 -> 181, desktop 404 -> 412. Tris mobile 192,930 -> ~204k. Verified 3,000 windows and
  725 boxes all inside building AABBs (no floating geometry) with an in-page check.
- Debug: window.__ozzaCity = {windows, windowCalls, boxes}; meshes named bld-<type>, win0..3, ledges.

## Bug found (predates Stage A): night.hdr never parses
RGBELoader callback does `hdr.data` and it is undefined on production and preview alike, so scene.environment
has never been set. This is why the road has no real reflection and envMapIntensity changes barely register.
Fix first in Stage C, then do the real road reflection.

## Stage B - the hero (next session starts here)
Contact shadow under the hero, a follow rim light, and a material pass on the hero. Baseline for that build:
stamp mxddsfhh, md5 448db7f1384b3c26d60e90dc268a6ef5. Do not regress the cape as the clearest thing on screen.

## night.hdr diagnosis (tested 7 Dec, 4:50 PM, NOT deployed)
RGBELoader is a DataTextureLoader: it hands back a DataTexture, so the pixel array is on hdr.image.data.
The old line read hdr.data (undefined) and threw before scene.environment was ever assigned, which is why the
error appeared on every build and why envMapIntensity changes barely showed.
Patch saved at /downloads/r/ozza3/patch-stageC-hdr.diff (3 lines: read hdr.image.data, guard, needsUpdate).
Measured locally at 590x1280 with the patch only (build mxde0gaw): console errors gone, draw calls 181 -> 182,
and the whole scene shifts - the road goes darker and cooler with a faint sky sheen, the sky deepens, the warm
lamp pools stay. Subtle at 0.12 dim factor, so the road then needs its own tuning on top.
Apply this FIRST in Stage C and judge it on the preview branch, whole scene, before production.
src/main.js is back on the live Stage A build (md5 448db7f1) so B can be measured against production.

## Judging rule from main (7 Dec, 4:49 PM)
The screenshot that decides whether a stage counts is the 590 PORTRAIT one at the hero position, because that is
what the owner sees on his phone. If a stage cannot be seen there, it is not done, whatever it looks like at 1280 wide.
Stage A is live but barely reads in portrait - the city sits at the frame edge until the camera opens (Stage E).

# Dec 7 2026, 9:30 PM - Stage B first pass (PREVIEW ONLY: preview-stageb, md5 70263e37)
Production is still Stage A (mxddsfhh, 448db7f1). src/main.js currently holds the Stage B build, so revert
with /tmp/main.stageA.js or rebuild from the snapshot if Stage B is dropped.
- applyHeroRim(m, strength): fresnel injected into the hero's own materials via onBeforeCompile
  (replace '#include <emissivemap_fragment>', add uRimWarm * fres + uRimCool * fres * max(0, vnR.y)).
  customProgramCacheKey 'ozza-hero-rim'. No new lights, no extra draw calls. Strength: cape 0.30, gold 0.45,
  skin 0.5, hair 0.7, Xbot body 0.58.
- heroRim now follows: heroRim.position.set(hx + 1.0, 3.3, -2.5) in animate. It used to be pinned at x=0.
  heroKey 70 -> 105, heroRim 215 + 300*hitFlash, matCape roughness 0.86 -> 0.74.
- Shadow finding: he hovers ~2.6 units up, so the ground blob projects far below him on screen. A tight dark
  core made a hole at the bottom of the frame. Current: stretched along the road (1.35 + blobH*0.18 by
  2.05 + blobH*0.26), opacity 0.60 - blobH*0.05. A real contact shadow needs him lower or a fake disc at his feet.
- Still owed for B to pass the 590 portrait bar: cape cloth shading, body surface detail, key/fill ratio.

# Dec 7 2026, 9:36 PM - Stage B SHIPPED (live: stamp mxdo4cb2, game.js md5 acdb412605ba5ce18021ea5d3c32eea2)
Rollback for the previous build: rebuild from /downloads/snapshots/mxdbjny4 + Stage A notes, or use /tmp/main.stageA.js.
- Shadow (main's call, do not change back): no stretch. heroBlob is a wide soft disc, radial stops
  0.55/0.40/0.22/0.07/0, scale (1.95 + blobH*0.42) in x and y, opacity max(0.05, 0.52 - blobH*0.085).
  He hovers ~2.6 units, so it must never touch his feet.
- Cape texture: 7 soft vertical folds (alpha 0.20/0.28), 3px weave lines both ways, gold hem strip at
  y 486-512 with a bright top edge, the O plus a highlight arc. matCape roughness 0.74, applyHeroRim 0.30.
- Suit: suitTex (128px, 4px weave, repeat 6x6) used as BOTH map and bumpMap (bumpScale 0.035). Suit colour
  0x1c2757, roughness 0.66, metalness 0.12, emissiveIntensity 0.45 -> 0.2 (the flat emissive was the plastic look).
- applyHeroRim(m, strength) fresnel patch on the hero's own materials; heroRim follows hx; heroKey 105.
- Draw calls 181 mobile (unchanged from Stage A), 413 desktop. tris 413,514 desktop.
- Honest ceiling of the hero (told to main): stock Xbot rig + chibi bone scaling + procedural curls +
  cylinder cape + one tint per mesh. Past this needs an artist: skinned cape on a bone chain, a modelled
  hero with baked normal/AO, a texture set, authored animation. CC0 or original only (no licensed assets).

## Stage C - the road and the environment (next)
1. Apply /downloads/r/ozza3/patch-stageC-hdr.diff first, judge the whole scene on the preview branch.
2. Then the real road reflection (env map now actually exists), puddles, ripples, and re-tune
   roughness/envMapIntensity against it. Judge on the 590 portrait frame.

## Stage C probe, 7 Dec 9:38-9:40 PM (local only, NOT deployed; src reverted to the live Stage B build)
Two 590x1280 portraits taken with the night.hdr patch applied, against production Stage B:
1. Wet but sane: road roughness 0.12, metalness 0.42, envMapIntensity 1.6. Subtle: road goes cooler and
   picks up a sheen, buildings dim slightly because the env map changes every standard material.
2. Wet properly: roughness 0.06, metalness 0.85, envMapIntensity 2.6. The road changes character from warm
   brown dust to dark blue-grey wet asphalt with a sky sheen down the middle distance. This is the version to
   build Stage C on.
Honest read for main: neither reads as a DIFFERENT game. #2 reads as the same game done better and finally at
night. A different game needs the camera (Stage E) and the fog/grade (Stage D), not better surfaces.
Frames: /downloads/out/stageC-test1.png, /downloads/out/stageC-test2.png.
Next session: apply the hdr patch + setting 2, then add real puddles/ripples and the lamp reflections, verify on
the portrait frame, preview then promote.

## Stage E, what the camera can and cannot do (analysis only, 7 Dec 9:42 PM, nothing built)
Measured from the code, not from taste. Camera: fov 56 (vertical), y = hero + 2.0, z = +9.2, target
(hero x, hero y + 0.85, -16). That is a pitch of only 2.6 degrees down, so the horizon is already in frame
and the hero sits on the bottom edge. Portrait 590x1280 gives a horizontal fov of just 27.5 degrees.
Visible road half-width, at distances ahead of the camera: 10u -> 2.5u, 20u -> 4.9u, 30u -> 7.4u, 45u -> 11.0u
(road half is 13.2). So the road only opens to full width about 55u out, and the whole game is read from that
funnel. Lateral clamp is +-9.2, and the camera follows x fully, which is why the hero always sits centered and
the road slides under him.

What E can actually change, in order of payoff:
1. Off-axis offset (camera 2-3u to one side, lateral follow at ~60% instead of 100%). This is the big one and
   it is free in performance. It makes the street read diagonally, puts the building side faces in frame (where
   Stage A's 3,000 windows and the projecting signs finally pay off), and gives the frame real parallax.
   Cost: at full clamp the hero drifts toward the frame edge, so the clamp has to come in to about 7.5, and the
   "hero is always centered" clarity a 6-year-old leans on weakens.
2. Camera height down ~1.5u and closer ~2u, fov up to 62. Hero bigger, skyline taller, buildings loom, more
   road width at distance (20u ahead: 5.5u vs 4.9u). Cost: the near ground enters frame closer to the camera
   and the funnel compresses.
3. Free drama with no gameplay cost: banking/roll with lateral movement, a small fov punch with speed, a pull-back
   on the super move. Cheap, additive, safe.
4. What NOT to do: a high chase cam or a side-on view. Both throw away the funnel and the game becomes unfair
   for him.

The honest cost: opening it up does not lose the road read as much as feared, because the framing is already
nearly level and the funnel is widest where obstacles appear. The real loss is contrast at the horizon band,
where obstacles appear against sky and window glow, which is the weakest-contrast part of the frame. Any E
change must be judged on whether obstacles still read there, not on how pretty the skyline is.
Total cost: about 3 hours including a gameplay check, and one re-tune of obstacle spacing. Nothing else in the
game depends on the camera, and it costs zero draw calls. E is the cheapest stage in performance terms and the
riskiest in feel terms.

## Stage C + D SHIPPED, 7 Dec 9:46-9:49 PM (live on main)
Stamp mxdon4fn, game.js md5 a23d9daca1be0a99f75362cc1dcf98af, verified by curl against production.
Rollback point: /tmp/main.preC.js in the tools box is the pre-C source; the Stage B build is md5 acdb4126.
What shipped:
- C: night.hdr patch (hdr.image.data + needsUpdate) so scene.environment actually exists, and the road at
  roughness 0.06 / metalness 0.85 / envMapIntensity 2.6. The road is now wet asphalt with the sky sheen and
  warm lamp streaks running down it.
- D: the sky's horizon band went from warm brown 0x4a3733 to cool slate 0x232a3d, with a warm sodium band
  (cLow 0x5a3f33) kept only in the lowest 13% of the sky, so the streetline keeps Helwan's warmth while the
  sky above it is night. Fog matched to the horizon at 0.0078. heroRim went cool (0xc9d8ff, 195) against the
  warm key, and heroKey came back to 118 after 150 blew the cape out to pink at 1280.
Tried and dropped: 170 instanced puddles with the env map at this brightness read as dark blobs on a dark road,
worse than none. One draw call spent and refunded. Revisit only with a brighter reflection source.
Cost: zero. Mobile 181 draw calls, desktop 413, unchanged. The RGBELoader TypeError is gone (errors [] and
cerr [] on a live probe). Frames: /downloads/out/stageCD-final-pair.png, stageCD-wide.png.
Verdict for main: same game done better, but the colour world changed completely and this is the first frame a
stranger might read as a different game. Hero and camera are still the tell, which is Stage E.

## Cape idle audit, 7 Dec 9:50-9:54 PM (measured on live production, not eyeballed)
Main spotted the cape reading as a flat card hinged off the hero's left in the NOW portrait. Measured it with
/downloads/q/rec/capecycle.mjs (samples the cape's world matrix every animation frame; screenshots across one
idle cycle). Findings:
- cape.rotation is exactly (0,0,0) in every sample, position exactly (0,0.36,0.30), scale exactly (1,1,0.85).
  Nothing from the Stage B cloth work changed its transform, so it is not rotated and not offset.
- The world-x centre of the cape's bounding box minus hero.x is 0.000 every sample: it stays on the spine.
- Width is constant at 0.801. What moves is depth: front-to-back spread swings 0.70 to 1.11, hem height 0.2.
  At the portrait's phase the depth swing was near max with one edge rim-lit and the other in shadow, which is
  what makes it read as a hinged card.
- Real flaw: the cape is 0.80 wide and swings 1.11 deep, i.e. deeper than it is wide. Fix = trim the idle wave
  amplitude (the "const amp = 0.14 + ..." line in the hero update) from 0.14 to 0.10.
- window.__capeFit reports {chibi:true}, so the cape is still the primitive cylinder arc, not a rigged cape on
  the textured body. Worth remembering when Stage E brings the camera closer.
Evidence: /downloads/out/cape/cape-cycle-strip.png (7 frames across a cycle), cape/num-samples.json.

## Stage E SHIPPED, 7 Dec 10:03 PM (live on main)
Stamp mxdp2ept, game.js md5 bc556cc611d1e073404702c5befe13f1, verified by curl. Preview branch first, md5
matched, then promoted. Rollback: /tmp/main.preE.js (pre-E source, the C+D build md5 a23d9dac...).
Settings: fov 58 (was 56), camera 1.7 above the hero (was 2.0), 9.0 back (was 9.2), offset 0.6 to one side with
the target pulled 0.62 the other way (about a 3 degree yaw), lateral follow 90% of hero x (was 100%), lane clamp
8.6 (was 9.2). Cape idle wave 0.14 -> 0.10, as agreed.
The warning-time test, done by projecting a 1.1-unit ring at the hero's height through both camera rigs:
- ring stays inside the frame at every distance from 20 to 180 units in BOTH rigs;
- ring pixel size is 139 px at 20 units (was 144), 34.8 at 80 (was 36.0), 15.5 at 180 (was 16.0), i.e. 3% smaller;
- so warning time is unchanged to within about 0.3 s out of 9 s of approach. The real limit on warning is the fog
  (FogExp2 0.0078 fades a ring out around 100-140 units, roughly 5 s at speed 20), and E does not touch the fog.
What E costs: 1 draw call (182 mobile). First pass (fov 62, 8.6 back, offset 2.8) put the hero half out of frame
and was never deployed; the second (1.4 offset, 88% follow) compressed the road band, and that one was held back.

## Tomorrow: thin the fog to buy warning time (planned 7 Dec 10:05 PM, not started)
Why: the Stage E measurement showed warning time is set by fog and speed, not by the camera. FogExp2 at 0.0078
fades a ring out around 100-140 units, about 5 s at speed 20. Thinning it lets the wet road carry the distance
and gives the child more time, so this is the one change that improves the picture and the play at once.
How:
1. Baseline: stamp mxdp2ept, md5 bc556cc611d1e073404702c5befe13f1, 182 mobile draw calls.
2. Try density 0.0062 first, then 0.0055, one at a time. Watch the recycle seam at SPAN 300 (the fog currently
   hides it) and the far end of the road, which must not turn into a hard edge or a bright band.
3. Measure, do not just look: /downloads/r/ozza3/tools/ringwarn.py projects a 1.1-unit ring at hero height through
   the live camera rig and prints ring pixel size and in-frame status per distance. Record the distance at which
   the ring hits ~16 px and convert to seconds at speed 20. The number to beat is 180 units / 9 s.
4. Judge on the 590x1280 portrait at the hero position, then preview branch, served-md5 check, then promote.
Do not change the fog colour while doing this (0x232a3d, matched to the sky horizon); this pass is density only.
