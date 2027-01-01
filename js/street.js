import * as THREE from 'three';
import {
  createAsphaltTextures,
  createSidewalkTextures,
  createBuildingFacadeTextures,
  createShopSignTexture,
  createAwningTexture,
} from './textures.js';

export const ARENA_BOUNDS = {
  halfWidth: 9.2,   // playable X: [-9.2, 9.2] (road + sidewalks)
  halfLength: 24.0, // playable Z: [-24, 24]
  roadHalfWidth: 5.4,
  sidewalkHeight: 0.16,
};

function createDuskSkyDome() {
  const skyGeo = new THREE.SphereGeometry(180, 36, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x283562) },
      upperMidColor: { value: new THREE.Color(0x6e4e7a) },
      lowerMidColor: { value: new THREE.Color(0xd2725c) },
      horizonColor: { value: new THREE.Color(0xffb56b) },
      sunDir: { value: new THREE.Vector3(-0.28, 0.16, -0.94).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 upperMidColor;
      uniform vec3 lowerMidColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, lowerMidColor, smoothstep(0.0, 0.16, h));
        col = mix(col, upperMidColor, smoothstep(0.14, 0.42, h));
        col = mix(col, topColor, smoothstep(0.38, 0.85, h));

        // Soft sunset clouds band
        if (h > 0.03 && h < 0.65) {
          vec2 uv = dir.xz / (h + 0.25) * 1.4;
          float n = noise(uv * 1.5) * 0.6 + noise(uv * 3.4) * 0.4;
          float cloudMask = smoothstep(0.48, 0.78, n) * smoothstep(0.03, 0.14, h) * (1.0 - smoothstep(0.35, 0.65, h));
          vec3 cloudCol = mix(vec3(0.48, 0.34, 0.48), vec3(1.0, 0.72, 0.48), smoothstep(0.0, 0.22, 0.25 - h));
          col = mix(col, cloudCol, cloudMask * 0.55);
        }

        // Warm golden sun glow
        float sunAmt = max(dot(dir, sunDir), 0.0);
        col += vec3(1.0, 0.72, 0.38) * pow(sunAmt, 10.0) * 0.55;
        col += vec3(1.0, 0.86, 0.62) * pow(sunAmt, 48.0) * 0.75;
        col += vec3(1.0, 0.96, 0.86) * pow(sunAmt, 260.0) * 1.3;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(skyGeo, skyMat);
}

function createSkylineBuildingTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#473a54';
  ctx.fillRect(0, 0, 128, 256);

  // Subtle horizontal floor bands & sparse warm office lights
  for (let y = 12; y < 248; y += 14) {
    ctx.fillStyle = 'rgba(28, 22, 38, 0.35)';
    ctx.fillRect(0, y, 128, 2);
    for (let x = 10; x < 118; x += 16) {
      const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const r = h - Math.floor(h);
      if (r < 0.28) {
        ctx.fillStyle = r < 0.18 ? '#ffcf88' : '#b8d8ff';
        ctx.fillRect(x, y + 4, 8, 6);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildDuskStreet(scene) {
  const group = new THREE.Group();
  scene.add(group);

  // Soft warm-violet dusk atmospheric haze (lets distant skyline & road read naturally)
  scene.fog = new THREE.FogExp2(0x7c5a6c, 0.0092);
  group.add(createDuskSkyDome());

  // Lighting: bright, natural golden-hour dusk balance
  const hemi = new THREE.HemisphereLight(0xc2a8d8, 0x765e54, 1.38);
  group.add(hemi);

  // Main low-angle sunset key light angled to rake across building facades AND illuminate the road
  const sun = new THREE.DirectionalLight(0xffb46e, 3.15);
  sun.position.set(-16, 20, -28);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 4;
  sun.shadow.camera.far = 96;
  sun.shadow.camera.left = -28;
  sun.shadow.camera.right = 28;
  sun.shadow.camera.top = 32;
  sun.shadow.camera.bottom = -32;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  group.add(sun);

  // Cool twilight sky bounce from right/front-camera side (lights opposite facades & player back)
  const fill = new THREE.DirectionalLight(0xa2b8ee, 1.15);
  fill.position.set(18, 15, 26);
  group.add(fill);

  // Gentle warm street-level bounce from behind camera so road texture & character silhouettes read cleanly
  const backBounce = new THREE.DirectionalLight(0xffc994, 0.72);
  backBounce.position.set(-6, 9, 28);
  group.add(backBounce);

  // Asphalt road with visible aggregate grain, bump, and dusk specular response
  const asphaltTex = createAsphaltTextures();
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex.map,
    roughnessMap: asphaltTex.roughnessMap,
    bumpMap: asphaltTex.bumpMap,
    bumpScale: 0.028,
    roughness: 0.76,
    metalness: 0.08,
  });
  const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 68), roadMat);
  roadMesh.rotation.x = -Math.PI / 2;
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // Road markings: crisp dashed yellow center line, white edge lines, crosswalks
  const yellowLineMat = new THREE.MeshStandardMaterial({
    color: 0xf2ba44,
    roughness: 0.72,
    metalness: 0.04,
  });
  const whiteLineMat = new THREE.MeshStandardMaterial({
    color: 0xeceae2,
    roughness: 0.72,
    metalness: 0.04,
  });

  for (let z = -26; z <= 26; z += 4.4) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 2.2), yellowLineMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(0, 0.012, z);
    dash.receiveShadow = true;
    group.add(dash);
  }
  for (const sx of [-4.75, 4.75]) {
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 62), whiteLineMat);
    edge.rotation.x = -Math.PI / 2;
    edge.position.set(sx, 0.012, 0);
    edge.receiveShadow = true;
    group.add(edge);
  }
  // Two crosswalks near north/south ends of the playable street
  for (const cz of [-15.5, 14.5]) {
    for (let x = -4.0; x <= 4.0; x += 0.95) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 2.8), whiteLineMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(x, 0.015, cz);
      stripe.receiveShadow = true;
      group.add(stripe);
    }
  }

  // Sidewalks + Curbs + Japanese tactile yellow paving strip (left and right)
  const swTex = createSidewalkTextures();
  const swMat = new THREE.MeshStandardMaterial({
    map: swTex.map,
    roughnessMap: swTex.roughnessMap,
    bumpMap: swTex.bumpMap,
    bumpScale: 0.035,
    roughness: 0.82,
    metalness: 0.05,
  });
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0x9b968f,
    roughness: 0.84,
  });
  const tactileMat = new THREE.MeshStandardMaterial({
    color: 0xd8b23c,
    roughness: 0.78,
  });

  for (const side of [-1, 1]) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(4.8, ARENA_BOUNDS.sidewalkHeight, 68), swMat);
    sw.position.set(side * 7.8, ARENA_BOUNDS.sidewalkHeight * 0.5, 0);
    sw.receiveShadow = true;
    sw.castShadow = false;
    group.add(sw);

    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.24, ARENA_BOUNDS.sidewalkHeight + 0.02, 68), curbMat);
    curb.position.set(side * 5.42, (ARENA_BOUNDS.sidewalkHeight + 0.02) * 0.5, 0);
    curb.receiveShadow = true;
    group.add(curb);

    const tactile = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 64), tactileMat);
    tactile.rotation.x = -Math.PI / 2;
    tactile.position.set(side * 6.08, ARENA_BOUNDS.sidewalkHeight + 0.008, 0);
    tactile.receiveShadow = true;
    group.add(tactile);
  }

  // Storefront buildings along both sides of the street (real proportions + 3D architectural relief)
  const facadeMaterials = [0, 1, 2, 3].map((idx) => {
    const t = createBuildingFacadeTextures(idx);
    return new THREE.MeshStandardMaterial({
      map: t.map,
      emissiveMap: t.emissiveMap,
      emissive: new THREE.Color(0xffbe74),
      emissiveIntensity: 0.92,
      roughnessMap: t.roughnessMap,
      roughness: 0.82,
      metalness: 0.14,
    });
  });

  const roofMat = new THREE.MeshStandardMaterial({ color: 0x4b4a52, roughness: 0.9 });
  const sideWallMat = new THREE.MeshStandardMaterial({ color: 0x76706d, roughness: 0.88 });
  const ledgeMat = new THREE.MeshStandardMaterial({ color: 0x67615e, roughness: 0.82, metalness: 0.08 });
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x51555e, roughness: 0.5, metalness: 0.55 });

  const shopDefs = [
    { name: '拉麵', bg: '#b82e24', awning: '#a6261f' },
    { name: '電器', bg: '#1e5b94', awning: '#215482' },
    { name: '古書', bg: '#4e6b48', awning: '#3c5737' },
    { name: '喫茶', bg: '#7a492b', awning: '#6b3e22' },
    { name: '藥局', bg: '#217867', awning: '#1f6c5d' },
    { name: '居酒屋', bg: '#8f293c', awning: '#7a2030' },
    { name: '便利', bg: '#2d6ea3', awning: '#266190' },
    { name: '遊戲', bg: '#5a3585', awning: '#4c2c73' },
  ];

  const buildingDepth = 8.4;
  let shopIdx = 0;

  for (const side of [-1, 1]) {
    let zCursor = -28;
    while (zCursor < 28) {
      const width = 6.2 + ((shopIdx * 1.7) % 2.6);
      const height = 9.5 + ((shopIdx * 2.9) % 6.2);
      const centerZ = zCursor + width * 0.5;
      const centerX = side * (ARENA_BOUNDS.halfWidth + 0.6 + buildingDepth * 0.5);

      const facadeMat = facadeMaterials[shopIdx % facadeMaterials.length];
      // Apply facade only on street-facing side
      const mats =
        side === -1
          ? [facadeMat, sideWallMat, roofMat, roofMat, sideWallMat, sideWallMat]
          : [sideWallMat, facadeMat, roofMat, roofMat, sideWallMat, sideWallMat];

      const bMesh = new THREE.Mesh(new THREE.BoxGeometry(buildingDepth, height, width - 0.18), mats);
      bMesh.position.set(centerX, height * 0.5, centerZ);
      bMesh.castShadow = true;
      bMesh.receiveShadow = true;
      group.add(bMesh);

      // Rooftop AC unit / parapet detail
      const ac = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 1.3), roofMat);
      ac.position.set(centerX - side * 2.2, height + 0.42, centerZ + 0.8);
      ac.castShadow = true;
      group.add(ac);

      const shop = shopDefs[shopIdx % shopDefs.length];
      const faceX = side * (ARENA_BOUNDS.halfWidth + 0.62);

      // 3D architectural relief: floor cornice ledges, rooftop parapet, side drainpipe
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, width - 0.12), ledgeMat);
      parapet.position.set(faceX - side * 0.14, height - 0.1, centerZ);
      parapet.castShadow = true;
      parapet.receiveShadow = true;
      group.add(parapet);

      for (const ly of [4.45, 7.6]) {
        if (ly < height - 1.2) {
          const ledge = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, width - 0.2), ledgeMat);
          ledge.position.set(faceX - side * 0.12, ly, centerZ);
          ledge.castShadow = true;
          ledge.receiveShadow = true;
          group.add(ledge);
        }
      }

      const drainpipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, height - 0.4, 8), pipeMat);
      drainpipe.position.set(faceX - side * 0.1, height * 0.5, centerZ - width * 0.46);
      group.add(drainpipe);

      // Storefront striped awning
      const awningTex = createAwningTexture(shop.awning);
      const awningMat = new THREE.MeshStandardMaterial({
        map: awningTex,
        roughness: 0.85,
      });
      const awning = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.12, width * 0.72), awningMat);
      awning.position.set(faceX - side * 0.62, 3.15, centerZ);
      awning.rotation.z = side * 0.28;
      awning.castShadow = true;
      awning.receiveShadow = true;
      group.add(awning);

      // Horizontal shop sign above awning
      const hSignTex = createShopSignTexture(shop.name, shop.bg, '#fff8ee', false);
      const hSignMat = new THREE.MeshStandardMaterial({
        map: hSignTex,
        emissiveMap: hSignTex,
        emissive: new THREE.Color(0xfff1dc),
        emissiveIntensity: 0.55,
        roughness: 0.4,
      });
      const hSign = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.92, Math.min(3.4, width * 0.56)), hSignMat);
      hSign.position.set(faceX - side * 0.12, 3.85, centerZ);
      group.add(hSign);

      // Protruding vertical neon/lightbox sign on alternating buildings
      if (shopIdx % 2 === 0) {
        const vSignTex = createShopSignTexture(shop.name, shop.bg, '#ffffff', true);
        const vSignMat = new THREE.MeshStandardMaterial({
          map: vSignTex,
          emissiveMap: vSignTex,
          emissive: new THREE.Color(0xffe6c4),
          emissiveIntensity: 0.75,
          roughness: 0.35,
        });
        const vSign = new THREE.Mesh(new THREE.BoxGeometry(0.88, 2.5, 0.22), vSignMat);
        vSign.position.set(faceX - side * 0.55, 5.8, centerZ + width * 0.25);
        vSign.castShadow = true;
        group.add(vSign);
      }

      zCursor += width;
      shopIdx++;
    }
  }

  // Street end barriers (realistic roadwork barricades & distant street continuation)
  const distantRoad = new THREE.Mesh(new THREE.PlaneGeometry(12, 90), roadMat);
  distantRoad.rotation.x = -Math.PI / 2;
  distantRoad.position.set(0, -0.01, -60);
  group.add(distantRoad);

  const barricadeStripeMat = new THREE.MeshStandardMaterial({ color: 0xe39b24, roughness: 0.6 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x2e3138, roughness: 0.55, metalness: 0.6 });
  for (const endZ of [-ARENA_BOUNDS.halfLength - 0.35, ARENA_BOUNDS.halfLength + 0.35]) {
    for (let x = -4.2; x <= 4.2; x += 2.8) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.34, 0.14), barricadeStripeMat);
      rail.position.set(x, 0.85, endZ);
      rail.castShadow = true;
      group.add(rail);
      for (const lx of [-0.95, 0.95]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.05, 8), darkMetalMat);
        leg.position.set(x + lx, 0.52, endZ);
        group.add(leg);
      }
    }
  }

  // Utility poles + sagging overhead power lines + warm dusk streetlights
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x4b4a4e, roughness: 0.82, metalness: 0.2 });
  const wireMat = new THREE.LineBasicMaterial({ color: 0x1a1820, transparent: true, opacity: 0.78 });
  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff0c8,
    emissive: new THREE.Color(0xffb85c),
    emissiveIntensity: 2.2,
  });

  const poleZs = [-21, -7, 7, 21];
  for (const side of [-1, 1]) {
    const poleX = side * 5.75;
    const poleTops = [];

    poleZs.forEach((pz, idx) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 8.6, 10), poleMat);
      pole.position.set(poleX, 4.3, pz);
      pole.castShadow = true;
      pole.receiveShadow = true;
      group.add(pole);

      // Crossbar for power lines
      const crossbar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.1), darkMetalMat);
      crossbar.position.set(poleX, 7.9, pz);
      group.add(crossbar);
      poleTops.push(new THREE.Vector3(poleX, 7.9, pz));

      // Streetlight arm extending over the road
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.08), darkMetalMat);
      arm.position.set(poleX - side * 0.78, 6.2, pz);
      group.add(arm);

      const lampHead = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.24), darkMetalMat);
      lampHead.position.set(poleX - side * 1.5, 6.18, pz);
      group.add(lampHead);

      const bulb = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.18), lampGlowMat);
      bulb.rotation.x = Math.PI / 2;
      bulb.position.set(poleX - side * 1.5, 6.11, pz);
      group.add(bulb);

      // Add warm point lights on alternating poles for realistic pools of light (budgeted for high FPS)
      if ((idx + (side > 0 ? 1 : 0)) % 2 === 0) {
        const pt = new THREE.PointLight(0xffbe68, 22, 20, 1.5);
        pt.position.set(poleX - side * 1.5, 5.6, pz);
        group.add(pt);
      }
    });

    // Overhead sagging wires along each side
    for (let i = 0; i < poleTops.length - 1; i++) {
      const a = poleTops[i];
      const b = poleTops[i + 1];
      for (const offset of [-0.55, 0, 0.55]) {
        const pts = [];
        const segs = 10;
        for (let s = 0; s <= segs; s++) {
          const t = s / segs;
          const sag = Math.sin(t * Math.PI) * 0.65;
          pts.push(
            new THREE.Vector3(
              a.x + offset,
              a.y - sag,
              THREE.MathUtils.lerp(a.z, b.z, t)
            )
          );
        }
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        group.add(new THREE.Line(lineGeo, wireMat));
      }
    }
  }

  // Distant dusk city skyline with atmospheric perspective & subtle office lights
  const skylineTex = createSkylineBuildingTexture();
  const skylineNearMat = new THREE.MeshStandardMaterial({
    map: skylineTex,
    emissiveMap: skylineTex,
    emissive: new THREE.Color(0xffb86b),
    emissiveIntensity: 0.42,
    color: 0x6b5875,
    roughness: 0.92,
  });
  const skylineFarMat = new THREE.MeshStandardMaterial({
    color: 0x7c617d,
    roughness: 0.95,
  });
  for (const dir of [-1, 1]) {
    for (let i = -6; i <= 6; i++) {
      const h = 15 + ((Math.abs(i) * 7 + (dir > 0 ? 3 : 0)) % 24);
      const w = 6.5 + (Math.abs(i) % 4) * 2.0;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, 8), skylineNearMat);
      tower.position.set(i * 9.2, h * 0.5, dir * (56 + (Math.abs(i) % 3) * 8));
      group.add(tower);
    }
    for (let i = -5; i <= 5; i++) {
      const h = 24 + ((Math.abs(i * 3) + 5) % 26);
      const w = 9 + (Math.abs(i) % 3) * 2.5;
      const farTower = new THREE.Mesh(new THREE.BoxGeometry(w, h, 10), skylineFarMat);
      farTower.position.set(i * 13.5 + 4.5, h * 0.5, dir * (88 + (Math.abs(i) % 2) * 10));
      group.add(farTower);
    }
  }

  return { group, sun };
}
