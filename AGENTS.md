# AGENTS.md — Vuarbit Architecture & Guardrails

## Session Workflow Rules

1. **Model & Swarm Check**: At the start of each request, verify whether the current model/swarm selection fits the task; if not, stop immediately and tell the user what to change.
2. **Clarify Before Editing**: Check prompt clarity and completeness before acting; ask concise clarifying questions first if anything is ambiguous or has conflicting interpretations.
3. **Commit Often, Review Milestones**: Commit small verified milestones frequently; run `/ponytail-review` before pushing or after multi-file architectural changes.

## Module Ownership & Contracts

- `src/i18n.js` (pure ES module, zero DOM/Three.js imports):
  - `LANGUAGES` (`en`, `it`, `nl`), `LANGUAGE_OPTIONS`, `TRANSLATIONS`, `normalizeLanguage(raw)`, `detectDefaultLanguage(navLang)`, `t(lang, key, vars)`.
- `src/personas.js` (pure ES module, zero DOM/Three.js imports):
  - `PERSONAS`, `SCENES`, `SETTING_SPECS`, `LENS_PROFILES`, `IOL_GLASSES_SLOTS`, `TIME_OF_DAY_PRESETS`, `getPersonaById(id)`, `getSceneById(id)`, `createDefaultVisualSettings()`, `sanitizeVisualSettings(partial)`, `sanitizeCustomName(raw)`, `encodeCustomProfileParams(settings, opts)`, `decodeCustomProfileParams(searchOrParams)`, `applyCustomProfile(state, profile)`, `resolveIolGlassesOptics(settings, slot, glassesOn)`, `applyPersona(state, id)`, `updateVisualSetting(state, key, value)`, `computeAcuityBlurUV(acuityDecimal)`, `formatSnellenAcuity(acuityDecimal)`, `hasSuppressionMechanics(settings)`, `computeAmbientLight(timeOfDay, lightsOn)`, `cycleTimeOfDay(current)`.
- `src/state.js` (pure ES module, zero DOM/Three.js imports):
  - Re-exports `src/personas.js` API; `createSimState(env)`, `detectTouchDevice(env)`, `computeAutoDprCap(env)`, `applyLookDelta(state, dx, dy, sens)`, `updateSimState(state, dt)`, `toggleGlasses(state)`, `computeOcclusionFromDistance(distMeters)`, `computeDiplopiaOffsetDeg(distMeters, settings)`, `computeMlnAngleDeg(...)`, `computeMlnFreqScale(...)`, `computeHeldRestOffset(zMeters, glassesOn, dominantEye)`, `computeMaxYaw(...)`, `computeDecompensation(fatigue)`.
- `src/scene.js` (owns helpers `src/scene/{classmates,classroom_exterior,props,player_shadow,scene_utils,vehicles}.js`), `src/scene/exam_room.js` (owns `src/scene/{exam_calibration,exam_charts}.js`), `src/scene/car_passenger.js` (owns `src/scene/{car_math,car_assets,comic_data,comic_book}.js`), `src/scene/downtown.js` (owns `src/scene/{downtown_math,downtown_assets}.js`), & `src/scene/computer.js` (owns `src/scene/{computer_crt,computer_assets,mood2_manual}.js`):
  - `createClassroomScene(renderer)`, `createExamRoomScene(renderer)`, `createCarPassengerScene(renderer)`, `createDowntownScene(renderer)`, and `createComputerScene(renderer)` -> `{ id, defaultMode, canStand?, farClip?, seatMaxYaw?, seatPanBounds?, seatLeanRange?, bounds, scene, deskPos, seatPose, standPose, pickables, colliders, getGroundY?, collidesDynamic?, getWorldClickCue?, onWorldClick?, updateScene(dt, state, camera), dispose() }` (dynamic `timeOfDay` + `lightsOn` lighting rigs; Exam Room adds 4.0 m backlit ETDRS + duochrome, Pelli-Robson, Amsler, Machado-calibrated Ishihara, pickable near Jaeger/Amsler/Ishihara cards, and Settings-toggleable HDR glare source; Car Passenger adds seated LHD cabin with articulated driver, looping outdoor 2-lane road, wet-road speculars, warm twin ECE low beams, irregular oncoming HDR headlights, taillights, sun, passing signs/trees, and pickable flippable 1990s Bonelli-format comic book *"Dilan Cjan — Aganis!"*; Downtown adds walkable 1990s Italian street & ATM bus shelter with 14 cm granite curb step, zebra crosswalk, 36 s red/amber/green vehicle & pedestrian signals, approaching orange buses with illuminated route signs `1/2/3/7/8/9`, backlit timetable, pickable pocket timetable/ticket, animated pedestrians, parked/moving cars, glowing shopfronts, and hilltop castle vista; Computer adds walkable 1994 study starting seated on a 5-star swivel chair at curved 15" radiant CRT (`0.65 m`) cycling 4 live modes via LMB right/left — 2.5D raycaster *"MOOD II: Haze on Earth"*, DOS 6.22 text, 1994 Desktop/Write, Standby — dynamic phosphor desk spill, 486DX2-66 PC with rear I/O, study door, desk lamp, pickable 3.5" floppy disk, empty hot-cocoa *"Dilan Cjan"* portrait mug, shelf flippable *MOOD II* instruction manual, and 2nd-floor hilltop town left-window vista with indoor↔window light adaptation).
