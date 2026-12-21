import * as THREE from 'three';

/** Authentic 1990s Italian street car body colors for cycling traffic on offscreen wrap. */
export const ITALIAN_CAR_PALETTE = Object.freeze([
  '#9c362e',
  '#d6d4cc',
  '#2c4a6b',
  '#4d5258',
  '#2d5a42',
  '#b8bec4',
  '#7d3038',
]);

/**
 * Shared 1990s Italian car geometry & materials reused across Car Passenger (P4) and Bus Stop (P8).
 * Single source of truth for sculpted cabin greenhouses, flush A/C-pillars, wing mirrors,
 * silver wheel hubs, front grilles, and Italian UD license plates.
 */
export function createSharedVehicleAssets({ carPlateTex, busPlateTex = null, withFlatShadows = false } = {}) {
  const wheelGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.20, 14);
  wheelGeo.rotateZ(Math.PI * 0.5);
  const hubGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.215, 12);
  hubGeo.rotateZ(Math.PI * 0.5);

  const assets = {
    trimMat: new THREE.MeshStandardMaterial({ color: '#222529', roughness: 0.78 }),
    glassMat: new THREE.MeshStandardMaterial({
      color: '#1b2634',
      roughness: 0.14,
      metalness: 0.55,
    }),
    wheelMat: new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.90 }),
    hubMat: new THREE.MeshStandardMaterial({ color: '#b4bcc2', roughness: 0.36, metalness: 0.65 }),
    wheelGeo,
    hubGeo,
    plateGeo: new THREE.PlaneGeometry(0.36, 0.09),
    plateMat: carPlateTex
      ? new THREE.MeshStandardMaterial({ map: carPlateTex, roughness: 0.45 })
      : new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.55 }),
    busPlateMat: busPlateTex ? new THREE.MeshStandardMaterial({ map: busPlateTex, roughness: 0.45 }) : null,
    carHeadGeo: new THREE.BoxGeometry(0.24, 0.14, 0.04),
    carTailGeo: new THREE.BoxGeometry(0.22, 0.13, 0.04),
    headHaloGeo: new THREE.PlaneGeometry(0.46, 0.30),
  };

  if (withFlatShadows) {
    assets.contactShadowMat = new THREE.MeshBasicMaterial({
      color: '#08090c',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    assets.carWetGeo = new THREE.PlaneGeometry(0.88, 6.0);
  }
  assets.dispose = () => {
    for (const key of ['wheelGeo', 'hubGeo', 'plateGeo', 'carHeadGeo', 'carTailGeo', 'headHaloGeo', 'carWetGeo']) {
      assets[key]?.dispose();
    }
    for (const key of ['trimMat', 'glassMat', 'wheelMat', 'hubMat', 'plateMat', 'busPlateMat', 'contactShadowMat']) {
      assets[key]?.dispose();
    }
  };
  return assets;
}

/**
 * Build a 1990s Italian car or commercial van ('hatch' | 'sedan' | 'van') facing +Z (facingSign = +1) or -Z (-1).
 * Callers attach scene-specific lamps, additive halos, and wet-road ribbons.
 */
export function buildItalianCarBody({
  bodyColor,
  kind = 'hatch',
  facingSign = 1,
  castShadow = true,
  shared,
  carWidth = 1.72,
}) {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.38, metalness: 0.38 });
  const isVan = kind === 'van';
  const isSedan = kind === 'sedan';
  const length = isVan ? 4.65 : isSedan ? 4.18 : 3.74;
  const width = isVan ? 1.88 : carWidth;
  const halfL = length * 0.5;

  const lower = new THREE.Mesh(new THREE.BoxGeometry(width, isVan ? 0.66 : 0.54, length), bodyMat);
  lower.position.y = isVan ? 0.58 : 0.50;
  lower.castShadow = castShadow;
  group.add(lower);

  if (isVan) {
    // Tall Italian commercial van (furgone) with steep framed windshield & wing mirrors
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(width - 0.06, 1.15, length * 0.76), bodyMat);
    cargo.position.set(0, 1.44, -facingSign * 0.34);
    cargo.castShadow = castShadow;
    const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(width - 0.18, 0.56, 0.05), shared.glassMat);
    cabGlass.position.set(0, 1.24, facingSign * (halfL - 0.78));
    cabGlass.rotation.x = facingSign > 0 ? -0.22 : 0.22;
    for (const sx of [-1, 1]) {
      const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.60, 0.08), bodyMat);
      aPillar.position.set(sx * (width * 0.5 - 0.07), 1.24, facingSign * (halfL - 0.78));
      aPillar.rotation.x = facingSign > 0 ? -0.22 : 0.22;
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.22, 0.09), shared.trimMat);
      mirror.position.set(sx * (width * 0.5 + 0.07), 1.16, facingSign * (halfL - 0.72));
      group.add(aPillar, mirror);
    }
    group.add(cargo, cabGlass);
  } else {
    const cabinLen = isSedan ? 1.98 : 2.18;
    const cabinZ = (isSedan ? -0.10 : -0.24) * facingSign;
    const cabinW = width - 0.24;
    const roofLen = cabinLen - 0.44;

    const cabinCore = new THREE.Mesh(new THREE.BoxGeometry(cabinW - 0.04, 0.46, roofLen), shared.glassMat);
    cabinCore.position.set(0, 1.00, cabinZ);
    cabinCore.castShadow = castShadow;
    const roofPanel = new THREE.Mesh(new THREE.BoxGeometry(cabinW, 0.06, roofLen + 0.04), bodyMat);
    roofPanel.position.set(0, 1.24, cabinZ);
    roofPanel.castShadow = castShadow;

    const windF = new THREE.Mesh(new THREE.BoxGeometry(cabinW - 0.14, 0.50, 0.05), shared.glassMat);
    windF.position.set(0, 0.99, cabinZ + facingSign * (roofLen * 0.5 + 0.11));
    windF.rotation.x = facingSign > 0 ? -0.44 : 0.44;

    const windR = new THREE.Mesh(new THREE.BoxGeometry(cabinW - 0.16, 0.48, 0.05), shared.glassMat);
    windR.position.set(0, 0.99, cabinZ - facingSign * (roofLen * 0.5 + 0.10));
    windR.rotation.x = facingSign > 0 ? 0.40 : -0.40;

    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(cabinW + 0.02, 0.46, 0.10), bodyMat);
    bPillar.position.set(0, 1.00, cabinZ);

    for (const sx of [-1, 1]) {
      const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.07), bodyMat);
      aPillar.position.set(sx * (cabinW * 0.5 - 0.04), 0.99, cabinZ + facingSign * (roofLen * 0.5 + 0.11));
      aPillar.rotation.x = facingSign > 0 ? -0.44 : 0.44;
      const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.50, 0.09), bodyMat);
      cPillar.position.set(sx * (cabinW * 0.5 - 0.04), 0.99, cabinZ - facingSign * (roofLen * 0.5 + 0.10));
      cPillar.rotation.x = facingSign > 0 ? 0.40 : -0.40;
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.09), shared.trimMat);
      mirror.position.set(sx * (width * 0.5 + 0.04), 0.84, cabinZ + facingSign * (roofLen * 0.5 + 0.16));
      group.add(aPillar, cPillar, mirror);
    }

    group.add(cabinCore, roofPanel, windF, windR, bPillar);
  }

  const bumperF = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, 0.16, 0.14), shared.trimMat);
  bumperF.position.set(0, 0.31, halfL - 0.02);
  bumperF.castShadow = castShadow;
  const bumperR = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, 0.16, 0.14), shared.trimMat);
  bumperR.position.set(0, 0.31, -(halfL - 0.02));
  bumperR.castShadow = castShadow;
  const sideTrim = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, 0.05, length - 0.45), shared.trimMat);
  sideTrim.position.set(0, 0.44, 0);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(width * 0.46, 0.14, 0.04), shared.trimMat);
  grille.position.set(0, isVan ? 0.72 : 0.58, facingSign * (halfL + 0.005));

  const plateF = new THREE.Mesh(shared.plateGeo, shared.plateMat);
  plateF.position.set(0, 0.32, facingSign * (halfL + 0.056));
  if (facingSign < 0) plateF.rotation.y = Math.PI;
  const plateR = new THREE.Mesh(shared.plateGeo, shared.plateMat);
  plateR.position.set(0, isVan ? 0.50 : 0.49, -facingSign * (halfL + 0.012));
  if (facingSign > 0) plateR.rotation.y = Math.PI;
  group.add(bumperF, bumperR, sideTrim, grille, plateF, plateR);

  const wheelZ = halfL - 0.72;
  for (const wx of [-width * 0.47, width * 0.47]) {
    for (const wz of [-wheelZ, wheelZ]) {
      const wheel = new THREE.Mesh(shared.wheelGeo, shared.wheelMat);
      wheel.position.set(wx, 0.27, wz);
      wheel.castShadow = castShadow;
      const hub = new THREE.Mesh(shared.hubGeo, shared.hubMat);
      hub.position.set(wx, 0.27, wz);
      group.add(wheel, hub);
    }
  }

  return { group, bodyMat, length, width, halfL, lampY: isVan ? 0.78 : 0.58 };
}
