import * as THREE from 'three';
import { ARENA_BOUNDS } from './street.js';

function makeExclamationSprite() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ff2a4b';
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#fff5d6';
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 80px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', 64, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(0.75, 0.75, 1);
  sp.visible = false;
  return sp;
}

function createCharacterAuraMaterial(accentColor) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(accentColor) },
      uOpacity: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        if (uOpacity <= 0.005) discard;
        // Soft vertical fade at top and bottom so there are no hard cylinder edges
        float vFade = smoothstep(0.0, 0.28, vUv.y) * (1.0 - smoothstep(0.62, 1.0, vUv.y));
        // Soft Fresnel rim emphasis
        float ndotv = clamp(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0, 1.0);
        float rim = pow(1.0 - ndotv, 1.75);
        // Rising psychic flame wisps
        float wisp = 0.65 + 0.35 * sin(vUv.x * 25.13 + sin(vUv.y * 8.0 - uTime * 7.0) * 2.0);
        float alpha = vFade * (0.25 + rim * 0.95) * wisp * uOpacity;
        vec3 col = mix(uColor, vec3(1.0), rim * 0.38);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function buildHumanoidRig({
  skinColor = 0xffdfc4,
  hairColor = 0x2c3246,
  jacketColor = 0x35476e,
  shirtColor = 0xf4f6fc,
  pantsColor = 0x2e364d,
  trimColor = 0x7b96cc,
  accentColor = 0x4ef4ff,
  isPlayer = false,
}) {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Subtle emissive ambient lift keeps characters crisp and readable even in shadow
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinColor,
    emissive: new THREE.Color(skinColor),
    emissiveIntensity: 0.14,
    roughness: 0.58,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: hairColor,
    emissive: new THREE.Color(hairColor),
    emissiveIntensity: 0.18,
    roughness: 0.38,
    metalness: 0.12,
  });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: jacketColor,
    emissive: new THREE.Color(jacketColor),
    emissiveIntensity: 0.16,
    roughness: 0.62,
    metalness: 0.06,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimColor,
    emissive: new THREE.Color(trimColor),
    emissiveIntensity: 0.14,
    roughness: 0.5,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: shirtColor,
    emissive: new THREE.Color(shirtColor),
    emissiveIntensity: 0.14,
    roughness: 0.68,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: pantsColor,
    emissive: new THREE.Color(pantsColor),
    emissiveIntensity: 0.15,
    roughness: 0.72,
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x343844, roughness: 0.58 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xe8ebf2, roughness: 0.7 });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x141418,
    emissive: new THREE.Color(accentColor),
    emissiveIntensity: 0.0,
    roughness: 0.2,
  });

  // Torso (school blazer / jacket with crisp collar, hem trim & belt so back view is unmistakable)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.26), jacketMat);
  torso.position.y = 1.06;
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Inner shirt collar V-strip (front) + wrap-around white collar band (visible from behind!)
  const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.27), shirtMat);
  shirt.position.set(0, 1.08, 0.008);
  bodyPivot.add(shirt);

  const collarRing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.075, 0.24), shirtMat);
  collarRing.position.set(0, 1.35, 0);
  bodyPivot.add(collarRing);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.075, 0.12, 10), skinMat);
  neck.position.set(0, 1.4, 0);
  bodyPivot.add(neck);

  // Jacket lower trim / waist accent & back seam stripe for clear silhouette
  const waistTrim = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.065, 0.28), trimMat);
  waistTrim.position.set(0, 0.81, 0);
  bodyPivot.add(waistTrim);

  if (isPlayer) {
    // Crisp shoulder-blade trim / student collar accent on back
    const backAccent = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.055, 0.03), trimMat);
    backAccent.position.set(0, 1.24, 0.135);
    bodyPivot.add(backAccent);
  } else {
    // Distinct back emblem stripe for enemies so they pop at a distance
    const backEmblem = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.03), trimMat);
    backEmblem.position.set(0, 1.1, 0.135);
    bodyPivot.add(backEmblem);
  }

  // Head group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.57, 0);
  bodyPivot.add(headGroup);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.32), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  // Ears for better silhouette from behind
  const earL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.06), skinMat);
  earL.position.set(-0.175, -0.01, 0.01);
  const earR = earL.clone();
  earR.position.x = 0.175;
  headGroup.add(earL, earR);

  // Eyes (facing -Z as forward)
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 0.03), eyeMat);
  eyeL.position.set(-0.075, 0.01, -0.155);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 0.03), eyeMat);
  eyeR.position.set(0.075, 0.01, -0.155);
  headGroup.add(eyeL, eyeR);

  // Hair cap + back hair plate + dynamic hair spikes (stand upright on burst!)
  const hairCap = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.16, 0.35), hairMat);
  hairCap.position.set(0, 0.13, 0.01);
  hairCap.castShadow = true;
  headGroup.add(hairCap);

  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.08), hairMat);
  hairBack.position.set(0, 0.02, 0.145);
  headGroup.add(hairBack);

  const hairSpikes = [];
  const spikeCount = isPlayer ? 9 : 5;
  for (let i = 0; i < spikeCount; i++) {
    const angle = (i / spikeCount) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.24, 5), hairMat);
    spike.position.set(Math.cos(angle) * 0.1, 0.2, Math.sin(angle) * 0.1);
    spike.rotation.z = -Math.cos(angle) * 0.55;
    spike.rotation.x = Math.sin(angle) * 0.55;
    spike.userData.baseRotX = spike.rotation.x;
    spike.userData.baseRotZ = spike.rotation.z;
    spike.userData.baseY = spike.position.y;
    headGroup.add(spike);
    hairSpikes.push(spike);
  }

  // Arms (with bright shirt cuffs)
  const makeArm = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.3, 1.3, 0);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.15), jacketMat);
    upper.position.y = -0.21;
    upper.castShadow = true;
    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.146, 0.05, 0.156), shirtMat);
    cuff.position.y = -0.43;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), skinMat);
    hand.position.y = -0.5;
    pivot.add(upper, cuff, hand);
    bodyPivot.add(pivot);
    return pivot;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // Legs (with crisp white sneaker soles)
  const makeLeg = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.13, 0.78, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.64, 0.18), pantsMat);
    leg.position.y = -0.32;
    leg.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.26), shoeMat);
    shoe.position.set(0, -0.68, -0.04);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.04, 0.27), soleMat);
    sole.position.set(0, -0.74, -0.04);
    pivot.add(leg, shoe, sole);
    bodyPivot.add(pivot);
    return pivot;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // Soft Fresnel vertical-fade psychic aura (no hard cylinder boxiness)
  const auraMat = createCharacterAuraMaterial(accentColor);
  const auraMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.82, 2.15, 24, 1, true), auraMat);
  auraMesh.position.y = 1.05;
  auraMesh.visible = false;
  root.add(auraMesh);

  return {
    root,
    bodyPivot,
    headGroup,
    armL,
    armR,
    legL,
    legR,
    hairSpikes,
    eyeMat,
    auraMat,
    auraMesh,
  };
}

