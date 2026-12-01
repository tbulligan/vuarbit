# TODO — Vuarbit (Prioritized Roadmap)

## Completed

### P1 — Richer Scene Fidelity (Classroom & Desk Assets)
- [x] Populate classmates across the 4×2 + 4×3 desk grid.
- [x] Upgrade procedural classroom & desk props (open backpack, school bell, coat rack, pickable pencil/eraser/case/ruler/sharpener).
- [x] RMB drag to rotate held objects for close-up inspection.
- [x] Subtle player head/torso shadow caster on desk/floor.

### P2 — Persona & Visual Settings Menu (`P`)
- [x] Safe DOM settings drawer (`P` key) separating **Presets** (`Profiles` & `Eye Conditions`) from custom clinical parameters (`Reset`, `Compare (V)`, `Esc` close, pointer-lock gating).
  - [x] Presets (13): `Vuarbit Frut` (childhood aphakia), `Vuarbit Grant` (adult pseudophakic IOL), `Normal Vision`, `Glaucoma`, `Wet AMD`, `Cataracts`, `Diabetic Retinopathy`, `Retinitis Pigmentosa`, `Ocular Albinism`, `Deuteranopia`, `Myopia (-4 D)`, `Astigmatism`, `Presbyopia`.
  - [x] Unified lens & refractive engine with customizable frames (`Auto` / shape & color): `Aphakic Bifocal`, `Pseudophakic IOL` (3-glasses cycle), `Single-Vision`, `Bifocal` D-segment, `Progressive`, `None`; depth-accurate Myopia/Presbyopia vergence CoC, directional Astigmatism + axis, `VOD`/`VOS` MAR acuity with Snellen readouts, dominant eye (`OD`/`OS`), diplopia H/V, nystagmus, phosphenes, floaters, tinnitus.
  - [x] Linear-HDR clinical conditions (0–100% calibrated through end-stage): Crabb (2013) glaucoma, retinal-locked Wet AMD, cataracts, Diabetic Retinopathy, Retinitis Pigmentosa, ocular albinism, Machado (2009) CVD (`Protan`/`Deutan`/`Tritan`/`Achromatopsia`).
  - [x] Environment lighting presets: Time of Day (`T`: Sunny / Overcast / Dusk / Night) + Lights (`L`: ON / OFF) driving RP nyctalopia, pupil-dilated DoF/CoC & HOA streaks, mesopic contrast loss, albinism/cataract glare, and scotopic rod shift.
  - [x] Automatic DPR cap + single Custom profile save (`localStorage`) + diff-only URL sharing.
  - [x] Streamlined HUD (Preset/Scene, Focus `F`, fatigue bar, glasses nose-slip slider + upward flick & left-hand grip, mute pill), welcome language bar, and live localization (`EN` / `IT` / `NL`).

### P3 — Second Scene: 1990s Optometry Exam Room (Diagnostic & Calibration)
- [x] Scene switcher architecture (`Classroom` ↔ `Car Passenger` ↔ `Exam Room`, extensible to later scenes).
- [x] Compact 1990s Italian clinical exam room with angular-calibrated targets: 4 m backlit ETDRS/Snellen acuity chart + duochrome bar, Pelli-Robson contrast chart, Amsler grid, Machado-calibrated Ishihara plates, pickable near Jaeger/Amsler/Ishihara cards, and toggleable HDR point-light glare source.

### P4 — Third Scene: Car Passenger (Friuli Road — Outdoor / Night & Daylight Motion)
- [x] Seated 1990s LHD cabin camera (dashboard, stereo/HVAC console, turning steering wheel & driver hands, windshield, side mirror/window) with head look & posture lean.
- [x] Curving & rolling Friuli moraine road (`Udine → Fagagna → San Daniele del Friuli`, Julian Prealps silhouette, Italian signage & bend chevrons, farmhouses, oncoming traffic, wet-road speculars, HDR oncoming headlights/streetlights/taillights/setting sun).
- [x] Outdoor clinical optics: aphakic `+13 D` ring scotoma, bilateral OD/OS headlight starbursts & disability glare, RP nyctalopia (`L` unlit road), peripheral field loss in motion, and traffic-depth diplopia.