- `src/controls.js`:
  - `createControls(domElement, state, sceneApi)` -> `{ update(dt, camera), setScene(nextSceneApi), toggleSeatMode(), toggleGrab(), dispose() }` (`P`/`Esc` drawer, live `V`/`Z`/`F`/`L`/`T`/`M` toggles inside and outside Pause menu; `G` grab; touch-drag look, tap-to-grab/move/pinch/rotate, 2-finger pinch-to-lean, and outside-tap drawer dismiss on touch devices locked seated across all scenes; respects `canStand` & `seatPanBounds`).
- `src/optics.js` & `src/shaders/vision.frag.glsl`:
  - `createOpticsRenderer(renderer, scene, waveformData)` -> `{ odCamera, render(dt, state), resize(w, h), setScene(nextScene, farClip), dispose() }`.
  - Single 4x MSAA full-res OD `WebGLRenderTarget` (`±0.029 m` by dominant eye) with `THREE.DepthTexture` (`near = 0.02`, `far = 30.0`), quarter-res separable Gaussian blur targets (`rtBlurH`/`rtBlurV`), constant-angle dominant-derived diplopia, 5.5 Hz MLN + 3.8 Hz albinism nystagmus, unified lens profiles (`aphakic_bifocal`, `pseudophakic_iol`, `single_vision`, `bifocal` D-segment, `progressive` semi-rimless, `sunglasses`, `none`) with Jackson cross-cylinder toric optics, fixed-plane IOL positive dysphotopsia halos, & pupil-dilated DoF/CoC, and linear-HDR clinical conditions (Crabb 2013 glaucoma, retinal-locked Wet AMD, cataracts, Diabetic Retinopathy, Retinitis Pigmentosa nyctalopia, ocular albinism, Machado 2009 CVD, low-lux scotopic rod shift).
- `src/audio.js`:
  - `createTinnitusAudio()` -> `{ start(), update(state), dispose() }`.
- `src/hud.js`:
  - `createHud(rootElement, state, callbacks)` -> `{ update(state), dispose() }` (telemetry + compact touch Mobile Observer action bar).
- `src/settings.js`:
  - `createSettingsDrawer(rootElement, initialState, callbacks)` -> `{ sync(state), dispose() }` (strictly safe DOM, zero inline styles).
- `src/main.js`:
  - Bootstraps renderer, lazy dynamic `import()` per-scene loader, waveform JSON load (with fallback), simulation loop, and resize/cleanup handlers.

## Strict Rules

1. **Privacy**: Keep simulator UI and presets universal and anonymized under **Vuarbit** (no biography or personal identifiers in UI/presets). Author attribution (`Tomaso Bulligan`) and support email (`vuarbit@bulligan.com`) are allowed in `LICENSE`, `README.md`, and the support contact constant; never commit clinic/doctor names, medical records, local filesystem paths, raw video recordings, or personal images.
2. **Security**: Strict CSP (`default-src 'self'; script-src 'self'; style-src 'self'; ...`). Build all HUD DOM strictly via `document.createElement`, `textContent`, and `replaceChildren`; disallow raw HTML injection or dynamic script evaluation.
3. **Ponytail**: Keep implementations lean, readable, and single-purpose. Mark deliberate simplifications with `// shortcut: <limit>, <when to upgrade>`.
