# TODO — Vuarbit (Prioritized Roadmap)

## Completed

### P1 — Richer Scene Fidelity (Classroom & Desk Assets)
- [x] Populate classmates across the 4×2 + 4×3 desk grid.
- [x] Upgrade procedural classroom & desk props (open backpack, school bell, coat rack, pickable pencil/eraser/case/ruler/sharpener).
- [x] RMB drag to rotate held objects for close-up inspection.
- [x] Subtle player head/torso shadow caster on desk/floor.

### P2 — Persona & Visual Settings Menu (`P`)
- [x] Safe DOM settings drawer (`P` key) separating **Presets** (`Profiles` & `Eye Conditions`) from custom clinical parameters (`Reset`, `Compare (V)`, `Esc` close, pointer-lock gating).
  - [x] Presets (15): `Vuarbit Frut` (childhood aphakia), `Vuarbit Grant` (adult pseudophakic IOL), `Normal Vision`, `Glaucoma`, `Wet AMD`, `Cataracts`, `Diabetic Retinopathy`, `Retinitis Pigmentosa`, `Ocular Albinism`, `Deuteranopia`, `Achromatopsia`, `Myopia (-4 D)`, `Astigmatism`, `Presbyopia`, `Low Vision (20/200)`.
  - [x] Unified lens & refractive engine with customizable frames (`Auto` / shape & color): `Aphakic Bifocal`, `Pseudophakic IOL` (3-glasses cycle), `Single-Vision`, `Bifocal` D-segment, `Progressive`, `None`; depth-accurate Myopia/Presbyopia vergence CoC, directional Astigmatism + axis, `VOD`/`VOS` MAR acuity with Snellen readouts, dominant eye (`OD`/`OS`), diplopia H/V, nystagmus, phosphenes, floaters, tinnitus.
  - [x] Linear-HDR clinical conditions (0–100% calibrated through end-stage): Crabb (2013) glaucoma, retinal-locked Wet AMD, cataracts, Diabetic Retinopathy, Retinitis Pigmentosa, ocular albinism, Machado (2009) CVD (`Protan`/`Deutan`/`Tritan`/`Achromatopsia`).
  - [x] Environment lighting presets: Time of Day (`T`: Sunny / Dusk / Night; fixed clinical lane in Exam Room) + Lights (`L`: ON / OFF) driving RP nyctalopia, pupil-dilated DoF/CoC & HOA streaks, mesopic contrast loss, albinism/cataract glare, and scotopic rod shift.
  - [x] Automatic DPR cap + single Custom profile save (`localStorage`) + diff-only URL sharing.
  - [x] Streamlined HUD (Preset/Scene, Focus `F`, fatigue bar, glasses nose-slip slider + upward flick & left-hand grip, mute pill), welcome language bar, and live localization (`EN` / `IT` / `NL`).

### P3 — Second Scene: 1990s Optometry Exam Room (Diagnostic & Calibration)
- [x] Scene switcher architecture (`Classroom` ↔ `Car Passenger` ↔ `Exam Room`, extensible to later scenes).
- [x] Compact 1990s Italian clinical exam room with angular-calibrated targets: 4 m backlit ETDRS/Snellen acuity chart + duochrome bar, Pelli-Robson contrast chart, Amsler grid, Machado-calibrated Ishihara plates, pickable near Jaeger/Amsler/Ishihara cards, and toggleable HDR point-light glare source.

### P4 — Third Scene: Car Passenger (Friuli Road — Outdoor / Night & Daylight Motion)
- [x] Seated 1990s LHD cabin camera (dashboard, stereo/HVAC console, turning steering wheel & driver hands, windshield, side mirror/window) with head look & posture lean.
- [x] Curving & rolling Friuli moraine road (`Fagagna → San Daniele del Friuli`, Julian Prealps silhouette, Italian signage & bend chevrons, farmhouses, irregular oncoming traffic, wet-road speculars, own warm-halogen low beams, HDR oncoming headlights/taillights/setting sun).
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
- [x] Added anonymized 1990s Italian Bonelli-format *fumetto* (`16 × 21 cm`, *"Dilan Cjan — Aganis!"*, N. 14) resting on the passenger dash, pickable with `G`, cabin-held so mouse look scans pages & glances up at the moving road freely, and flippable across Cover, 2 B&W 6-panel spreads (pp. 1–4), and editorial Back Cover via `LMB` (right page next, left page prev) with live `EN` / `IT` / `NL` speech-balloon localization and reticle cues.
- [x] Showcases real-world near↔far switching in motion: reading small comic speech-balloon & whispered lettering at `~0.23–0.27 m` (`+17 D` bifocal lower segment, `Vuarbit Grant` reading swap, presbyopia) vs glancing up at the moving Friuli road, plus dim dusk/night cabin contrast loss and passing headlight glare on glossy cover vs matte newsprint.

