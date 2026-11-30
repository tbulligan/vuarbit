# Vuarbit

Interactive first-person WebGL2 low-vision & optics simulator featuring 13 clinical presets, 3 interactive 3D scenes, customizable corrective lenses, and dynamic daylight-to-night lighting.

## Origin

Vuarbit began as a clinical reconstruction of my own vision—from childhood bilateral aphakia (`+13/+17 D` executive bifocals, manifest latent nystagmus, and diplopia) to adult monofocal intraocular lenses (IOLs)—alongside fatigue-modulated high-frequency tinnitus, calibrated from clinical records and lived mechanics such as sliding heavy lenses down the nose to focus fine print, or spending mental effort—at the cost of fatigue—to steady nystagmus and dampen double vision. It has since grown into a general-purpose low-vision simulator covering common ocular and refractive conditions for educators, clinicians, developers, and families.

## Scenes (3)

- **1990s Classroom**: Walkable and seated Italian middle-school classroom with classmates, chalkboard, 0.5 cm squared workbook, and pickable/rotatable desk props (pencil, eraser, pencil case, ruler, sharpener).
- **1990s Optometry Exam Room**: Angular-calibrated `4.0 m` backlit ETDRS/Snellen acuity chart with duochrome bar, Pelli-Robson contrast chart, Amsler grid, Machado-calibrated Ishihara plates, pickable near Jaeger/Amsler/Ishihara cards, and a toggleable HDR point-light glare source.
- **Car Passenger (Friuli Road)**: Seated LHD cabin on a looping 2-lane rural road with wet-road speculars, passing signage, oncoming HDR headlights, taillights, streetlights, and daylight/dusk/night lighting for motion, peripheral field, glare, and nyctalopia testing.

## Presets & Optical Engine

- **Profiles (`Frut`, `Grant`, `Normal Vision`, + `Custom`)**:
  - `Frut` (childhood bilateral aphakia): `+13/+17 D` amber executive bifocal with zero accommodation, pincushion magnification, ring scotoma, nose-slip near loupe (`Space`/`Shift`), residual astigmatism and higher-order aberrations (glare, halos, light streaks), `OD 0.70 / OS 0.15` diplopia, MLN with Alexander's Law & Focus fatigue reserve, floaters, phosphenes, and dual-tone tinnitus (`M` to mute).
  - `Grant` (adult pseudophakic IOLs): Fixed focal plane with mild IOL night halos/positive dysphotopsia, dual-tone tinnitus (`M` to mute), and a 3-glasses cycle (`Z`: Distance / Computer / Off-the-shelf Reading / Off).
  - Single saved `Custom` profile (`localStorage`) with diff-only shareable URLs.
- **Ocular Conditions (7, 0–100% linear-HDR calibrated)**:
  - Glaucoma (Crabb 2013), retinal-locked Wet AMD, Cataracts, Diabetic Retinopathy, Retinitis Pigmentosa (with low-lux nyctalopia), Ocular Albinism (`3.8 Hz` nystagmus + disability glare), and Color Vision Deficiency (Machado 2009: Protan, Deutan, Tritan, Achromatopsia).
- **Refraction & Unified Lens Engine**:
  - `Myopia (-4 D)`, `Astigmatism`, and `Presbyopia` presets plus customizable lens profiles (`Aphakic Bifocal`, `Pseudophakic IOL`, `Single-Vision`, `Bifocal` D-segment, `Progressive`, `None`), frame shape/color, Jackson cross-cylinder toric blur, pupil-dilated DoF/CoC, eye-before-head gaze with Prentice prism, and scotopic/mesopic lighting (`Sunny` / `Overcast` / `Dusk` / `Night` + `Lights ON/OFF`).
- **Mobile & Localization**:
  - Touch-device Mobile Observer Mode (touch-drag look + compact action bar) and live `EN` / `IT` / `NL` UI localization.

## Controls

| Key / Input | Action |
| --- | --- |
| Click canvas | Lock cursor for mouse look & enable Web Audio |
| `WASD` / Arrows | Walk (standing), shift posture (seated), or move held object in view |
| `E` / `Q` or Mouse Wheel | Lean forward/back (scroll up = lean in), or move held object closer/further |
| `X` | Sit / stand (Classroom & Exam Room) |
| `G` | Grab / put down desk or near-vision cards/props |
| `RMB` drag | Rotate held object for close-up inspection |
| `F` | Toggle `Focus` ON / OFF (curbs MLN & softens OS competition at fatigue cost) |
| `Space` / `Shift` (hold) | Slide aphakic glasses up (`Space`, pins at `0 mm`) or down (`Shift`, `0–14 mm` near loupe) |
| `Z` | Toggle glasses ON / OFF (or cycle `Grant` Distance / Computer / Reading / Off) |
| `L` | Toggle indoor ceiling lights or road streetlights ON / OFF |
| `T` | Cycle Time of Day (Sunny / Overcast / Dusk / Night) |
| `P` | Open / close Visual Settings, Presets & Scenes drawer |
| `R` | Close / rest eyes (opaque eyelids; recovers fatigue) |
| `V` | Toggle Normal Vision comparison mode (and reset fatigue) |
| `M` | Mute / unmute tinnitus |
| `H` | Toggle bottom-left Help keymap legend |
| `F11` | Toggle browser fullscreen |

## Setup & Running (micromamba + Vite)

```bash
micromamba env create -f environment.yml
micromamba run -n vuarbit npm install
micromamba run -n vuarbit npm run dev
```

Run checks and production build:

```bash
micromamba run -n vuarbit npm test
micromamba run -n vuarbit npm run build
```

## GitHub Pages Deployment

`vite.config.js` configures `base: './'` so `dist/` serves cleanly from any subpath (including `https://<user>.github.io/vuarbit/`) with no server-side dependencies.

## License & Contact

Copyright © 2026 Tomaso Bulligan. Provided for personal, educational, and non-commercial use only — see [LICENSE](./LICENSE). Vuarbit is an educational and awareness simulator, not a medical or diagnostic device.

Support, educational use, or commercial licensing: [vuarbit@bulligan.com](mailto:vuarbit@bulligan.com)
