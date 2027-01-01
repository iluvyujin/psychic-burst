import * as THREE from 'three';
import { buildDuskStreet } from './street.js';
import { PhysicsWorld } from './physics.js';
import { PlayerCharacter, EnemyManager } from './characters.js';
import { VFXSystem } from './vfx.js';
import { SoundFX } from './audio.js';

const TOTAL_WAVES = 3;
const BURST_DURATION = 8.0;

class PsychicBurstGame {
  constructor() {
    this.ready = false;
    this.quality = 'high'; // 'high' (DPR <= 2.5) | 'medium' (DPR <= 1.5)
    this.touchVisible = false;

    this.emotionValue = 0;
    this.isBurstActive = false;
    this.burstTimer = 0;

    this.currentWave = 1;
    this.scoreValue = 0;
    this.koCount = 0;
    this.gameOver = false;
    this.victory = false;
    this.waveClearDelay = 0;

    // Camera & aim state
    this.camYaw = 0;
    this.camPitch = 0.22;
    this.cameraShake = 0;
    this.hitStopTimer = 0;
    this.fpsValue = 60;
    this._fpsFrames = 0;
    this._fpsAccum = 0;

    // Telekinesis state
    this.heldTarget = null; // { kind: 'prop'|'enemy', ref }
    this.aimTarget = null;  // highlight candidate under crosshair

    // Input state
    this.keys = new Set();
    this.joyVec = { x: 0, z: 0 };
    this.isPointerLocked = false;
    this.isDraggingAim = false;
    this.lastPointer = { x: 0, y: 0 };
    this.bannerTimer = 0;
    this.floatingPops = [];

    this._cacheDOM();
    this._detectTouchMode();
    this._initThree();
    this.sfx = new SoundFX();
    this.vfx = new VFXSystem(this.scene, this.dom.vfxCanvas);
    this.physics = new PhysicsWorld();

    this._bindInputs();
    this._exposeAutomationAPI();
  }

  _cacheDOM() {
    this.dom = {
      canvas: document.getElementById('game-canvas'),
      vfxCanvas: document.getElementById('vfx-canvas'),
      loadingOverlay: document.getElementById('loading-overlay'),
      loadingStatus: document.getElementById('loading-status'),
      hpText: document.getElementById('hp-text'),
      hpBarFill: document.getElementById('hp-bar-fill'),
      waveText: document.getElementById('wave-text'),
      enemiesText: document.getElementById('enemies-text'),
      koText: document.getElementById('ko-text'),
      scoreText: document.getElementById('score-text'),
      objectiveBanner: document.getElementById('objective-banner'),
      emotionValue: document.getElementById('emotion-value'),
      emotionCaption: document.getElementById('emotion-caption'),
      burstTimerFill: document.getElementById('burst-timer-fill'),
      fpsText: document.getElementById('fps-text'),
      btnQuality: document.getElementById('btn-quality'),
      btnFullscreen: document.getElementById('btn-fullscreen'),
      btnRestartHud: document.getElementById('btn-restart-hud'),
      crosshair: document.getElementById('crosshair'),
      targetLabel: document.getElementById('target-label'),
      centerBanner: document.getElementById('center-banner'),
      floatingLayer: document.getElementById('floating-layer'),
      damageFlash: document.getElementById('damage-flash'),
      endOverlay: document.getElementById('end-overlay'),
      endTitle: document.getElementById('end-title'),
      endSubtitle: document.getElementById('end-subtitle'),
      endScore: document.getElementById('end-score'),
      endKo: document.getElementById('end-ko'),
      endWave: document.getElementById('end-wave'),
      btnRestartEnd: document.getElementById('btn-restart-end'),
      // Touch UI
      joyZone: document.getElementById('joy-zone'),
      joyBase: document.getElementById('joy-base'),
      joyKnob: document.getElementById('joy-knob'),
      aimZone: document.getElementById('aim-zone'),
      btnTouchGrab: document.getElementById('btn-touch-grab'),
      btnTouchThrow: document.getElementById('btn-touch-throw'),
      btnTouchDodge: document.getElementById('btn-touch-dodge'),
      btnDismissLandscape: document.getElementById('btn-dismiss-landscape'),
    };
  }

  _detectTouchMode() {
    const params = new URLSearchParams(window.location.search);
    const forced = params.get('touch') === '1';
    const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this.touchVisible = forced || hasTouch;
    document.body.classList.toggle('touch-visible', this.touchVisible);
    this._updateOrientationClass();
  }

  _updateOrientationClass() {
    const isPortrait = window.innerHeight > window.innerWidth;
    document.body.classList.toggle('is-portrait', isPortrait);
  }

  _initThree() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.dom.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.38;