### P8 — Fourth Scene: 1990s Italian Downtown & Bus Stop
- [x] Walkable (`WASD`) 1990s downtown street edge (*Portici* & promenade facing hilltop castle) with Piasentina sidewalks, `14 cm` physical granite curb step, zebra crosswalk, working 36 s 3-aspect red/amber/green vehicle + pedestrian traffic lights, parked 1990s cars, 7 unique glowing shopfronts (*Cartolibreria*, *Edicola*, *Farmacia* green cross, *Tabaccheria*, *Panificio*, *Gelateria*, *Bar · Caffè*), and animated sidewalk/crosswalk pedestrians.
- [x] Downtown ATM bus shelter with walk-up backlit timetable (`0.25–0.40 m`), grabbable (`G`) folded pocket timetable + paper bus ticket on the bench (seated & mobile friendly), and approaching 1990s ministerial-orange urban buses cycling urban routes (`1`, `2`, `3`, `7`, `8`, `9`) with illuminated route signs (`45 m → 4 m`), stop-line braking, crosswalk yielding, and sliding folding doors.
- [x] Highest-impact daily-life low-vision scenario: distance route-number anxiety (aphakia/myopia/AMD/cataracts/nystagmus/diplopia), curb & pedestrian peripheral hazards (glaucoma/RP tunnel vision & aphakic ring scotoma), CVD traffic-signal ambiguity, and dusk/night urban shopfront, pharmacy cross, streetlight (`L`), and headlight glare.

### P9 — Fifth Scene: 1994 Computer Study (`Computer` — Radiant CRT & Intermediate Distance)
- [x] Sit-only 1994 study desk (`Computer`) with generous chair lean/pan (`0.87 m → 0.29 m`), curved 15" beige 4:3 CRT monitor at `0.65 m` intermediate dead zone (dual-layer pillow phosphor + specular glass shell, scanlines/aperture mask, dynamic phosphor desk-spill light, CRT degauss/collapse transition + subtle relay audio cue), beige 486DX2-66 PC tower (`66` MHz LED + HDD flicker), mechanical keyboard/mouse/speakers, gooseneck desk lamp (`L`), bookshelf with *MOOD II* big box, 1994 wall calendar, and pickable (`G`) 3.5" floppy disk with handwritten `"UDDQD - UDKFA - UDBEHOLDL"` label (`0.24 m`).
- [x] Four live CRT modes cycled via `LMB` right (next) / left (prev) half of screen (and mobile tap, zero new keybinds): procedural 2.5D DDA raycaster attract demo (*MOOD II: Haze on Earth*), glowing DOS 6.22 80×25 text screen, bright 1994 Desktop/Write document, and CRT Standby, plus 2nd-floor window (`3.5 m`) overlooking San Daniele del Friuli terracotta roofs, historic façades, stone campanile, streetlamps, and Friulian Prealps horizon.
- [x] Unlocks radiant-screen optics: light-on-dark phosphor halation, astigmatism/OS diplopia doubling glowing lines, dark-room photopic CRT vs scotopic room contrast (`T` Night + `L` OFF), and `+13/+17 D` / presbyopia / `Vuarbit Grant` intermediate IOL focus showcase.