export class PlayerCharacter {
  constructor(scene) {
    this.rig = buildHumanoidRig({
      skinColor: 0xffdfc4,
      hairColor: 0x2b3146,
      jacketColor: 0x354a75, // Bright, readable slate-navy student uniform
      shirtColor: 0xf5f7fc,
      pantsColor: 0x2e3852,
      trimColor: 0x82a6e0,
      accentColor: 0x5cf8ff,
      isPlayer: true,
    });
    this.mesh = this.rig.root;
    scene.add(this.mesh);

    this.pos = new THREE.Vector3(0, 0, 10);
    this.vel = new THREE.Vector3();
    this.yaw = 0; // facing -Z initially
    this.hp = 100;
    this.maxHp = 100;

    this.dodgeTimer = 0;
    this.dodgeCooldown = 0;
    this.dodgeDir = new THREE.Vector3(0, 0, -1);
    this.invulnTimer = 0;
    this.throwAnimTimer = 0;
    this.animTime = 0;
    this.state = 'idle';

    this.reset();
  }

  reset() {
    this.pos.set(0, 0, 10);
    this.vel.set(0, 0, 0);
    this.yaw = 0;
    this.hp = this.maxHp;
    this.dodgeTimer = 0;
    this.dodgeCooldown = 0;
    this.invulnTimer = 0;
    this.throwAnimTimer = 0;
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.yaw;
  }

  triggerDodge(moveDir) {
    if (this.dodgeCooldown > 0 || this.dodgeTimer > 0) return false;
    this.dodgeTimer = 0.24;
    this.dodgeCooldown = 0.72;
    this.invulnTimer = 0.34;
    if (moveDir.lengthSq() > 0.01) {
      this.dodgeDir.copy(moveDir).normalize();
    } else {
      this.dodgeDir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    }
    return true;
  }

  triggerThrowAnim() {
    this.throwAnimTimer = 0.26;
  }

