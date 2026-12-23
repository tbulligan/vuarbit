# Vuarbit

Interactive first-person WebGL2 & WebXR low-vision & optics simulator featuring 15 clinical presets, 5 interactive 3D scenes, customizable corrective lenses, per-eye OD/OS conditions, and dynamic weather/daylight-to-night lighting.

![Vuarbit Bus Stop scene in Foggy Morning lighting with Glaucoma simulation](docs/bus-stop-foggy-glaucoma.jpg)

## Origin

Vuarbit began as a clinical reconstruction of my own vision—from childhood bilateral aphakia (`+13/+17 D` executive bifocals, manifest latent nystagmus, and diplopia) to adult monofocal intraocular lenses (IOLs)—alongside fatigue-modulated high-frequency tinnitus, calibrated from clinical records and lived mechanics such as sliding heavy lenses down the nose to focus fine print, squinting through pinholes, or spending mental effort—at the cost of fatigue—to steady nystagmus and dampen double vision. It has since grown into a general-purpose low-vision simulator covering common ocular and refractive conditions for educators, clinicians, developers, and families.

## Scenes (5)

- **1990s Classroom** (`Classroom`): Walkable and seated Italian middle-school classroom with classmates, `3.8 m` blackboard, `0.5 cm` squared workbook, and pickable/rotatable desk props (pencil, eraser, pencil case, ruler, sharpener).
- **Car Passenger** (`Car Passenger`): Seated LHD cabin cruising a curving hillside road in Friuli, Italy with wet-road speculars, passing route signage, irregular oncoming HDR headlights, taillights, own twin warm-halogen low beams, foggy-morning/daylight/dusk/night lighting, articulated driver, and a pickable, 3D-flippable 1990s Bonelli-format comic book (*"Dilan Cjan — Aganis!"*, localized in `EN` / `IT` / `NL`).
- **Bus Stop** (`Bus Stop`): Walkable 1994 downtown street scene (Friuli, Italy) & ATM bus shelter with `14 cm` granite curb step, zebra crosswalk, `36 s` vehicle & pedestrian traffic signals, approaching orange urban buses (routes `1/2/3/7/8/9`), backlit shelter timetable, pickable pocket timetable, animated pedestrians, shopfronts, and a hilltop castle vista (stylised recreation, not a surveyed replica).
- **Computer** (`Computer`): Walkable 1994 study starting seated on a 5-star swivel chair at a curved 15" radiant CRT monitor (`0.65 m`) cycling 4 live modes via `LMB` right/left (*"MOOD II: Haze on Earth"* 2.5D raycaster, DOS 6.22 prompt, 1994 Desktop/Write, Standby), dynamic phosphor desk spill, toggleable desk lamp (`L`), 486DX2-66 PC, pickable 3.5" floppy disk, empty hot-cocoa mug, shelf flippable *MOOD II* manual, and a 2nd-floor window vista over a stylised hilltop town in Friuli.
- **1990s Optometry Exam Room** (`Exam Room`): Angular-calibrated `4.0 m` backlit ETDRS/Snellen acuity chart with duochrome bar, Pelli-Robson contrast chart, Amsler grid, Machado-calibrated Ishihara plates, pickable near Jaeger/Amsler/Ishihara cards, and a toggleable HDR point-light glare lamp.

## Presets & Optical Engine

- **Profiles (`Frut`, `Grant`, `Normal Vision`, + `Custom`)**:
  - `Frut` (childhood bilateral aphakia): `+13/+17 D` amber executive bifocal with zero accommodation, pincushion magnification, ring scotoma, nose-slip near loupe (`Space`/`Shift`), residual astigmatism and higher-order aberrations (glare, halos, light streaks), `OD 0.70 / OS 0.15` diplopia, MLN with Alexander's Law & Focus fatigue reserve, floaters, phosphenes, and dual-tone tinnitus (`M` to mute).
  - `Grant` (adult pseudophakic IOLs): Fixed focal plane with mild IOL night halos/positive dysphotopsia, dual-tone tinnitus (`M` to mute), and a 3-glasses cycle (`Z`: Distance / Computer / Off-the-shelf Reading / Off).
  - Single saved `Custom` profile (`localStorage`) with diff-only shareable URLs.