### P5 — Mobile Observer Mode, Code-Splitting & `Vuarbit Grant` (Adult IOL)
- [x] Mobile Observer Mode on touch devices: touch-drag look + compact action bar (`Settings`, `Compare`, `Glasses`, `Sit`).
- [x] Vite dynamic `import()` per-scene code-splitting for fast cold-start loads.
- [x] `Vuarbit Grant` persona + pseudophakic IOL optical profile (fixed focal plane, mild IOL night halos/dysphotopsia) + 3-glasses cycle (distance, intermediate, near).

### P6 — Mobile Web Audio Reliability & Reticle Grab Cue
- [x] Fixed iOS/Android Web Audio unlock: capture-phase `touchend` / `click` / `keydown` + `visibilitychange` recovery, `ctx.state !== 'running'` resume (`suspended` & iOS `interrupted`), one-shot WebKit silent unlock prime, and `navigator.audioSession.type = 'playback'` (iOS 17+ silent-switch bypass).
- [x] Tuned mobile speaker tinnitus baseline (`0.0035` vs `0.0009` desktop whisper) and clarified tinnitus-only audio in toast copy & mute tooltip (`EN` / `IT` / `NL`).
- [x] World-anchored `[G] Grab` reticle cue when aiming at pickables (`EN` / `IT` / `NL`) + area-uniform golden-angle vitreous floater polish.

### P7 — Car Passenger Pickable: Flippable 1990s Comic Book
- [x] Added anonymized 1990s Italian Bonelli-format *fumetto* (`16 × 21 cm`, *"Dari Cjan — Aganis!"*, N. 14) resting on the passenger dash, pickable with `G`, cabin-held so mouse look scans pages & glances up at the moving road freely, and flippable across Cover, 2 B&W 6-panel spreads (pp. 1–4), and editorial Back Cover via `LMB` (right page next, left page prev) with live `EN` / `IT` / `NL` speech-balloon localization and reticle cues.
- [x] Showcases real-world near↔far switching in motion: reading small comic speech-balloon & whispered lettering at `~0.23–0.27 m` (`+17 D` bifocal lower segment, `Vuarbit Grant` reading swap, presbyopia) vs glancing up at the moving Friuli road, plus dim dusk/night cabin contrast loss and passing headlight glare on glossy cover vs matte newsprint.

---

## Next Up

### P8 — Fourth Scene: 1990s Italian Downtown & Bus Stop (Walking & Wayfinding)
- [ ] Walkable (`WASD`) 1990s Italian town street (*via* / *piazza* edge) with sidewalks, curbs, zebra crosswalk, working red/amber/green traffic lights, parked cars, shopfronts, and passing pedestrians.
- [ ] Bus stop shelter with close-up printed timetable (`0.25–0.40 m`) and approaching urban buses displaying illuminated route numbers (`15–30 m`) to spot and read before arrival.
- [ ] Highest-impact daily-life low-vision scenario: distance wayfinding & route-number anxiety (aphakia/myopia/AMD/cataracts/nystagmus), curb/pedestrian peripheral hazards (glaucoma/RP tunnel vision & aphakic ring scotoma), CVD traffic-signal ambiguity, and dusk/night urban shopfront & headlight glare.

### P9 — Fifth Scene: 1990s Home Study (Radiant CRT PC & Intermediate Distance)
- [ ] Autobiographical 1990s bedroom/study desk: curved 15" beige CRT monitor displaying glowing high-contrast text (`0.65 m` intermediate dead zone), warm desk lamp, bookshelf, pickable floppy/book (`0.25 m`), and evening Friuli window (`3.5 m`).
- [ ] Unlocks radiant-screen optics impossible on paper: glowing light-on-dark halation, astigmatism/OS diplopia doubling glowing text lines, dark-room photopic screen vs scotopic room contrast, and `+13/+17 D` / presbyopia / IOL intermediate focus gap.

### P10 — Polish & Future Platforms
- [ ] Optional touch tap-to-grab button in Mobile Observer Mode when aiming at a pickable.
- [ ] WebXR / stereo VR headset dual-eye rendering mode.