  takeDamage(amount) {
    if (this.invulnTimer > 0 || this.hp <= 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.invulnTimer = 0.45;
    return true;
  }

  getHandWorldPos(out = new THREE.Vector3()) {
    out.set(0.32, 1.32, -0.52);
    out.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    out.add(this.pos);
    return out;
  }

  update(dt, moveInput, camYaw, isHolding, burstActive) {
    this.animTime += dt;
    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.throwAnimTimer > 0) this.throwAnimTimer = Math.max(0, this.throwAnimTimer - dt);

    // Compute world-space desired move direction relative to camera yaw
    const forward = new THREE.Vector3(-Math.sin(camYaw), 0, -Math.cos(camYaw));
    const right = new THREE.Vector3(Math.cos(camYaw), 0, -Math.sin(camYaw));
    const moveDir = new THREE.Vector3()
      .addScaledVector(forward, moveInput.z)
      .addScaledVector(right, moveInput.x);

    const speed = burstActive ? 10.6 : 8.2;

    if (this.dodgeTimer > 0) {
      this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
      this.vel.copy(this.dodgeDir).multiplyScalar(19.5);
      this.state = 'dodge';
    } else if (moveDir.lengthSq() > 0.001) {
      moveDir.normalize();
      this.vel.x = THREE.MathUtils.lerp(this.vel.x, moveDir.x * speed, Math.min(1, dt * 14));
      this.vel.z = THREE.MathUtils.lerp(this.vel.z, moveDir.z * speed, Math.min(1, dt * 14));
      this.state = 'run';
    } else {
      this.vel.x = THREE.MathUtils.lerp(this.vel.x, 0, Math.min(1, dt * 12));
      this.vel.z = THREE.MathUtils.lerp(this.vel.z, 0, Math.min(1, dt * 12));
      this.state = 'idle';
    }

    if (this.throwAnimTimer > 0) this.state = 'throw';
    else if (isHolding) this.state = 'grab';
    else if (burstActive && this.state === 'idle') this.state = 'burst';

    // Integrate position and clamp to street bounds
    this.pos.x = THREE.MathUtils.clamp(
      this.pos.x + this.vel.x * dt,
      -ARENA_BOUNDS.halfWidth + 0.5,
      ARENA_BOUNDS.halfWidth - 0.5
    );
    this.pos.z = THREE.MathUtils.clamp(
      this.pos.z + this.vel.z * dt,
      -ARENA_BOUNDS.halfLength + 0.6,
      ARENA_BOUNDS.halfLength - 0.6
    );
    // Step smoothly onto sidewalk
    const onSidewalk = Math.abs(this.pos.x) > ARENA_BOUNDS.roadHalfWidth;
    const targetY = onSidewalk ? ARENA_BOUNDS.sidewalkHeight : 0;
    this.pos.y = THREE.MathUtils.lerp(this.pos.y, targetY, Math.min(1, dt * 18));

    // Character faces aim direction while holding/throwing, or movement direction while running
    let targetYaw = camYaw;
    if (!isHolding && this.throwAnimTimer <= 0 && moveDir.lengthSq() > 0.04) {
      targetYaw = Math.atan2(-moveDir.x, -moveDir.z);
    }
    let deltaYaw = targetYaw - this.yaw;
    while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
    while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
    this.yaw += deltaYaw * Math.min(1, dt * 14);

    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.yaw;

    this._animateRig(dt, isHolding, burstActive);
  }