- **Ocular Conditions (7, 0–100% linear-HDR calibrated)** & **Per-Eye `OD / OS` Scope**:
  - Glaucoma (Crabb 2013), retinal-locked Wet AMD, Cataracts, Diabetic Retinopathy, Retinitis Pigmentosa (with low-lux nyctalopia), Ocular Albinism (`3.8 Hz` nystagmus, photophobia glare, and wrap-around tinted Rx sunglasses), and Color Vision Deficiency (Machado 2009: Protan, Deutan, Tritan, Achromatopsia).
  - Optional `Both | OD (R) | OS (L)` eye-scope toggle in Settings (with live 2D single-eye preview and `os_*` shareable URLs) unlinking lateralizable pathologies (Glaucoma, Wet AMD, Cataracts, Diabetic Retinopathy) and refraction between right and left eyes—rendered independently per eye in WebXR stereo VR.
- **Refraction & Unified Lens Engine**:
  - `Myopia (-4 D)`, `Astigmatism`, `Presbyopia`, `Deuteranopia`, `Achromatopsia`, and `Low Vision (20/200)` presets plus MAR-calibrated separable acuity blur, customizable lens profiles (`Aphakic Bifocal`, `Pseudophakic IOL`, `Single-Vision`, `Bifocal` D-segment, `Progressive`, `Tinted Sunglasses`, `None`), frame shape/color, Jackson cross-cylinder toric blur, pupil-dilated DoF/CoC, `Hold-C` anisotropic slit squint, eye-before-head gaze with Prentice prism, and scotopic/mesopic lighting (`Foggy Morning` / `Sunny Day` / `Dusk` / `Night` + `Lights ON/OFF`, fixed clinical lane in `Exam Room`).
- **Audio, Mobile, WebXR & Localization**:
  - Web Audio API dual-tone tinnitus synthesizer (`E7` / `C9`) plus procedural paper-flip and CRT-switch foley, touch-device Mobile Observer Mode (touch-drag look + compact action bar), **WebXR (`immersive-vr`) dual-eye stereo VR** (independent OD/OS optics, physical non-dominant strabismus + Focus suppression, conjugate nystagmus, diegetic floating 3D quick-settings panel with laser pointer, 6-DoF clipping fade-to-black guard, Quest Touch controllers), and live `EN` / `IT` / `NL` UI localization.

## Controls

| Key / Input | Action |
| --- | --- |
| Click canvas | Lock cursor for mouse look & enable Web Audio |
| `WASD` / Arrows | Walk (standing), shift posture (seated), or move held object in view |
| `E` / `Q` or Mouse Wheel | Lean forward/back or adjust held object distance |
| `X` | Sit / stand (Classroom, Bus Stop, Computer & Exam Room) |
| `G` | Grab / put down desk props, near-vision cards, comic book, pocket timetable, floppy disk, cocoa mug, or manual |
| `LMB` | Flip held comic book / manual pages or cycle CRT screen modes (right = next, left = prev) |
| `RMB` drag | Rotate held object for close-up inspection |
| `F` | Toggle `Focus` ON / OFF (curbs MLN & softens OS competition at fatigue cost) |
| `C` (hold) | Slit squint (anisotropic vertical pinhole blur reduction at rapid fatigue cost) |
| `Space` / `Shift` (hold) | Slide glasses up (`Space`, pins at `0 mm`) or down (`Shift`, up to `14 mm` aphakic near loupe) |
| `Z` | Toggle glasses ON / OFF (or cycle `Grant` Distance / Computer / Reading / Off) |
| `N` | Cycle to next 3D scene |
| `I` / `O` | Cycle previous / next clinical preset |
| `L` | Toggle ceiling lights, shop lights, or desk lamp ON / OFF |
| `T` | Cycle Time of Day (`Foggy Morning` / `Sunny Day` / `Dusk` / `Night`; fixed in `Exam Room`) |
| `P` | Open / close Visual Settings, Presets & Scenes drawer |
| `R` | Close / rest eyes (opaque eyelids; recovers fatigue) |
| `V` | Toggle Normal Vision comparison mode (and reset fatigue) |
| `M` | Mute / unmute tinnitus & foley audio |
| `H` | Toggle bottom-left Help keymap legend |
| `F11` | Toggle browser fullscreen |