    this.scene = new THREE.Scene();
    this._setupDuskEnvironment();
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 260);
    this.applyQuality('high');
  }

  _setupDuskEnvironment() {
    // Procedural dusk equirectangular environment map for realistic glass/metal/asphalt reflections
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0.0, '#2a3868');
    g.addColorStop(0.32, '#7c557e');
    g.addColorStop(0.48, '#f09458');
    g.addColorStop(0.54, '#ffd494');
    g.addColorStop(0.62, '#6d5650');
    g.addColorStop(1.0, '#362d2e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 128);

    // Warm sunset sun disc reflection hotspot
    const sg = ctx.createRadialGradient(96, 58, 2, 96, 58, 28);
    sg.addColorStop(0, 'rgba(255, 248, 224, 0.95)');
    sg.addColorStop(0.4, 'rgba(255, 180, 100, 0.45)');
    sg.addColorStop(1, 'rgba(255, 150, 80, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(68, 30, 56, 56);

    const envTex = new THREE.CanvasTexture(c);
    envTex.mapping = THREE.EquirectangularReflectionMapping;
    envTex.colorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromEquirectangular(envTex).texture;
    envTex.dispose();
    pmrem.dispose();
  }

  applyQuality(q) {
    this.quality = q === 'medium' ? 'medium' : 'high';
    const cap = this.quality === 'high' ? 2.5 : 1.5;
    const dpr = Math.min(window.devicePixelRatio || 1, cap);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    if (this.vfx) this.vfx.resize(window.innerWidth, window.innerHeight);
    if (this.dom.btnQuality) {
      this.dom.btnQuality.textContent = this.quality === 'high' ? '畫質：高' : '畫質：中';
    }
  }

  async start() {
    try {
      this.dom.loadingStatus.textContent = '載入 Jolt 物理引擎...';
      await this.physics.init();

      this.dom.loadingStatus.textContent = '建立黃昏街道與可抓物件...';
      buildDuskStreet(this.scene);
      this.physics.spawnStreetProps(this.scene);

      this.player = new PlayerCharacter(this.scene);
      this.enemyManager = new EnemyManager(this.scene);
      this.enemyManager.spawnWave(1);

      this.dom.loadingOverlay.classList.add('hidden');
      this.ready = true;
      this._showBanner('WAVE 1 — 敵人來襲！', 2.0);
      this._updateHUD();

      this._lastTime = performance.now();
      requestAnimationFrame((t) => this._loop(t));
    } catch (err) {
      console.error('Initialization failed:', err);
      this.dom.loadingStatus.textContent = `初始化失敗：${err.message}`;
    }
  }

  _bindInputs() {
    window.addEventListener('resize', () => {
      this.applyQuality(this.quality);
      this._updateOrientationClass();
    });

    const unlockAudio = () => this.sfx.unlock();
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });

    // Keyboard
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      this.keys.add(code);
      if (code === 'KeyR') {
        this.restart();
      } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
        this._doDodge();
      } else if (code === 'KeyE' && !e.repeat) {
        if (!this.heldTarget) this.grabBestTarget(false);
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyE' && this.heldTarget) {
        this.throwHeld();
      }
    });

    // Pointer lock change
    document.addEventListener('pointerlockchange', () => {
      this.isPointerLocked = document.pointerLockElement === this.dom.canvas;
    });

    // Mouse controls on desktop canvas
    this.dom.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.dom.canvas.addEventListener('mousedown', (e) => {
      if (this.touchVisible || this.gameOver) return;
      if (e.button === 0) {
        // Request pointer lock seamlessly on canvas click if not locked yet, AND grab!
        if (!this.isPointerLocked && this.dom.canvas.requestPointerLock) {
          try { this.dom.canvas.requestPointerLock(); } catch { /* ignore */ }
        }
        if (!this.heldTarget) {
          this.grabBestTarget(false);
        }
      } else if (e.button === 2) {
        this.isDraggingAim = true;
        this.lastPointer.x = e.clientX;
        this.lastPointer.y = e.clientY;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (this.touchVisible) return;
      if (e.button === 0 && this.heldTarget) {
        this.throwHeld();
      } else if (e.button === 2) {
        this.isDraggingAim = false;
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (this.touchVisible || this.gameOver) return;
      if (this.isPointerLocked) {
        this.camYaw -= e.movementX * 0.0026;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + e.movementY * 0.0022, -0.22, 0.78);
      } else if (this.isDraggingAim) {
        const dx = e.clientX - this.lastPointer.x;
        const dy = e.clientY - this.lastPointer.y;
        this.lastPointer.x = e.clientX;
        this.lastPointer.y = e.clientY;
        this.camYaw -= dx * 0.0052;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0042, -0.22, 0.78);
      }
    });

    // HUD Buttons
    this.dom.btnQuality.addEventListener('click', () => {
      this.applyQuality(this.quality === 'high' ? 'medium' : 'high');
    });
    this.dom.btnFullscreen.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });
    this.dom.btnRestartHud.addEventListener('click', () => this.restart());
    this.dom.btnRestartEnd.addEventListener('click', () => this.restart());
    this.dom.btnDismissLandscape.addEventListener('click', () => {
      document.body.classList.add('dismiss-landscape');
    });

    // Touch controls: Left virtual joystick
    let joyTouchId = null;
    const joyMaxR = 44;
    const updateJoy = (clientX, clientY) => {
      const rect = this.dom.joyBase.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > joyMaxR) {
        dx = (dx / dist) * joyMaxR;
        dy = (dy / dist) * joyMaxR;
      }
      this.dom.joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.joyVec.x = dx / joyMaxR;
      this.joyVec.z = -dy / joyMaxR;
    };

    this.dom.joyZone.addEventListener('touchstart', (e) => {
      if (joyTouchId !== null) return;
      const t = e.changedTouches[0];
      joyTouchId = t.identifier;
      updateJoy(t.clientX, t.clientY);
    }, { passive: true });

    this.dom.joyZone.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyTouchId) {
          updateJoy(t.clientX, t.clientY);
          break;
        }
      }
    }, { passive: true });

    const endJoy = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyTouchId) {
          joyTouchId = null;
          this.joyVec.x = 0;
          this.joyVec.z = 0;
          this.dom.joyKnob.style.transform = 'translate(0px, 0px)';
          break;
        }
      }
    };
    this.dom.joyZone.addEventListener('touchend', endJoy, { passive: true });
    this.dom.joyZone.addEventListener('touchcancel', endJoy, { passive: true });

    // Touch controls: Right half-screen drag aim
    let aimTouchId = null;
    let aimLast = { x: 0, y: 0 };
    this.dom.aimZone.addEventListener('touchstart', (e) => {
      if (aimTouchId !== null) return;
      const t = e.changedTouches[0];
      aimTouchId = t.identifier;
      aimLast.x = t.clientX;
      aimLast.y = t.clientY;
    }, { passive: true });

    this.dom.aimZone.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === aimTouchId) {
          const dx = t.clientX - aimLast.x;
          const dy = t.clientY - aimLast.y;
          aimLast.x = t.clientX;
          aimLast.y = t.clientY;
          this.camYaw -= dx * 0.0062;
          this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0046, -0.22, 0.78);
          break;
        }
      }
    }, { passive: true });

    const endAim = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === aimTouchId) {
          aimTouchId = null;
          break;
        }
      }
    };
    this.dom.aimZone.addEventListener('touchend', endAim, { passive: true });
    this.dom.aimZone.addEventListener('touchcancel', endAim, { passive: true });

    // Touch action buttons
    this.dom.btnTouchGrab.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.sfx.unlock();
      if (!this.heldTarget) this.grabBestTarget(false);
    });
    this.dom.btnTouchThrow.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.sfx.unlock();
      if (this.heldTarget) this.throwHeld();
    });
    this.dom.btnTouchDodge.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.sfx.unlock();
      this._doDodge();
    });
  }

  _getMoveInput() {
    let x = this.joyVec.x;
    let z = this.joyVec.z;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    const len = Math.hypot(x, z);
    if (len > 1) {
      x /= len;
      z /= len;
    }
    return { x, z };
  }

  _doDodge() {
    if (this.gameOver || !this.player) return;
    const inp = this._getMoveInput();
    const forward = new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    const right = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
    const worldDir = new THREE.Vector3().addScaledVector(forward, inp.z).addScaledVector(right, inp.x);
    if (this.player.triggerDodge(worldDir)) {
      this.sfx.playDodge();
    }
  }

  _getAimDirection() {
    const dir = new THREE.Vector3(0, 0, -1);
    dir.applyEuler(new THREE.Euler(-this.camPitch, this.camYaw, 0, 'YXZ'));
    return dir.normalize();
  }

  _findGrabCandidate(ignoreAimCone = false) {
    const aimDir = this._getAimDirection();
    const camPos = this.camera.position;
    const pPos = this.player.pos;
    const maxDist = this.isBurstActive ? 22 : 16;

    let best = null;
    let bestScore = Infinity;

    // Check props
    for (const prop of this.physics.props) {
      const pos = prop.mesh.position;
      const distPlayer = pos.distanceTo(pPos);
      if (distPlayer > maxDist) continue;

      if (ignoreAimCone) {
        if (distPlayer < bestScore) {
          bestScore = distPlayer;
          best = { kind: 'prop', ref: prop };
        }
        continue;
      }

      const toObj = pos.clone().sub(camPos);
      const dCam = toObj.length();
      const dot = toObj.divideScalar(Math.max(0.001, dCam)).dot(aimDir);
      if (dot < 0.72 && distPlayer > 4.5) continue;

      const score = (1 - dot) * 18 + distPlayer * 0.45;
      if (score < bestScore) {
        bestScore = score;
        best = { kind: 'prop', ref: prop };
      }
    }

    // Also allow grabbing alive enemies!
    for (const enemy of this.enemyManager.enemies) {
      if (!enemy.alive || enemy.state === 'grabbed') continue;
      const ePos = enemy.pos.clone().add(new THREE.Vector3(0, 1.0, 0));
      const distPlayer = ePos.distanceTo(pPos);
      if (distPlayer > maxDist * 0.85) continue;

      if (ignoreAimCone) {
        // Slight preference for props over enemies if closer, otherwise grab enemy
        const score = distPlayer + 0.5;
        if (score < bestScore) {
          bestScore = score;
          best = { kind: 'enemy', ref: enemy };
        }
        continue;
      }

      const toE = ePos.sub(camPos);
      const dCam = toE.length();
      const dot = toE.divideScalar(Math.max(0.001, dCam)).dot(aimDir);
      if (dot < 0.82) continue;

      const score = (1 - dot) * 16 + distPlayer * 0.5;
      if (score < bestScore) {
        bestScore = score;
        best = { kind: 'enemy', ref: enemy };
      }
    }

    return best;
  }

  grabBestTarget(nearestOnly = false) {
    if (this.gameOver || !this.ready) return null;
    if (this.heldTarget) return this.getHeldInfo();
    const cand = this._findGrabCandidate(nearestOnly);
    if (!cand) return null;

    this.heldTarget = cand;
    if (cand.kind === 'enemy') {
      cand.ref.state = 'grabbed';
      cand.ref.vel.set(0, 0, 0);
    } else {
      cand.ref.thrownTimer = 0;
    }
    this.sfx.playGrab();
    this._updateHUD();
    return this.getHeldInfo();
  }

  getHeldInfo() {
    if (!this.heldTarget) return null;
    return {
      name: this.heldTarget.ref.name,
      mass: this.heldTarget.ref.mass,
      isEnemy: this.heldTarget.kind === 'enemy',
    };
  }

  throwHeld() {
    if (!this.heldTarget) return false;
    const aimDir = this._getAimDirection();
    // Slight upward assist so throws arc cleanly across the street
    aimDir.y = THREE.MathUtils.clamp(aimDir.y + 0.08, -0.35, 0.55);
    aimDir.normalize();

    if (this.heldTarget.kind === 'prop') {
      this.physics.throwProp(this.heldTarget.ref, aimDir, this.isBurstActive);
    } else {
      this.enemyManager.throwEnemy(this.heldTarget.ref, aimDir, this.isBurstActive);
    }

    this.heldTarget = null;
    this.player.triggerThrowAnim();
    this.sfx.playThrow();
    this.addEmotion(4);
    this.cameraShake = Math.max(this.cameraShake, 0.14);
    this._updateHUD();
    return true;
  }

  addEmotion(amount) {
    if (this.isBurstActive || this.gameOver) return;
    this.setEmotion(this.emotionValue + amount);
  }

  setEmotion(v) {
    const clamped = THREE.MathUtils.clamp(Number(v) || 0, 0, 100);
    this.emotionValue = clamped;
    if (this.emotionValue >= 100 && !this.isBurstActive && !this.gameOver) {
      this._triggerBurst();
    }
    this._updateHUD();
  }

  _triggerBurst() {
    this.isBurstActive = true;
    this.burstTimer = BURST_DURATION;
    this.emotionValue = 100;
    document.body.classList.add('burst-active');

    this.hitStopTimer = 0.11;
    this.cameraShake = 0.65;
    this.vfx.triggerImpactRays(1.0);
    this.vfx.spawnShockwave(this.player.pos, 0x6cf8ff, 18, 0.62);
    this.vfx.spawnShockwave(this.player.pos, 0xff70cc, 13.5, 0.46);
    this.vfx.spawnShockwave(this.player.pos, 0xffffff, 9.5, 0.34);
    this.sfx.playBurst();
    this._showBanner('100% — 念力爆發！！', 2.2);

    // Shockwave blasts back nearby enemies and damages them
    for (const e of this.enemyManager.enemies) {
      if (!e.alive) continue;
      const diff = new THREE.Vector3().subVectors(e.pos, this.player.pos);
      const dist = diff.length();
      if (dist < 15) {
        const dir = dist > 0.01 ? diff.divideScalar(dist) : new THREE.Vector3(0, 0, -1);
        const kb = dir.multiplyScalar(18).add(new THREE.Vector3(0, 7.5, 0));
        this.enemyManager.damageEnemy(e, 34, kb, this._enemyCallbacks());
      }
    }
  }

  _endBurst() {
    this.isBurstActive = false;
    this.burstTimer = 0;
    this.emotionValue = 0;
    document.body.classList.remove('burst-active');
    this._updateHUD();
  }

  _enemyCallbacks() {
    return {
      onTelegraph: () => {
        this.sfx.playTelegraph();
      },
      onPlayerHit: (dmg) => {
        this.damagePlayer(dmg);
      },
      onImpact: (pos, speed) => {
        this.vfx.spawnImpactBurst(pos, 0xffd166, 12);
        this.sfx.playImpact(speed > 14);
        this.cameraShake = Math.max(this.cameraShake, 0.25);
      },
      onDamage: (enemy, dmg, isKO) => {
        this._spawnFloatingText(enemy.pos.clone().add(new THREE.Vector3(0, 2.0, 0)), isKO ? `KO! ${dmg}` : `${dmg}`, isKO ? 'ko' : '');
        this.addEmotion(isKO ? 16 : 9);
        this.scoreValue += isKO ? 250 : Math.round(dmg * 2);
        if (isKO) {
          this.koCount++;
          this.vfx.spawnImpactBurst(enemy.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 0x5cf8ff, 18);
          this.vfx.triggerImpactRays(0.55);
          this.hitStopTimer = Math.max(this.hitStopTimer, 0.065);
          this.cameraShake = Math.max(this.cameraShake, 0.32);
        }
        this._updateHUD();
      },
    };
  }

  damagePlayer(amount) {
    if (this.gameOver || !this.player) return;
    const took = this.player.takeDamage(amount);
    if (!took) return;

    this.sfx.playPlayerHurt();
    this.addEmotion(15); // Getting hit spikes emotion fast!
    this.cameraShake = Math.max(this.cameraShake, 0.35);
    this._spawnFloatingText(this.player.pos.clone().add(new THREE.Vector3(0, 1.9, 0)), `-${amount}`, 'player-hit');

    this.dom.damageFlash.style.opacity = '1';
    setTimeout(() => {
      this.dom.damageFlash.style.opacity = '0';
    }, 140);

    if (this.player.hp <= 0) {
      this._finishGame(false);
    }
    this._updateHUD();
  }

  spawnWave(n) {
    this.currentWave = Math.max(1, Number(n) || 1);
    this.gameOver = false;
    this.victory = false;
    this.waveClearDelay = 0;
    this.dom.endOverlay.classList.add('hidden');
    if (this.heldTarget && this.heldTarget.kind === 'enemy') this.heldTarget = null;
    this.enemyManager.spawnWave(this.currentWave);
    this._showBanner(`WAVE ${this.currentWave} — 敵人來襲！`, 2.0);
    this._updateHUD();
  }

  nextWave() {
    if (this.currentWave >= TOTAL_WAVES) {
      this._finishGame(true);
    } else {
      this.spawnWave(this.currentWave + 1);
    }
  }

  _finishGame(isVictory) {
    this.gameOver = true;
    this.victory = isVictory;
    if (document.pointerLockElement === this.dom.canvas) {
      document.exitPointerLock?.();
    }
    this.dom.endTitle.textContent = isVictory ? 'STAGE CLEAR!' : 'KNOCKED OUT';
    this.dom.endTitle.style.color = isVictory ? '#5cf8ff' : '#ff5268';
    this.dom.endSubtitle.textContent = isVictory
      ? '你用念力平息了黃昏街道的騷動！'
      : '體力耗盡——按 R 或點擊重開再戰一波！';
    this.dom.endScore.textContent = String(this.scoreValue);
    this.dom.endKo.textContent = String(this.koCount);
    this.dom.endWave.textContent = `${this.currentWave} / ${TOTAL_WAVES}`;
    this.dom.endOverlay.classList.remove('hidden');
  }

  restart() {
    if (!this.ready) return;
    this._endBurst();
    this.heldTarget = null;
    this.scoreValue = 0;
    this.koCount = 0;
    this.currentWave = 1;
    this.gameOver = false;
    this.victory = false;
    this.waveClearDelay = 0;
    this.camYaw = 0;
    this.camPitch = 0.22;
    this.player.reset();
    this.physics.resetProps();
    this.enemyManager.spawnWave(1);
    this.dom.endOverlay.classList.add('hidden');
    this._showBanner('WAVE 1 — 敵人來襲！', 2.0);
    this._updateHUD();
  }

  _showBanner(text, duration = 1.8) {
    this.dom.centerBanner.textContent = text;
    this.dom.centerBanner.classList.add('show');
    this.bannerTimer = duration;
  }

  _spawnFloatingText(worldPos, text, cls = '') {
    const el = document.createElement('div');
    el.className = `dmg-pop ${cls}`;
    el.textContent = text;
    this.dom.floatingLayer.appendChild(el);
    this.floatingPops.push({ el, worldPos: worldPos.clone(), age: 0, life: 0.85 });
  }

  _updateFloatingTexts(dt) {
    for (let i = this.floatingPops.length - 1; i >= 0; i--) {
      const f = this.floatingPops[i];
      f.age += dt;
      if (f.age >= f.life) {
        f.el.remove();
        this.floatingPops.splice(i, 1);
        continue;
      }
      f.worldPos.y += dt * 1.4;
      const proj = f.worldPos.clone().project(this.camera);
      if (proj.z > 1) {
        f.el.style.display = 'none';
      } else {
        f.el.style.display = 'block';
        const sx = (proj.x * 0.5 + 0.5) * window.innerWidth;
        const sy = (-proj.y * 0.5 + 0.5) * window.innerHeight;
        f.el.style.left = `${sx}px`;
        f.el.style.top = `${sy}px`;
        f.el.style.opacity = String(1 - f.age / f.life);
      }
    }
  }

  _checkPropEnemyCollisions() {
    const callbacks = this._enemyCallbacks();
    for (const p of this.physics.props) {
      if (p.thrownTimer <= 0 && !this.isBurstActive) continue;
      if (p.hitCooldown > 0) continue;

      const vel = this.physics.getBodyVelocity(p.bodyId);
      const speed = vel.length();
      if (speed < 5.5) continue;

      const pPos = p.mesh.position;
      const hitRadius = p.type === 'vending' ? 1.35 : p.type === 'bench' ? 1.2 : 0.95;

      for (const e of this.enemyManager.enemies) {
        if (!e.alive || e.state === 'grabbed') continue;
        const eCenter = e.pos.clone().add(new THREE.Vector3(0, 1.0, 0));
        if (eCenter.distanceTo(pPos) < hitRadius + 0.48) {
          // Damage scales with speed * mass (clamped so heavy fast throws feel devastating!)
          const rawDmg = speed * Math.pow(p.mass, 0.55) * 0.58 * (this.isBurstActive ? 1.35 : 1.0);
          const dmg = THREE.MathUtils.clamp(rawDmg, 16, 130);
          const kbDir = vel.clone().normalize();
          const kbSpeed = THREE.MathUtils.clamp(speed * 0.65 + p.mass * 0.08, 8, 22);
          const kb = kbDir.multiplyScalar(kbSpeed);
          kb.y = Math.max(4.5, kb.y + 3.5);

          this.enemyManager.damageEnemy(e, dmg, kb, callbacks);
          p.hitCooldown = 0.22;

          // Impact feel: hit-stop freeze frame + sparks + sound
          this.vfx.spawnImpactBurst(eCenter, p.mass >= 50 ? 0xff7b42 : 0xffe26a, p.mass >= 50 ? 18 : 10);
          this.vfx.spawnShockwave(eCenter, 0xffb85c, p.mass >= 50 ? 5.5 : 3.2, 0.28);
          this.sfx.playImpact(p.mass >= 40 || speed > 16);
          this.hitStopTimer = Math.max(this.hitStopTimer, p.mass >= 50 ? 0.068 : 0.042);
          this.cameraShake = Math.max(this.cameraShake, p.mass >= 50 ? 0.34 : 0.18);
          break;
        }
      }
    }
  }

  _updateCamera(dt) {
    const targetFov = this.isBurstActive ? 72 : this.player.dodgeTimer > 0 ? 68 : 62;
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 8));
    this.camera.updateProjectionMatrix();

    // 3rd-person over-shoulder follow camera
    const dist = 5.6;
    const lookTarget = this.player.pos.clone().add(new THREE.Vector3(0, 1.55, 0));
    const right = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
    lookTarget.addScaledVector(right, 0.55);

    const offset = new THREE.Vector3(
      Math.sin(this.camYaw) * Math.cos(this.camPitch) * dist,
      Math.sin(this.camPitch) * dist + 0.5,
      Math.cos(this.camYaw) * Math.cos(this.camPitch) * dist
    );
    const desiredCamPos = lookTarget.clone().add(offset);
    desiredCamPos.y = Math.max(0.8, desiredCamPos.y);

    if (this.cameraShake > 0) {
      desiredCamPos.x += (Math.random() - 0.5) * this.cameraShake;
      desiredCamPos.y += (Math.random() - 0.5) * this.cameraShake;
      this.cameraShake = Math.max(0, this.cameraShake - dt * 2.4);
    }

    this.camera.position.lerp(desiredCamPos, Math.min(1, dt * 16));
    const aimPoint = lookTarget.clone().addScaledVector(this._getAimDirection(), 18);
    this.camera.lookAt(aimPoint);
  }

  _updateHUD() {
    if (!this.player) return;
    this.dom.hpText.textContent = `${Math.ceil(this.player.hp)} / ${this.player.maxHp}`;
    this.dom.hpBarFill.style.width = `${(this.player.hp / this.player.maxHp) * 100}%`;
    this.dom.waveText.textContent = `${this.currentWave} / ${TOTAL_WAVES}`;
    this.dom.enemiesText.textContent = String(this.enemyManager ? this.enemyManager.aliveCount() : 0);
    this.dom.koText.textContent = String(this.koCount);
    this.dom.scoreText.textContent = String(this.scoreValue);

    const emo = Math.floor(this.emotionValue);
    this.dom.emotionValue.innerHTML = `${emo}<span class="pct">%</span>`;
    this.dom.emotionValue.classList.remove('high', 'critical', 'burst');
    if (this.isBurstActive) {
      this.dom.emotionValue.classList.add('burst');
      this.dom.emotionCaption.textContent = 'PSYCHIC BURST!!';
      this.dom.burstTimerFill.style.width = `${(this.burstTimer / BURST_DURATION) * 100}%`;
    } else {
      this.dom.emotionCaption.textContent = 'EMOTION';
      if (emo >= 80) this.dom.emotionValue.classList.add('critical');
      else if (emo >= 50) this.dom.emotionValue.classList.add('high');
    }

    // Crosshair & target info
    this.dom.crosshair.classList.toggle('holding', !!this.heldTarget);
    this.dom.crosshair.classList.toggle('has-target', !this.heldTarget && !!this.aimTarget);
    if (this.heldTarget) {
      const r = this.heldTarget.ref;
      this.dom.targetLabel.textContent = `念力抓取中：${r.name} (${r.mass}kg)`;
    } else if (this.aimTarget) {
      const r = this.aimTarget.ref;
      this.dom.targetLabel.textContent = `[抓] ${r.name} (${r.mass}kg)`;
    } else {
      this.dom.targetLabel.textContent = '';
    }
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));

    const rawDt = Math.min(0.05, (now - this._lastTime) / 1000);
    this._lastTime = now;

    // FPS counter
    this._fpsFrames++;
    this._fpsAccum += rawDt;
    if (this._fpsAccum >= 0.4) {
      this.fpsValue = Math.round(this._fpsFrames / this._fpsAccum);
      this.dom.fpsText.textContent = `${this.fpsValue} FPS`;
      this._fpsFrames = 0;
      this._fpsAccum = 0;
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= rawDt;
      if (this.bannerTimer <= 0) this.dom.centerBanner.classList.remove('show');
    }

    // Hit-stop freeze frame for juicy anime impacts
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt);
      this.vfx.update(rawDt * 0.2, this.isBurstActive, this.player.dodgeTimer > 0);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const dt = this.gameOver ? rawDt * 0.2 : rawDt;

    // Burst timer & swirling levitation
    if (this.isBurstActive && !this.gameOver) {
      this.burstTimer -= dt;
      this.physics.applyBurstLevitation(this.player.pos, dt, now * 0.001);
      if (this.burstTimer <= 0) {
        this._endBurst();
      }
    }

    // Player update
    const moveInput = this.gameOver ? { x: 0, z: 0 } : this._getMoveInput();
    this.player.update(dt, moveInput, this.camYaw, !!this.heldTarget, this.isBurstActive);

    // Telekinesis hold force
    if (this.heldTarget) {
      const aimDir = this._getAimDirection();
      const holdDist = this.heldTarget.ref.mass >= 80 ? 4.1 : 3.3;
      const holdPos = this.player.pos
        .clone()
        .add(new THREE.Vector3(0, 1.85, 0))
        .addScaledVector(aimDir, holdDist);
      holdPos.y = Math.max(1.25, holdPos.y);

      if (this.heldTarget.kind === 'prop') {
        this.physics.applySpringHold(this.heldTarget.ref, holdPos, this.isBurstActive);
        this.vfx.updateTether(true, this.player.getHandWorldPos(), this.heldTarget.ref.mesh.position, this.isBurstActive);
      } else {
        const e = this.heldTarget.ref;
        if (!e.alive) {
          this.heldTarget = null;
          this.vfx.updateTether(false);
        } else {
          e.pos.lerp(holdPos, Math.min(1, dt * (this.isBurstActive ? 12 : 7.5)));
          this.vfx.updateTether(true, this.player.getHandWorldPos(), e.pos.clone().add(new THREE.Vector3(0, 1, 0)), this.isBurstActive);
        }
      }
    } else {
      this.vfx.updateTether(false);
    }

    // Step Jolt Physics
    this.physics.step(dt, (prop, pos, impactSpeed) => {
      // Prop slammed hard into wall/ground
      this.vfx.spawnImpactBurst(pos, 0xffc864, 8);
      this.sfx.playImpact(prop.mass >= 40 || impactSpeed > 18);
      this.addEmotion(4);
    });

    // Update Enemies & check prop impacts
    if (!this.gameOver) {
      this.enemyManager.update(dt, this.player, this.camera, this.isBurstActive, this._enemyCallbacks());
      this._checkPropEnemyCollisions();

      // Wave progression check
      if (this.enemyManager.aliveCount() === 0 && this.waveClearDelay <= 0) {
        if (this.currentWave >= TOTAL_WAVES) {
          this._finishGame(true);
        } else {
          this.waveClearDelay = 2.0;
          this._showBanner(`WAVE ${this.currentWave} CLEAR! 準備下一波...`, 1.8);
          this.scoreValue += 400;
        }
      }
      if (this.waveClearDelay > 0) {
        this.waveClearDelay -= dt;
        if (this.waveClearDelay <= 0 && !this.gameOver) {
          this.nextWave();
        }
      }
    }

    // Highlight grabbable candidate & soft Fresnel prop auras + subtle psychic motes
    this.aimTarget = this.heldTarget ? null : this._findGrabCandidate(false);
    const timeSec = now * 0.001;
    for (const p of this.physics.props) {
      const isHeld = this.heldTarget && this.heldTarget.kind === 'prop' && this.heldTarget.ref === p;
      const isAimed = this.aimTarget && this.aimTarget.kind === 'prop' && this.aimTarget.ref === p;
      const targetOp = isHeld ? 0.92 : isAimed ? 0.58 : this.isBurstActive ? 0.32 : 0;
      p.aura.visible = targetOp > 0.01;
      if (p.aura.visible) {
        const colHex = isHeld ? 0xff78e8 : 0x62f6ff;
        p.auraMat.uniforms.uOpacity.value = targetOp;
        p.auraMat.uniforms.uColor.value.setHex(colHex);
        p.auraMat.uniforms.uTime.value = timeSec;
        p.haloMat.opacity = isHeld ? 0.72 : isAimed ? 0.45 : 0.22;
        p.haloMat.color.setHex(colHex);
        p.auraHalo.rotation.z += dt * (isHeld ? 4.2 : 1.8);
        p.auraHalo.rotation.y += dt * 1.4;
      }
    }

    // Spawn soft psychic energy particles around held target or player during burst
    if (this.heldTarget && Math.random() < dt * 16) {
      const tPos = this.heldTarget.kind === 'prop'
        ? this.heldTarget.ref.mesh.position
        : this.heldTarget.ref.pos.clone().add(new THREE.Vector3(0, 1.0, 0));
      this.vfx.spawnPsychicMote(tPos, this.isBurstActive ? 0xff78e8 : 0x6ef8ff, 0.7);
    }
    if (this.isBurstActive && Math.random() < dt * 18) {
      this.vfx.spawnPsychicMote(
        this.player.pos.clone().add(new THREE.Vector3(0, 0.9, 0)),
        Math.random() > 0.45 ? 0x6ef8ff : 0xd470ff,
        0.95
      );
    }

    this._updateCamera(rawDt);
    this.vfx.update(rawDt, this.isBurstActive, this.player.dodgeTimer > 0);
    this._updateFloatingTexts(rawDt);
    this._updateHUD();

    this.renderer.render(this.scene, this.camera);
  }

  _exposeAutomationAPI() {
    const self = this;
    window.__game = {
      get ready() { return self.ready; },
      playerPos: () => ({
        x: Number(self.player.pos.x.toFixed(2)),
        y: Number(self.player.pos.y.toFixed(2)),
        z: Number(self.player.pos.z.toFixed(2)),
      }),
      emotion: () => Math.round(self.emotionValue),
      setEmotion: (v) => self.setEmotion(v),
      burstActive: () => self.isBurstActive,
      wave: () => self.currentWave,
      enemiesAlive: () => (self.enemyManager ? self.enemyManager.aliveCount() : 0),
      score: () => self.scoreValue,
      playerHp: () => Math.round(self.player ? self.player.hp : 0),
      grabNearest: () => self.grabBestTarget(true),
      heldObject: () => self.getHeldInfo(),
      throwHeld: () => self.throwHeld(),
      spawnWave: (n) => self.spawnWave(n),
      nextWave: () => self.nextWave(),
      damagePlayer: (v) => self.damagePlayer(Number(v) || 10),
      restart: () => self.restart(),
      get fps() { return self.fpsValue; },
      objectPositions: () => self.physics.getObjectPositions(),
      get touchVisible() { return self.touchVisible; },
      get quality() { return self.quality; },
      setQuality: (q) => self.applyQuality(q),
    };
  }
}

const game = new PsychicBurstGame();
game.start();