  _animateRig(dt, isHolding, burstActive) {
    const r = this.rig;
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    const runPhase = this.animTime * 12;

    // Legs
    if (this.dodgeTimer > 0) {
      r.bodyPivot.rotation.x = -0.35;
      r.legL.rotation.x = 0.6;
      r.legR.rotation.x = -0.7;
    } else if (horizSpeed > 0.6) {
      r.bodyPivot.rotation.x = -0.12;
      r.bodyPivot.position.y = Math.abs(Math.sin(runPhase)) * 0.07;
      r.legL.rotation.x = Math.sin(runPhase) * 0.72;
      r.legR.rotation.x = -Math.sin(runPhase) * 0.72;
    } else {
      r.bodyPivot.rotation.x = THREE.MathUtils.lerp(r.bodyPivot.rotation.x, 0, dt * 10);
      r.bodyPivot.position.y = Math.sin(this.animTime * 2.6) * 0.025 + (burstActive ? 0.14 : 0);
      r.legL.rotation.x = THREE.MathUtils.lerp(r.legL.rotation.x, 0, dt * 10);
      r.legR.rotation.x = THREE.MathUtils.lerp(r.legR.rotation.x, 0, dt * 10);
    }

    // Arms
    if (this.throwAnimTimer > 0) {
      r.armR.rotation.x = 1.95;
      r.armR.rotation.z = -0.2;
      r.armL.rotation.x = -0.5;
    } else if (isHolding) {
      r.armR.rotation.x = 1.38 + Math.sin(this.animTime * 10) * 0.08;
      r.armR.rotation.z = -0.12;
      r.armL.rotation.x = 0.55;
    } else if (horizSpeed > 0.6) {
      r.armL.rotation.x = -Math.sin(runPhase) * 0.68;
      r.armR.rotation.x = Math.sin(runPhase) * 0.68;
      r.armR.rotation.z = 0;
    } else {
      r.armL.rotation.x = Math.sin(this.animTime * 2.2) * 0.06;
      r.armR.rotation.x = -Math.sin(this.animTime * 2.2) * 0.06;
      r.armR.rotation.z = 0;
    }

    // Burst visuals: hair spikes stand straight up, eyes glow bright cyan/violet, blazing aura
    const burstLerp = burstActive ? 1 : 0;
    r.eyeMat.emissiveIntensity = THREE.MathUtils.lerp(
      r.eyeMat.emissiveIntensity,
      burstActive ? 3.8 : isHolding ? 1.4 : 0.0,
      Math.min(1, dt * 12)
    );
    r.eyeMat.color.setHex(burstActive ? 0xdffeff : 0x141418);

    for (let i = 0; i < r.hairSpikes.length; i++) {
      const sp = r.hairSpikes[i];
      const flutter = burstActive ? Math.sin(this.animTime * 24 + i * 1.3) * 0.14 : 0;
      sp.rotation.x = THREE.MathUtils.lerp(sp.rotation.x, burstActive ? flutter : sp.userData.baseRotX, dt * 10);
      sp.rotation.z = THREE.MathUtils.lerp(sp.rotation.z, burstActive ? flutter : sp.userData.baseRotZ, dt * 10);
      sp.position.y = THREE.MathUtils.lerp(sp.position.y, sp.userData.baseY + burstLerp * 0.11, dt * 10);
      sp.scale.y = THREE.MathUtils.lerp(sp.scale.y, burstActive ? 1.65 : 1.0, dt * 10);
    }

    const targetAura = burstActive ? 0.68 + Math.sin(this.animTime * 16) * 0.12 : isHolding ? 0.28 : 0.0;
    const curOp = THREE.MathUtils.lerp(r.auraMat.uniforms.uOpacity.value, targetAura, Math.min(1, dt * 10));
    r.auraMat.uniforms.uOpacity.value = curOp;
    r.auraMat.uniforms.uTime.value = this.animTime;
    r.auraMesh.visible = curOp > 0.01;
    r.auraMesh.rotation.y += dt * (burstActive ? 4.5 : 1.6);
    r.auraMat.uniforms.uColor.value.setHex(
      burstActive ? (Math.sin(this.animTime * 12) > 0 ? 0x5cf8ff : 0xc864ff) : 0x5cf8ff
    );
  }
}

export class EnemyManager {
  constructor(scene) {
    this.scene = scene;
    this.enemies = [];
    this.projectiles = [];
    this.nextId = 1;
    this.projGeo = new THREE.DodecahedronGeometry(0.28, 0);
    this.projMat = new THREE.MeshStandardMaterial({
      color: 0xff5e94,
      emissive: new THREE.Color(0xff2e7a),
      emissiveIntensity: 1.6,
      roughness: 0.3,
    });
  }