### P10 — Polish & WebXR Dual-Eye Stereo VR (v1)
- [x] Mobile touch UX: tap-to-grab, direct drag/pinch/rotate inspection, comic tap-flip, 2-finger pinch-to-lean, contextual `Grab`/`Posa` & `Rest` bar actions, outside-tap Settings dismiss, auto-fullscreen + toggle, portrait rotate guard, and zero passive glasses slip on touch.
- [x] Shareable preset & custom URLs (`?preset=<id>`, `scene`, `tod`, `lights`, `glasses`/`slot`) + Open Graph / Twitter Card metadata & `1200×630` preview.
- [x] WebXR / stereo VR headset dual-eye rendering mode (true independent OD/OS optics, angular frustum calibration, monocular spectacle frames, physical non-dominant strabismus + Focus suppression, full conjugate nystagmus, Quest Touch controllers, and zero-dependency `dev:xr` HTTPS workflow).
- [x] **Car Passenger shadow polish**: cast complete shadows across tree trunks/crowns and vehicle wheels/bumpers, extend shadow frustum past fog distance to stop pop-in, and refresh shadows every frame in `Car Passenger` so fast-moving traffic and trees never detach from their shadows.
- [x] **Neural / amblyopic Low Vision (`20/200` & `VOS`) overhaul**: decouple **neural resolution & crowding loss ("seeing less" / inability to resolve detail)** from **optical refractive blur** — model spatial crowding, high-frequency detail suppression, and contrast sensitivity drop instead of heavy Gaussian/CoC bokeh.

### P11 — VR Comfort Polish & Next-Gen Clinical Realism
- [x] **Pause Quest 2D canvas behind welcome card**: stop continuous WebGL rendering on Quest Browser 2D flat panel until the user enters VR or interacts (debounced single-frame static resize redraw while paused), and removed `questFlatSkip` in `src/main.js`.
- [x] **6-DoF VR clipping guard & seated clearance**: smooth fade-to-black (`uVrClipFade`) when the physical HMD approaches or enters desks, car seatbacks/headrests/dash/roof, walls, or ceilings (`computeVrClipFade`), with tuned seated `xrPosition` clearances and 3D `vrClipBoxes` across all 5 scenes.
- [x] **In-VR 3D quick-settings panel (v2)**: compact diegetic floating 3D panel (`src/xr_panel.js`) rendered in a post-shader pathology-immune overlay pass, toggled via `Left Grip + X` chord (deferred `Left Grip` Focus release prevents misfires), and operated with the right-controller laser + Trigger to switch Preset, single-condition Severity (`−`/`+`), Scene, unilateral Eyes (`Both` / `OD only` / `OS only` for clinically lateralizable conditions), Daylight, Lights, Glasses, Compare Normal, Quest Touch `Controls` reference view, or Exit VR.
- [x] **Per-eye asymmetric clinical conditions (OD / OS independent)**: optional `Both | OD (R) | OS (L)` eye-scope toggle in Settings (with live 2D single-eye preview) unlinking OD & OS lateralizable pathologies (`glaucoma`, `amd`, `cataract`, `diabeticRetinopathy`) and refraction (`myopiaD`, `presbyopiaD`, `astigmatismD`, `astigmatismAxisDeg`) with `os_*` shareable URL + `localStorage` persistence and independent per-eye stereo WebXR rendering.
- [x] **VR interaction polish**: subtle right-controller laser/aim indicator with interactive target highlight, stereo-centered VR held-object distance (`0.38 m` / `0.28 m` aphakic), and gaze-assisted VR booklet page flipping.

### P12 — New Scenes & Features
- [x] **Foggy Morning (*Mattina Nebbiosa*) 4th daytime weather preset**: low-contrast Friulian mist (`fogNear`/`fogFar` tightened, milky sunless sky, daytime headlights & illuminated bus signs, zero particle GPU overhead) as a daytime contrast-sensitivity & whiteout baseline for Cataracts, Glaucoma, AMD, and Ocular Albinism across outdoor & windowed scenes, synced TOD clocks across scenes (Classroom wall clock, Computer CRT & Campanile, Car stereo LCD, Bus Stop *Farmacia* alternating LED clock/°C), plus Bus Stop pedestrian peer separation.

---

## Next Up

### P13 — Maybe / Minor Polish
- [ ] **Closed-eyelid emitter balance (`Car Passenger` sun vs hood, `Computer` CRT)**: calibrate closed-eyelid light-field weighting so the small direct `sunDisk` always reads brighter than the wide car-hood specular reflection and an active CRT screen glows more strongly through closed lids without blowing out sunlit walls/sky (requires measuring live linear HDR values or separating true emissive emitters from reflected surfaces).