### WebXR (Meta Quest 3S / Touch Controllers)

| Input | Action |
| --- | --- |
| **Enter VR** (top-right pill) | Start `immersive-vr` stereo session (shown only on WebXR-capable browsers) |
| **Left Stick** | Walk (standing), pan desk (seated), or move held object |
| **Right Stick** | `30°` snap-turn / rotate held object (X) · lean / held distance (Y) |
| **Right Trigger** / **Left Trigger** | Grab / flip comic or manual / cycle CRT mode / select VR panel button · put back held object |
| **Right Grip** (hold) / **Left Grip** | Slit squint (`C`) · toggle `Focus` (`F`) |
| **Left Grip + X** | Toggle floating 3D quick-settings panel (Preset, Severity, Scene, Both/OD/OS Eyes, Daylight, Lights, Glasses, Compare, Controls, Exit VR) |
| **A** / **B** | Toggle or cycle glasses (`Z`) · toggle Normal Vision compare (`V`) |
| **X** / **Y** | Cycle Time of Day (`T`) · toggle Rest / closed eyelids (`R`) |
| **Left Stick Click** / **Right Stick Click** | Toggle Lights (`L`) · toggle Sit / Stand (`X`) |
| **Meta / Oculus button** | Exit VR back to 2D Settings drawer |

## Setup & Running (micromamba + Vite)

```bash
micromamba env create -f environment.yml
micromamba run -n vuarbit npm install
micromamba run -n vuarbit npm run dev
```

To test WebXR on a Meta Quest over local Wi-Fi (generates a gitignored self-signed cert in `.certs/` so Quest Browser exposes `navigator.xr`; accept the warning once):

```bash
micromamba run -n vuarbit npm run dev:xr
```

To test 2D flat mode from a phone on your local Wi-Fi (keeps default `127.0.0.1` loopback config intact; serves both desktop `localhost:5173` and phone `<lan-ip>:5173`):

```bash
micromamba run -n vuarbit npm run dev -- --host --port 5173
```

Run checks and production build:

```bash
micromamba run -n vuarbit npm test
micromamba run -n vuarbit npm run build
```

## Vuarbit Ecosystem

| Target | Links | Best For |
| --- | --- | --- |
| **Vuarbit Web & Quest VR** *(this repo)* | [Live](https://vuarbit.bulligan.com/) · [GitHub](https://github.com/tbulligan/vuarbit) | Zero-install 3D clinical scenes & true dual-eye stereo OD/OS VR |
| **Vuarbit Vision Overlay** | [Chrome Web Store](https://chromewebstore.google.com/detail/vuarbit-vision-overlay/becncnncemhmmkcilhfbjepelccnllil) · [GitHub](https://github.com/tbulligan/vuarbit-ext) | Live web pages, design prototypes, and fullscreen video |
| **Vuarbit for ReShade** | [GitHub](https://github.com/tbulligan/vuarbit-reshade) | Single-player PC games and local dev builds with 3D depth |

## GitHub Pages Deployment

`vite.config.js` configures `base: './'` so `dist/` serves cleanly from any subpath (including `https://<user>.github.io/vuarbit/`) with no server-side dependencies.

## License & Contact

© 2026 Tomaso Bulligan. Licensed under the **[GNU General Public License v3.0](./LICENSE)** (`GPL-3.0-or-later`). Vuarbit is an educational and awareness simulator, not a medical or diagnostic device. Provided **as is**, without warranty of any kind.

Contact: [vuarbit@bulligan.com](mailto:vuarbit@bulligan.com)
