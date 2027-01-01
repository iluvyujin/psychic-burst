import * as THREE from 'three';

export class VFXSystem {
  constructor(scene, overlayCanvas) {
    this.scene = scene;
    this.canvas = overlayCanvas;
    this.ctx = overlayCanvas.getContext('2d');

    this.shockwaves = [];
    this.particles = [];
    this.motes = [];
    this.speedLineIntensity = 0;
    this.impactFlash = 0;
    this._moteAccum = 0;

    // 3D psychic tether beam (dual soft glowing strands between player hand and held object)
    this.tetherCurvePts = 14;
    const initPts = Array.from({ length: this.tetherCurvePts }, () => new THREE.Vector3());
    this.tetherGeo = new THREE.BufferGeometry().setFromPoints(initPts);
    this.tetherMat = new THREE.LineBasicMaterial({
      color: 0x56f5ff,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.tetherLine = new THREE.Line(this.tetherGeo, this.tetherMat);
    this.tetherLine.visible = false;
    scene.add(this.tetherLine);

    // Thin razor-sharp glowing shockwave ring (stays sleek even at large radius)
    this.ringGeo = new THREE.RingGeometry(0.935, 1.0, 64);
    this.sparkGeo = new THREE.OctahedronGeometry(0.09, 0);
    this.moteGeo = new THREE.SphereGeometry(0.055, 8, 6);
  }

  resize(w, h) {
    this.canvas.width = w;
    this.canvas.height = h;
  }

  spawnShockwave(pos, color = 0x5cf8ff, maxScale = 12, duration = 0.45) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, Math.max(0.14, pos.y), pos.z);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, mat, age: 0, duration, maxScale });
  }

  spawnPsychicMote(centerPos, color = 0x5cf8ff, radius = 0.75) {
    if (this.motes.length > 48) return;
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.moteGeo, mat);
    const a = Math.random() * Math.PI * 2;
    const r = radius * (0.45 + Math.random() * 0.65);
    mesh.position.set(
      centerPos.x + Math.cos(a) * r,
      centerPos.y + (Math.random() - 0.5) * 0.6,
      centerPos.z + Math.sin(a) * r
    );
    this.scene.add(mesh);
    this.motes.push({
      mesh,
      mat,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.7, 1.4 + Math.random() * 1.6, (Math.random() - 0.5) * 0.7),
      age: 0,
      life: 0.42 + Math.random() * 0.35,
    });
  }

  spawnImpactBurst(pos, color = 0xffcf56, count = 12) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? color : 0xffffff,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 12,
        2.5 + Math.random() * 8,
        (Math.random() - 0.5) * 12
      );
      this.particles.push({ mesh, mat, vel, age: 0, life: 0.35 + Math.random() * 0.28 });
    }
  }

  triggerImpactRays(strength = 0.8) {
    this.impactFlash = Math.min(1, Math.max(this.impactFlash, strength));
  }

  updateTether(active, fromPos, toPos, burstActive) {
    this.tetherLine.visible = active;
    if (!active) return;
    const t = performance.now() * 0.012;
    const arr = this.tetherGeo.attributes.position.array;
    const n = this.tetherCurvePts;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const arch = Math.sin(u * Math.PI);
      const x = THREE.MathUtils.lerp(fromPos.x, toPos.x, u) + Math.sin(t + u * 6.0) * 0.11 * arch;
      const y = THREE.MathUtils.lerp(fromPos.y, toPos.y, u) + (0.24 + Math.cos(t * 1.2 + u * 5.0) * 0.09) * arch;
      const z = THREE.MathUtils.lerp(fromPos.z, toPos.z, u) + Math.cos(t + u * 6.0) * 0.11 * arch;
      arr[i * 3] = x;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = z;
    }
    this.tetherGeo.attributes.position.needsUpdate = true;
    this.tetherMat.color.setHex(burstActive ? 0xff7ae6 : 0x6ef8ff);
  }

  update(dt, burstActive, dodgeActive) {
    // 3D shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += dt;
      const t = sw.age / sw.duration;
      if (t >= 1) {
        this.scene.remove(sw.mesh);
        sw.mat.dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const ease = 1 - Math.pow(1 - t, 3);
      sw.mesh.scale.setScalar(0.6 + ease * sw.maxScale);
      sw.mat.opacity = Math.pow(1 - t, 1.4) * 0.85;
    }

    // 3D psychic energy motes
    for (let i = this.motes.length - 1; i >= 0; i--) {
      const m = this.motes[i];
      m.age += dt;
      if (m.age >= m.life) {
        this.scene.remove(m.mesh);
        m.mat.dispose();
        this.motes.splice(i, 1);
        continue;
      }
      const t = m.age / m.life;
      m.mesh.position.addScaledVector(m.vel, dt);
      m.mesh.scale.setScalar(1.0 - t * 0.7);
      m.mat.opacity = (1 - t) * 0.8;
    }

    // 3D sparks
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.scene.remove(p.mesh);
        p.mat.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= 18 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 10;
      p.mesh.rotation.y += dt * 8;
      p.mat.opacity = 1 - p.age / p.life;
    }

    // 2D Anime speed lines & impact rays overlay
    const targetSpeed = burstActive ? 0.95 : dodgeActive ? 0.55 : 0;
    this.speedLineIntensity = THREE.MathUtils.lerp(this.speedLineIntensity, targetSpeed, Math.min(1, dt * 10));
    if (this.impactFlash > 0) this.impactFlash = Math.max(0, this.impactFlash - dt * 3.8);

    this._draw2DOverlay(burstActive);
  }

  _draw2DOverlay(burstActive) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = Math.hypot(cx, cy);

    // Radial anime speed lines during Burst or Dodge
    if (this.speedLineIntensity > 0.03) {
      const count = burstActive ? 54 : 28;
      const t = performance.now() * 0.015;
      ctx.save();
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + Math.sin(t + i * 3.1) * 0.035;
        const innerR = maxR * (0.48 + ((i * 19 + Math.floor(t * 2)) % 17) * 0.018);
        const outerR = maxR * 1.08;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR);
        ctx.lineTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR);
        if (burstActive) {
          ctx.strokeStyle =
            i % 3 === 0
              ? `rgba(88, 248, 255, ${0.42 * this.speedLineIntensity})`
              : i % 3 === 1
                ? `rgba(255, 68, 178, ${0.38 * this.speedLineIntensity})`
                : `rgba(255, 255, 255, ${0.48 * this.speedLineIntensity})`;
          ctx.lineWidth = 1.5 + (i % 3) * 1.4;
        } else {
          ctx.strokeStyle = `rgba(255, 245, 230, ${0.32 * this.speedLineIntensity})`;
          ctx.lineWidth = 1.6;
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // Impact radiation rays on big hits / burst trigger
    if (this.impactFlash > 0.02) {
      ctx.save();
      const rays = 24;
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * Math.PI * 2;
        const r0 = maxR * 0.22;
        const r1 = maxR * 0.96;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a + 0.018) * r1, cy + Math.sin(a + 0.018) * r1);
        ctx.lineTo(cx + Math.cos(a - 0.018) * r1, cy + Math.sin(a - 0.018) * r1);
        ctx.closePath();
        ctx.fillStyle = `rgba(255, 250, 235, ${0.22 * this.impactFlash})`;
        ctx.fill();
      }
      ctx.restore();
    }
  }
}