  clearAll() {
    for (const e of this.enemies) {
      this.scene.remove(e.rig.root);
    }
    this.enemies = [];
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
    }
    this.projectiles = [];
  }

  spawnWave(waveNum) {
    this.clearAll();
    const waveCounts = [3, 5, 7];
    const total = waveCounts[Math.min(waveNum - 1, waveCounts.length - 1)] || (3 + waveNum * 2);

    for (let i = 0; i < total; i++) {
      // Mix melee delinquents and ranged espers (wave 1: 2 melee + 1 ranged)
      const isRanged = i % 3 === 2;
      const laneX = ((i % 3) - 1) * 3.4 + (Math.random() - 0.5) * 1.4;
      // Spawn close enough so wave 1 charges into action within 3-4 seconds!
      const spawnZ = waveNum === 1 ? -4.5 - i * 3.2 : -9.0 - i * 2.4;
      this._spawnOne(isRanged ? 'ranged' : 'melee', laneX, THREE.MathUtils.clamp(spawnZ, -21, -3), waveNum);
    }
  }

  _spawnOne(archetype, x, z, waveNum) {
    const isRanged = archetype === 'ranged';
    const rig = buildHumanoidRig({
      skinColor: 0xf8d4b8,
      hairColor: isRanged ? 0x4a74b0 : 0x7a3424,
      jacketColor: isRanged ? 0x3b58a6 : 0xb83644, // Bright indigo coat vs vibrant crimson jacket
      shirtColor: isRanged ? 0x8ef2ff : 0xe8dce0,
      pantsColor: 0x333c50,
      trimColor: isRanged ? 0x7ae8ff : 0xffcc66,
      accentColor: isRanged ? 0xff5eb0 : 0xff6240,
      isPlayer: false,
    });

    const exclaim = makeExclamationSprite();
    exclaim.position.set(0, 2.25, 0);
    rig.root.add(exclaim);

    // Floating HP bar
    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.11),
      new THREE.MeshBasicMaterial({ color: 0x111118, side: THREE.DoubleSide })
    );
    hpBg.position.set(0, 1.98, 0);
    const hpFill = new THREE.Mesh(
      new THREE.PlaneGeometry(0.86, 0.08),
      new THREE.MeshBasicMaterial({ color: isRanged ? 0x56d9ff : 0xff5252, side: THREE.DoubleSide })
    );
    hpFill.position.set(0, 0, 0.005);
    hpBg.add(hpFill);
    rig.root.add(hpBg);

    // Ranged charge orb
    const chargeOrb = new THREE.Mesh(this.projGeo, this.projMat);
    chargeOrb.position.set(0, 2.05, -0.45);
    chargeOrb.visible = false;
    rig.root.add(chargeOrb);

    rig.root.position.set(x, 0, z);
    this.scene.add(rig.root);

    const maxHp = (isRanged ? 75 : 95) + (waveNum - 1) * 18;
    const enemy = {
      id: `enemy_${this.nextId++}`,
      name: isRanged ? '超能力雜魚' : '不良少年',
      archetype,
      mass: 65,
      isEnemy: true,
      rig,
      exclaim,
      hpBg,
      hpFill,
      chargeOrb,
      pos: new THREE.Vector3(x, 0, z),
      vel: new THREE.Vector3(),
      yaw: 0,
      hp: maxHp,
      maxHp,
      alive: true,
      state: 'chase', // chase | windup | attack | recover | stunned | grabbed | thrown
      stateTimer: 0,
      attackCooldown: 0.7 + Math.random() * 0.9,
      attackDir: new THREE.Vector3(0, 0, 1),
      animTime: Math.random() * 10,
      thrownTimer: 0,
      hitFlash: 0,
    };
    this.enemies.push(enemy);
    return enemy;
  }

  aliveCount() {
    let n = 0;
    for (const e of this.enemies) if (e.alive) n++;
    return n;
  }

  damageEnemy(enemy, amount, knockbackVec, callbacks = {}) {
    if (!enemy.alive) return false;
    const dmg = Math.max(1, Math.round(amount));
    enemy.hp = Math.max(0, enemy.hp - dmg);
    enemy.hitFlash = 0.22;
    enemy.exclaim.visible = false;
    enemy.chargeOrb.visible = false;

    const ratio = enemy.hp / enemy.maxHp;
    enemy.hpFill.scale.x = Math.max(0.001, ratio);
    enemy.hpFill.position.x = -0.43 * (1 - ratio);

    if (knockbackVec) {
      enemy.vel.add(knockbackVec);
      enemy.pos.y = Math.max(enemy.pos.y, 0.25);
      enemy.state = 'stunned';
      enemy.stateTimer = 0.75;
    }

    if (callbacks.onDamage) callbacks.onDamage(enemy, dmg, enemy.hp <= 0);

    if (enemy.hp <= 0) {
      enemy.alive = false;
      enemy.state = 'dead';
      enemy.stateTimer = 1.4;
      return true;
    }
    return false;
  }

  throwEnemy(enemy, aimDir, burstActive) {
    enemy.state = 'thrown';
    enemy.thrownTimer = 2.0;
    enemy.stateTimer = 1.1;
    const spd = burstActive ? 29.0 : 22.0;
    enemy.vel.set(aimDir.x * spd, aimDir.y * spd + 4.5, aimDir.z * spd);
  }

  update(dt, player, camera, burstActive, callbacks = {}) {
    const pPos = player.pos;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.animTime += dt;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

      // Billboard HP bar toward camera
      if (camera) e.hpBg.lookAt(camera.position);

      if (!e.alive) {
        // Ragdoll tumble & fade out
        e.stateTimer -= dt;
        e.vel.y -= 20 * dt;
        e.pos.addScaledVector(e.vel, dt);
        if (e.pos.y < 0.25) {
          e.pos.y = 0.25;
          e.vel.y *= -0.25;
          e.vel.x *= 0.8;
          e.vel.z *= 0.8;
        }
        e.pos.x = THREE.MathUtils.clamp(e.pos.x, -ARENA_BOUNDS.halfWidth + 0.5, ARENA_BOUNDS.halfWidth - 0.5);
        e.pos.z = THREE.MathUtils.clamp(e.pos.z, -ARENA_BOUNDS.halfLength + 0.5, ARENA_BOUNDS.halfLength - 0.5);
        e.rig.root.position.copy(e.pos);
        e.rig.bodyPivot.rotation.x = THREE.MathUtils.lerp(e.rig.bodyPivot.rotation.x, Math.PI * 0.48, dt * 8);
        e.hpBg.visible = false;
        e.exclaim.visible = false;
        e.chargeOrb.visible = false;
        if (e.stateTimer <= 0) {
          this.scene.remove(e.rig.root);
          this.enemies.splice(i, 1);
        }
        continue;
      }

      if (e.state === 'grabbed') {
        e.exclaim.visible = false;
        e.chargeOrb.visible = false;
        e.rig.bodyPivot.rotation.x = Math.sin(e.animTime * 16) * 0.25;
        e.rig.armL.rotation.x = 2.4;
        e.rig.armR.rotation.x = 2.4;
        e.rig.auraMat.uniforms.uOpacity.value = 0.6;
        e.rig.auraMat.uniforms.uTime.value = e.animTime;
        e.rig.auraMesh.visible = true;
        e.rig.root.position.copy(e.pos);
        continue;
      }

      // Physics motion for thrown / stunned enemies
      if (e.state === 'thrown' || e.state === 'stunned') {
        e.stateTimer -= dt;
        if (e.thrownTimer > 0) e.thrownTimer = Math.max(0, e.thrownTimer - dt);

        e.vel.y -= 21 * dt;
        e.pos.addScaledVector(e.vel, dt);

        // Wall slam check when thrown
        let slammedWall = false;
        if (Math.abs(e.pos.x) > ARENA_BOUNDS.halfWidth - 0.5) {
          e.pos.x = Math.sign(e.pos.x) * (ARENA_BOUNDS.halfWidth - 0.5);
          if (Math.abs(e.vel.x) > 8 && e.state === 'thrown') slammedWall = true;
          e.vel.x *= -0.45;
        }
        if (Math.abs(e.pos.z) > ARENA_BOUNDS.halfLength - 0.6) {
          e.pos.z = Math.sign(e.pos.z) * (ARENA_BOUNDS.halfLength - 0.6);
          if (Math.abs(e.vel.z) > 8 && e.state === 'thrown') slammedWall = true;
          e.vel.z *= -0.45;
        }
        if (slammedWall) {
          const spd = e.vel.length();
          this.damageEnemy(e, 26 + spd * 1.4, null, callbacks);
          if (callbacks.onImpact) callbacks.onImpact(e.pos.clone(), spd);
        }

        // Bowling-pin collision against other enemies while thrown!
        if (e.state === 'thrown' && e.vel.length() > 7.5) {
          for (const other of this.enemies) {
            if (other === e || !other.alive) continue;
            if (other.pos.distanceTo(e.pos) < 1.15) {
              const spd = e.vel.length();
              const kb = e.vel.clone().normalize().multiplyScalar(11);
              kb.y = 4.5;
              this.damageEnemy(other, 28 + spd * 1.2, kb, callbacks);
              this.damageEnemy(e, 18, null, callbacks);
              e.vel.multiplyScalar(0.35);
              if (callbacks.onImpact) callbacks.onImpact(other.pos.clone(), spd);
              break;
            }
          }
        }

        const groundY = Math.abs(e.pos.x) > ARENA_BOUNDS.roadHalfWidth ? ARENA_BOUNDS.sidewalkHeight : 0;
        if (e.pos.y <= groundY) {
          e.pos.y = groundY;
          if (e.vel.y < -6 && e.state === 'thrown') {
            this.damageEnemy(e, 16, null, callbacks);
          }
          e.vel.y = 0;
          e.vel.x *= Math.max(0, 1 - dt * 5.5);
          e.vel.z *= Math.max(0, 1 - dt * 5.5);
        }

        e.rig.root.position.copy(e.pos);
        e.rig.bodyPivot.rotation.x = THREE.MathUtils.lerp(e.rig.bodyPivot.rotation.x, 0.5, dt * 8);
        if (e.stateTimer <= 0 && e.pos.y <= groundY + 0.05) {
          e.state = 'chase';
          e.rig.bodyPivot.rotation.x = 0;
        }
        continue;
      }

      // Normal AI state machine
      if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      const toPlayer = new THREE.Vector3().subVectors(pPos, e.pos);
      toPlayer.y = 0;
      const dist = toPlayer.length();
      const dirToPlayer = dist > 0.001 ? toPlayer.clone().divideScalar(dist) : new THREE.Vector3(0, 0, 1);

      if (e.state === 'chase') {
        e.exclaim.visible = false;
        e.chargeOrb.visible = false;
        e.rig.auraMat.uniforms.uOpacity.value = 0;
        e.rig.auraMesh.visible = false;

        // Face player
        e.yaw = Math.atan2(-dirToPlayer.x, -dirToPlayer.z);

        const preferredDist = e.archetype === 'melee' ? 2.6 : 9.5;
        const moveSpeed = e.archetype === 'melee' ? 5.6 : 4.2;

        if (dist > preferredDist) {
          e.vel.x = dirToPlayer.x * moveSpeed;
          e.vel.z = dirToPlayer.z * moveSpeed;
        } else if (e.archetype === 'ranged' && dist < 5.5) {
          // Ranged esper backs up slightly if player gets too close
          e.vel.x = -dirToPlayer.x * 3.0;
          e.vel.z = -dirToPlayer.z * 3.0;
        } else {
          e.vel.x *= 0.85;
          e.vel.z *= 0.85;
        }

        // Separation from other enemies so they don't stack
        for (const other of this.enemies) {
          if (other === e || !other.alive) continue;
          const sep = new THREE.Vector3().subVectors(e.pos, other.pos);
          sep.y = 0;
          const sd = sep.length();
          if (sd > 0.001 && sd < 1.35) {
            e.vel.addScaledVector(sep.divideScalar(sd), (1.35 - sd) * 6.0);
          }
        }

        // Fair attack triggers (no off-screen cheap snipes: ranged max 14.5m, melee max 3.4m)
        const inAttackRange = e.archetype === 'melee' ? dist < 3.4 : dist < 14.5 && dist > 4.2;
        if (inAttackRange && e.attackCooldown <= 0) {
          e.state = 'windup';
          e.stateTimer = e.archetype === 'melee' ? 0.62 : 0.72; // Clear ~0.6-0.7s reaction window
          e.attackDir.copy(dirToPlayer);
          e.vel.set(0, 0, 0);
          e.exclaim.visible = true;
          if (e.archetype === 'ranged') e.chargeOrb.visible = true;
          if (callbacks.onTelegraph) callbacks.onTelegraph(e);
        }
      } else if (e.state === 'windup') {
        e.stateTimer -= dt;
        e.yaw = Math.atan2(-dirToPlayer.x, -dirToPlayer.z);
        e.attackDir.copy(dirToPlayer);
        e.exclaim.visible = true;
        e.exclaim.scale.setScalar(0.72 + Math.sin(e.animTime * 28) * 0.14);
        e.rig.auraMat.uniforms.uOpacity.value = 0.55;
        e.rig.auraMat.uniforms.uTime.value = e.animTime;
        e.rig.auraMesh.visible = true;
        e.rig.armL.rotation.x = 2.3;
        e.rig.armR.rotation.x = 2.3;
        if (e.archetype === 'ranged') {
          e.chargeOrb.visible = true;
          e.chargeOrb.scale.setScalar(0.8 + (0.72 - e.stateTimer) * 0.9);
        }

        if (e.stateTimer <= 0) {
          e.exclaim.visible = false;
          e.chargeOrb.visible = false;
          e.state = 'attack';
          if (e.archetype === 'melee') {
            e.stateTimer = 0.28;
            e.vel.copy(e.attackDir).multiplyScalar(14.5);
          } else {
            // Fire visible glowing projectile
            this._spawnProjectile(e.pos.clone().add(new THREE.Vector3(0, 1.45, 0)), pPos.clone().add(new THREE.Vector3(0, 1.0, 0)));
            e.stateTimer = 0.35;
            e.vel.set(0, 0, 0);
          }
        }
      } else if (e.state === 'attack') {
        e.stateTimer -= dt;
        e.rig.armL.rotation.x = 1.4;
        e.rig.armR.rotation.x = 1.4;
        if (e.archetype === 'melee' && dist < 1.35) {
          if (callbacks.onPlayerHit) callbacks.onPlayerHit(14, e.attackDir);
          e.state = 'recover';
          e.stateTimer = 0.65;
          e.vel.multiplyScalar(-0.2);
        } else if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = e.archetype === 'melee' ? 0.6 : 0.75;
        }
      } else if (e.state === 'recover') {
        e.stateTimer -= dt;
        e.vel.multiplyScalar(0.86);
        e.rig.auraMat.uniforms.uOpacity.value = 0;
        e.rig.auraMesh.visible = false;
        if (e.stateTimer <= 0) {
          e.state = 'chase';
          e.attackCooldown = e.archetype === 'melee' ? 1.15 : 1.85;
        }
      }

      // Integrate normal enemy movement
      e.pos.x = THREE.MathUtils.clamp(e.pos.x + e.vel.x * dt, -ARENA_BOUNDS.halfWidth + 0.5, ARENA_BOUNDS.halfWidth - 0.5);
      e.pos.z = THREE.MathUtils.clamp(e.pos.z + e.vel.z * dt, -ARENA_BOUNDS.halfLength + 0.6, ARENA_BOUNDS.halfLength - 0.6);
      const groundY = Math.abs(e.pos.x) > ARENA_BOUNDS.roadHalfWidth ? ARENA_BOUNDS.sidewalkHeight : 0;
      e.pos.y = THREE.MathUtils.lerp(e.pos.y, groundY, Math.min(1, dt * 15));

      e.rig.root.position.copy(e.pos);
      e.rig.root.rotation.y = e.yaw;

      // Walk cycle
      const spd = Math.hypot(e.vel.x, e.vel.z);
      if (e.state === 'chase' && spd > 0.4) {
        const ph = e.animTime * 10;
        e.rig.legL.rotation.x = Math.sin(ph) * 0.65;
        e.rig.legR.rotation.x = -Math.sin(ph) * 0.65;
        e.rig.armL.rotation.x = -Math.sin(ph) * 0.55;
        e.rig.armR.rotation.x = Math.sin(ph) * 0.55;
      } else if (e.state !== 'windup' && e.state !== 'attack') {
        e.rig.legL.rotation.x = THREE.MathUtils.lerp(e.rig.legL.rotation.x, 0, dt * 10);
        e.rig.legR.rotation.x = THREE.MathUtils.lerp(e.rig.legR.rotation.x, 0, dt * 10);
        e.rig.armL.rotation.x = THREE.MathUtils.lerp(e.rig.armL.rotation.x, 0, dt * 10);
        e.rig.armR.rotation.x = THREE.MathUtils.lerp(e.rig.armR.rotation.x, 0, dt * 10);
      }
    }

    // Update ranged projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.mesh.position.addScaledVector(pr.vel, dt);
      pr.mesh.rotation.x += dt * 7;
      pr.mesh.rotation.y += dt * 9;

      const hitDist = pr.mesh.position.distanceTo(pPos.clone().add(new THREE.Vector3(0, 1.0, 0)));
      if (hitDist < 0.85) {
        if (callbacks.onPlayerHit) callbacks.onPlayerHit(12, pr.vel.clone().normalize());
        this.scene.remove(pr.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      if (
        pr.life <= 0 ||
        Math.abs(pr.mesh.position.x) > ARENA_BOUNDS.halfWidth + 0.5 ||
        Math.abs(pr.mesh.position.z) > ARENA_BOUNDS.halfLength + 0.5 ||
        pr.mesh.position.y < 0.1
      ) {
        this.scene.remove(pr.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  _spawnProjectile(origin, targetPos) {
    const mesh = new THREE.Mesh(this.projGeo, this.projMat);
    mesh.position.copy(origin);
    this.scene.add(mesh);
    const dir = targetPos.sub(origin).normalize();
    this.projectiles.push({
      mesh,
      vel: dir.multiplyScalar(13.5),
      life: 2.4,
    });
  }
}
