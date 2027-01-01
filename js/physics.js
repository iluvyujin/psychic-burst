import * as THREE from 'three';
import initJolt from 'jolt-physics';
import { ARENA_BOUNDS } from './street.js';
import {
  createVendingMachineTexture,
  createCrateTexture,
  createDrumTexture,
  createSignboardTexture,
} from './textures.js';

const LAYER_NON_MOVING = 0;
const LAYER_MOVING = 1;
const NUM_OBJECT_LAYERS = 2;
const MAX_LINEAR_SPEED = 42.0;

function createFresnelAuraMaterial(colorHex = 0x56f5ff) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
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
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        if (uOpacity <= 0.005) discard;
        float ndotv = clamp(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.6);
        float wave = 0.82 + 0.18 * sin(vLocalPos.y * 9.0 - uTime * 6.5);
        float alpha = fresnel * wave * uOpacity;
        vec3 col = mix(uColor, vec3(1.0), fresnel * 0.45);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

export class PhysicsWorld {
  constructor() {
    this.Jolt = null;
    this.joltInterface = null;
    this.physicsSystem = null;
    this.bodyInterface = null;
    this.props = []; // Array of dynamic grabbable prop descriptors
    this.staticBodies = [];
    this._tmpVec3 = null;
  }

  async init() {
    const Jolt = await initJolt();
    this.Jolt = Jolt;

    const settings = new Jolt.JoltSettings();
    const objectFilter = new Jolt.ObjectLayerPairFilterTable(NUM_OBJECT_LAYERS);
    objectFilter.EnableCollision(LAYER_NON_MOVING, LAYER_MOVING);
    objectFilter.EnableCollision(LAYER_MOVING, LAYER_MOVING);

    const BP_LAYER_NON_MOVING = new Jolt.BroadPhaseLayer(0);
    const BP_LAYER_MOVING = new Jolt.BroadPhaseLayer(1);
    const bpInterface = new Jolt.BroadPhaseLayerInterfaceTable(NUM_OBJECT_LAYERS, 2);
    bpInterface.MapObjectToBroadPhaseLayer(LAYER_NON_MOVING, BP_LAYER_NON_MOVING);
    bpInterface.MapObjectToBroadPhaseLayer(LAYER_MOVING, BP_LAYER_MOVING);

    settings.mObjectLayerPairFilter = objectFilter;
    settings.mBroadPhaseLayerInterface = bpInterface;
    settings.mObjectVsBroadPhaseLayerFilter = new Jolt.ObjectVsBroadPhaseLayerFilterTable(
      bpInterface,
      2,
      objectFilter,
      NUM_OBJECT_LAYERS
    );

    this.joltInterface = new Jolt.JoltInterface(settings);
    Jolt.destroy(settings);
    Jolt.destroy(BP_LAYER_NON_MOVING);
    Jolt.destroy(BP_LAYER_MOVING);

    this.physicsSystem = this.joltInterface.GetPhysicsSystem();
    this.bodyInterface = this.physicsSystem.GetBodyInterface();
    this.physicsSystem.SetGravity(new Jolt.Vec3(0, -18.5, 0));

    this._createArenaColliders();
  }

  _addStaticBox(cx, cy, cz, hx, hy, hz) {
    const Jolt = this.Jolt;
    const shape = new Jolt.BoxShape(new Jolt.Vec3(hx, hy, hz), 0.05, null);
    const bcs = new Jolt.BodyCreationSettings(
      shape,
      new Jolt.RVec3(cx, cy, cz),
      new Jolt.Quat(0, 0, 0, 1),
      Jolt.EMotionType_Static,
      LAYER_NON_MOVING
    );
    bcs.mFriction = 0.72;
    bcs.mRestitution = 0.18;
    const body = this.bodyInterface.CreateBody(bcs);
    this.bodyInterface.AddBody(body.GetID(), Jolt.EActivation_DontActivate);
    Jolt.destroy(bcs);
    this.staticBodies.push(body);
    return body;
  }

  _createArenaColliders() {
    // Ground floor (thick static slab so nothing tunnels through)
    this._addStaticBox(0, -1.0, 0, 30, 1.0, 42);
    // Sidewalks
    this._addStaticBox(-7.8, ARENA_BOUNDS.sidewalkHeight * 0.5, 0, 2.4, ARENA_BOUNDS.sidewalkHeight * 0.5, 34);
    this._addStaticBox(7.8, ARENA_BOUNDS.sidewalkHeight * 0.5, 0, 2.4, ARENA_BOUNDS.sidewalkHeight * 0.5, 34);

    // Thick invisible boundary walls along buildings & street ends (prevents clipping/escaping)
    const wallThick = 2.0;
    const wallHeight = 14.0;
    this._addStaticBox(-(ARENA_BOUNDS.halfWidth + wallThick), wallHeight * 0.5, 0, wallThick, wallHeight * 0.5, 32);
    this._addStaticBox(ARENA_BOUNDS.halfWidth + wallThick, wallHeight * 0.5, 0, wallThick, wallHeight * 0.5, 32);
    this._addStaticBox(0, wallHeight * 0.5, -(ARENA_BOUNDS.halfLength + wallThick), 16, wallHeight * 0.5, wallThick);
    this._addStaticBox(0, wallHeight * 0.5, ARENA_BOUNDS.halfLength + wallThick, 16, wallHeight * 0.5, wallThick);
    // High ceiling so burst-levitated objects stay inside the street canyon
    this._addStaticBox(0, 15.5, 0, 20, 1.0, 34);
  }

  createDynamicBody({ shapeType, halfExtents, radius, halfHeight, pos, mass, friction = 0.62, restitution = 0.28 }) {
    const Jolt = this.Jolt;
    let shape;
    if (shapeType === 'cylinder') {
      shape = new Jolt.CylinderShape(halfHeight, radius, 0.04, null);
    } else if (shapeType === 'sphere') {
      shape = new Jolt.SphereShape(radius, null);
    } else {
      shape = new Jolt.BoxShape(new Jolt.Vec3(halfExtents[0], halfExtents[1], halfExtents[2]), 0.04, null);
    }

    const bcs = new Jolt.BodyCreationSettings(
      shape,
      new Jolt.RVec3(pos[0], pos[1], pos[2]),
      new Jolt.Quat(0, 0, 0, 1),
      Jolt.EMotionType_Dynamic,
      LAYER_MOVING
    );
    bcs.mMotionQuality = Jolt.EMotionQuality_LinearCast; // CCD to prevent wall tunneling
    bcs.mOverrideMassProperties = Jolt.EOverrideMassProperties_CalculateInertia;
    bcs.mMassPropertiesOverride.mMass = mass;
    bcs.mFriction = friction;
    bcs.mRestitution = restitution;
    bcs.mLinearDamping = 0.14;
    bcs.mAngularDamping = 0.22;

    const body = this.bodyInterface.CreateBody(bcs);
    this.bodyInterface.AddBody(body.GetID(), Jolt.EActivation_Activate);
    Jolt.destroy(bcs);
    return body;
  }

  spawnStreetProps(scene) {
    this.clearProps(scene);

    const crateTex = createCrateTexture();
    const drumBlueTex = createDrumTexture('#2b6696');
    const drumRedTex = createDrumTexture('#a3362c');
    const vendRedTex = createVendingMachineTexture('#c9342d');
    const vendBlueTex = createVendingMachineTexture('#23649e');
    const signTexA = createSignboardTexture('營業中');
    const signTexB = createSignboardTexture('注意');

    const crateMat = new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.85 });
    const drumBlueMat = new THREE.MeshStandardMaterial({ map: drumBlueTex, roughness: 0.55, metalness: 0.45 });
    const drumRedMat = new THREE.MeshStandardMaterial({ map: drumRedTex, roughness: 0.55, metalness: 0.45 });
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xe85a1c, roughness: 0.45 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.35 });
    const trashMat = new THREE.MeshStandardMaterial({ color: 0x5c6670, roughness: 0.5, metalness: 0.55 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x222327, roughness: 0.92 });
    const benchWoodMat = new THREE.MeshStandardMaterial({ color: 0x8c5a32, roughness: 0.82 });
    const benchIronMat = new THREE.MeshStandardMaterial({ color: 0x2b2e34, roughness: 0.5, metalness: 0.7 });

    const makeMesh = (type, variant = 0) => {
      const g = new THREE.Group();
      if (type === 'vending') {
        const vt = variant % 2 === 0 ? vendRedTex : vendBlueTex;
        const sideMat = new THREE.MeshStandardMaterial({
          color: variant % 2 === 0 ? 0xb82e28 : 0x1e5688,
          roughness: 0.42,
          metalness: 0.25,
        });
        const frontMat = new THREE.MeshStandardMaterial({
          map: vt.map,
          emissiveMap: vt.emissiveMap,
          emissive: new THREE.Color(0xdcf0ff),
          emissiveIntensity: 0.85,
          roughness: 0.3,
          metalness: 0.15,
        });
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(1.06, 1.88, 0.78),
          [sideMat, sideMat, sideMat, sideMat, frontMat, sideMat]
        );
        box.castShadow = true;
        box.receiveShadow = true;
        g.add(box);
      } else if (type === 'bicycle') {
        const frameColor = variant % 2 === 0 ? 0x2c78a8 : 0xc4473b;
        const frameMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.35, metalness: 0.65 });
        const wheelGeo = new THREE.TorusGeometry(0.32, 0.045, 8, 18);
        const wFront = new THREE.Mesh(wheelGeo, tireMat);
        wFront.position.set(0.54, -0.14, 0);
        wFront.castShadow = true;
        const wBack = new THREE.Mesh(wheelGeo, tireMat);
        wBack.position.set(-0.54, -0.14, 0);
        wBack.castShadow = true;
        const bar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.02, 8), frameMat);
        bar1.rotation.z = Math.PI / 2;
        bar1.position.set(0, 0.16, 0);
        const bar2 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.65, 8), frameMat);
        bar2.position.set(-0.18, 0.08, 0);
        bar2.rotation.z = 0.25;
        const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.72, 8), frameMat);
        fork.position.set(0.42, 0.14, 0);
        fork.rotation.z = 0.28;
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.56, 8), benchIronMat);
        handle.rotation.x = Math.PI / 2;
        handle.position.set(0.36, 0.46, 0);
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.14), tireMat);
        seat.position.set(-0.24, 0.42, 0);
        g.add(wFront, wBack, bar1, bar2, fork, handle, seat);
      } else if (type === 'drum') {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.94, 16), variant % 2 === 0 ? drumBlueMat : drumRedMat);
        m.castShadow = true;
        m.receiveShadow = true;
        g.add(m);
      } else if (type === 'crate') {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.84, 0.84), crateMat);
        m.castShadow = true;
        m.receiveShadow = true;
        g.add(m);
      } else if (type === 'cone') {
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.07, 0.44), coneMat);
        base.position.y = -0.34;
        const body = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.68, 12), coneMat);
        body.position.y = 0.02;
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.13, 0.14, 12), whiteMat);
        band.position.y = 0.08;
        base.castShadow = true;
        body.castShadow = true;
        g.add(base, body, band);
      } else if (type === 'trashcan') {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.23, 0.78, 14), trashMat);
        m.castShadow = true;
        m.receiveShadow = true;
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.028, 8, 16), benchIronMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.y = 0.38;
        g.add(m, rim);
      } else if (type === 'tire') {
        const m = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.13, 10, 18), tireMat);
        m.rotation.x = Math.PI / 2;
        m.castShadow = true;
        m.receiveShadow = true;
        g.add(m);
      } else if (type === 'signboard') {
        const stex = variant % 2 === 0 ? signTexA : signTexB;
        const smat = new THREE.MeshStandardMaterial({ map: stex, roughness: 0.6 });
        const panel1 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.96, 0.06), smat);
        panel1.position.z = 0.14;
        panel1.rotation.x = -0.18;
        panel1.castShadow = true;
        const panel2 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.96, 0.06), smat);
        panel2.position.z = -0.14;
        panel2.rotation.x = 0.18;
        panel2.castShadow = true;
        g.add(panel1, panel2);
      } else if (type === 'bench') {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.1, 0.48), benchWoodMat);
        seat.position.y = -0.02;
        seat.castShadow = true;
        const back = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.34, 0.08), benchWoodMat);
        back.position.set(0, 0.24, -0.2);
        back.rotation.x = -0.16;
        back.castShadow = true;
        const legL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.44), benchIronMat);
        legL.position.set(-0.68, -0.22, 0);
        const legR = legL.clone();
        legR.position.x = 0.68;
        g.add(seat, back, legL, legR);
      }
      return g;
    };

    // 26 props carefully placed so player has immediate grab targets within 3-6m at spawn (0,0,10)
    const propSpecs = [
      // Right near player spawn (z = 4..12) for instant first-minute fun!
      { type: 'cone', name: '交通錐', mass: 8, shapeType: 'box', halfExtents: [0.22, 0.38, 0.22], pos: [-2.4, 0.5, 7.5] },
      { type: 'cone', name: '交通錐', mass: 8, shapeType: 'box', halfExtents: [0.22, 0.38, 0.22], pos: [2.6, 0.5, 7.0] },
      { type: 'crate', name: '木箱', mass: 18, shapeType: 'box', halfExtents: [0.42, 0.42, 0.42], pos: [-3.8, 0.6, 8.8] },
      { type: 'drum', name: '油桶', mass: 36, shapeType: 'cylinder', radius: 0.33, halfHeight: 0.47, pos: [3.9, 0.65, 8.4] },
      { type: 'bicycle', name: '腳踏車', mass: 24, shapeType: 'box', halfExtents: [0.78, 0.48, 0.25], pos: [-6.4, 0.72, 9.6] },
      { type: 'trashcan', name: '垃圾桶', mass: 14, shapeType: 'cylinder', radius: 0.28, halfHeight: 0.39, pos: [6.3, 0.62, 10.2] },
      { type: 'signboard', name: '招牌板', mass: 16, shapeType: 'box', halfExtents: [0.36, 0.48, 0.26], pos: [-6.6, 0.72, 5.2] },
      { type: 'vending', name: '販賣機', mass: 115, shapeType: 'box', halfExtents: [0.53, 0.94, 0.39], pos: [7.5, 1.18, 6.2] },

      // Mid street (z = -6..4)
      { type: 'tire', name: '輪胎', mass: 15, shapeType: 'cylinder', radius: 0.44, halfHeight: 0.14, pos: [-2.8, 0.3, 2.2] },
      { type: 'crate', name: '木箱', mass: 18, shapeType: 'box', halfExtents: [0.42, 0.42, 0.42], pos: [3.2, 0.6, 1.6] },
      { type: 'drum', name: '油桶', mass: 38, shapeType: 'cylinder', radius: 0.33, halfHeight: 0.47, pos: [-4.1, 0.65, -1.2] },
      { type: 'bench', name: '長椅', mass: 52, shapeType: 'box', halfExtents: [0.84, 0.42, 0.28], pos: [-7.0, 0.66, -2.5] },
      { type: 'bench', name: '長椅', mass: 52, shapeType: 'box', halfExtents: [0.84, 0.42, 0.28], pos: [7.0, 0.66, 0.5] },
      { type: 'bicycle', name: '腳踏車', mass: 24, shapeType: 'box', halfExtents: [0.78, 0.48, 0.25], pos: [6.4, 0.72, -3.8] },
      { type: 'signboard', name: '招牌板', mass: 16, shapeType: 'box', halfExtents: [0.36, 0.48, 0.26], pos: [6.6, 0.72, 3.6] },
      { type: 'vending', name: '販賣機', mass: 120, shapeType: 'box', halfExtents: [0.53, 0.94, 0.39], pos: [-7.5, 1.18, -6.4] },
      { type: 'trashcan', name: '垃圾桶', mass: 14, shapeType: 'cylinder', radius: 0.28, halfHeight: 0.39, pos: [-6.1, 0.62, 1.2] },
      { type: 'cone', name: '交通錐', mass: 8, shapeType: 'box', halfExtents: [0.22, 0.38, 0.22], pos: [1.5, 0.5, -3.4] },

      // Far street (z = -18..-7)
      { type: 'crate', name: '木箱', mass: 20, shapeType: 'box', halfExtents: [0.42, 0.42, 0.42], pos: [-3.0, 0.6, -9.2] },
      { type: 'drum', name: '油桶', mass: 36, shapeType: 'cylinder', radius: 0.33, halfHeight: 0.47, pos: [3.6, 0.65, -8.5] },
      { type: 'tire', name: '輪胎', mass: 15, shapeType: 'cylinder', radius: 0.44, halfHeight: 0.14, pos: [2.2, 0.3, -12.0] },
      { type: 'bicycle', name: '腳踏車', mass: 24, shapeType: 'box', halfExtents: [0.78, 0.48, 0.25], pos: [-6.4, 0.72, -13.2] },
      { type: 'vending', name: '販賣機', mass: 118, shapeType: 'box', halfExtents: [0.53, 0.94, 0.39], pos: [7.5, 1.18, -12.6] },
      { type: 'signboard', name: '招牌板', mass: 16, shapeType: 'box', halfExtents: [0.36, 0.48, 0.26], pos: [-6.5, 0.72, -16.8] },
      { type: 'trashcan', name: '垃圾桶', mass: 14, shapeType: 'cylinder', radius: 0.28, halfHeight: 0.39, pos: [6.2, 0.62, -16.2] },
      { type: 'crate', name: '木箱', mass: 18, shapeType: 'box', halfExtents: [0.42, 0.42, 0.42], pos: [-1.8, 0.6, -15.4] },
    ];

    propSpecs.forEach((spec, idx) => {
      const body = this.createDynamicBody(spec);
      const mesh = makeMesh(spec.type, idx);
      mesh.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);

      // Soft Fresnel psychic glow shell + thin orbital halo ring (no debug wireframe)
      const auraRadius = spec.type === 'vending' ? 1.18 : spec.type === 'bench' ? 1.0 : 0.72;
      const auraGroup = new THREE.Group();
      auraGroup.visible = false;

      const auraGeo = new THREE.SphereGeometry(auraRadius, 24, 18);
      const auraMat = createFresnelAuraMaterial(0x56f5ff);
      const auraShell = new THREE.Mesh(auraGeo, auraMat);
      auraGroup.add(auraShell);

      const haloGeo = new THREE.TorusGeometry(auraRadius * 0.96, 0.022, 8, 40);
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0x56f5ff,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const auraHalo = new THREE.Mesh(haloGeo, haloMat);
      auraHalo.rotation.x = Math.PI * 0.42;
      auraGroup.add(auraHalo);

      mesh.add(auraGroup);

      scene.add(mesh);

      this.props.push({
        id: `prop_${idx}`,
        name: spec.name,
        type: spec.type,
        mass: spec.mass,
        body,
        bodyId: body.GetID(),
        mesh,
        aura: auraGroup,
        auraMat,
        haloMat,
        auraHalo,
        spawnPos: new THREE.Vector3(...spec.pos),
        thrownTimer: 0,
        hitCooldown: 0,
        lastSpeed: 0,
        prevVel: new THREE.Vector3(),
      });
    });
  }

  clearProps(scene) {
    for (const p of this.props) {
      if (scene && p.mesh) scene.remove(p.mesh);
      if (this.bodyInterface && p.bodyId) {
        this.bodyInterface.RemoveBody(p.bodyId);
        this.bodyInterface.DestroyBody(p.bodyId);
      }
    }
    this.props = [];
  }

  resetProps() {
    const Jolt = this.Jolt;
    const zero = new Jolt.Vec3(0, 0, 0);
    const idQ = new Jolt.Quat(0, 0, 0, 1);
    for (const p of this.props) {
      const rpos = new Jolt.RVec3(p.spawnPos.x, p.spawnPos.y, p.spawnPos.z);
      this.bodyInterface.SetPositionAndRotation(p.bodyId, rpos, idQ, Jolt.EActivation_Activate);
      this.bodyInterface.SetLinearVelocity(p.bodyId, zero);
      this.bodyInterface.SetAngularVelocity(p.bodyId, zero);
      Jolt.destroy(rpos);
      p.thrownTimer = 0;
      p.hitCooldown = 0;
      p.lastSpeed = 0;
    }
    Jolt.destroy(zero);
    Jolt.destroy(idQ);
  }

  getBodyPosition(bodyId, out = new THREE.Vector3()) {
    const p = this.bodyInterface.GetPosition(bodyId);
    out.set(p.GetX(), p.GetY(), p.GetZ());
    return out;
  }

  getBodyVelocity(bodyId, out = new THREE.Vector3()) {
    const v = this.bodyInterface.GetLinearVelocity(bodyId);
    out.set(v.GetX(), v.GetY(), v.GetZ());
    return out;
  }

  applySpringHold(prop, targetPos, burstActive) {
    const Jolt = this.Jolt;
    const pos = this.getBodyPosition(prop.bodyId);
    const vel = this.getBodyVelocity(prop.bodyId);
    const diff = targetPos.clone().sub(pos);

    // Weight-sensitive spring-damper: heavy objects accelerate slower & sway more!
    const weightFactor = Math.pow(Math.max(8, prop.mass) / 22, 0.58);
    const kBase = burstActive ? 48.0 : 28.0;
    const cBase = burstActive ? 11.0 : 7.5;
    const stiffness = (kBase / weightFactor) * prop.mass;
    const damping = (cBase / Math.sqrt(weightFactor)) * prop.mass;

    // Gravity compensation + spring + damping
    const fx = diff.x * stiffness - vel.x * damping;
    const fy = diff.y * stiffness - vel.y * damping + prop.mass * 18.5;
    const fz = diff.z * stiffness - vel.z * damping;

    const maxForce = (burstActive ? 9500 : 3400) + prop.mass * 32;
    const fLen = Math.hypot(fx, fy, fz);
    const scale = fLen > maxForce ? maxForce / fLen : 1;

    const force = new Jolt.Vec3(fx * scale, fy * scale, fz * scale);
    this.bodyInterface.ActivateBody(prop.bodyId);
    this.bodyInterface.AddForce(prop.bodyId, force);
    Jolt.destroy(force);

    // Subtle psychic hover wobble torque (more wobble for heavy objects)
    const t = performance.now() * 0.004;
    const wob = (burstActive ? 1.8 : 0.9) * Math.min(2.2, weightFactor);
    const ang = new Jolt.Vec3(
      Math.sin(t + prop.mass) * wob,
      (burstActive ? 2.4 : 0.85),
      Math.cos(t * 1.15) * wob
    );
    this.bodyInterface.SetAngularVelocity(prop.bodyId, ang);
    Jolt.destroy(ang);
  }

  throwProp(prop, aimDir, burstActive) {
    const Jolt = this.Jolt;
    this.bodyInterface.ActivateBody(prop.bodyId);

    // Clear existing velocity slightly so throw goes cleanly where aimed
    const zero = new Jolt.Vec3(0, 0, 0);
    this.bodyInterface.SetLinearVelocity(prop.bodyId, zero);
    Jolt.destroy(zero);

    // Heavy objects travel slightly slower than light ones, unless burst is active
    const baseSpeed = burstActive ? 34.0 : 25.5;
    const speedScale = burstActive ? 1.0 : Math.max(0.62, 1.12 - prop.mass / 260);
    const throwSpeed = baseSpeed * speedScale;

    const imp = new Jolt.Vec3(
      aimDir.x * throwSpeed * prop.mass,
      (aimDir.y * throwSpeed + 2.4) * prop.mass,
      aimDir.z * throwSpeed * prop.mass
    );
    this.bodyInterface.AddImpulse(prop.bodyId, imp);
    Jolt.destroy(imp);

    const spin = new Jolt.Vec3((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10);
    this.bodyInterface.SetAngularVelocity(prop.bodyId, spin);
    Jolt.destroy(spin);

    prop.thrownTimer = 2.6;
    prop.hitCooldown = 0;
  }

  applyBurstLevitation(playerPos, dt, timeSec) {
    const Jolt = this.Jolt;
    for (let i = 0; i < this.props.length; i++) {
      const p = this.props[i];
      if (p.thrownTimer > 0.2) continue;
      const pos = this.getBodyPosition(p.bodyId);
      const dx = pos.x - playerPos.x;
      const dz = pos.z - playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 22) continue;

      const targetY = 2.4 + (i % 5) * 0.65 + Math.sin(timeSec * 2.4 + i) * 0.45;
      const vel = this.getBodyVelocity(p.bodyId);

      // Gentle swirling tangential force around player
      const invD = dist > 0.5 ? 1 / dist : 0;
      const tx = -dz * invD;
      const tz = dx * invD;

      const fy = (targetY - pos.y) * 20.0 * p.mass - vel.y * 4.5 * p.mass + p.mass * 18.5;
      const fx = tx * 8.5 * p.mass - vel.x * 1.4 * p.mass;
      const fz = tz * 8.5 * p.mass - vel.z * 1.4 * p.mass;

      const f = new Jolt.Vec3(fx, fy, fz);
      this.bodyInterface.ActivateBody(p.bodyId);
      this.bodyInterface.AddForce(p.bodyId, f);
      Jolt.destroy(f);
    }
  }

  step(dt, onHardImpact) {
    const Jolt = this.Jolt;
    const clampedDt = Math.min(dt, 1 / 30);
    const subSteps = clampedDt > 1 / 55 ? 2 : 1;
    this.joltInterface.Step(clampedDt, subSteps);

    const pos = new THREE.Vector3();
    const vel = new THREE.Vector3();

    for (const p of this.props) {
      if (p.thrownTimer > 0) p.thrownTimer = Math.max(0, p.thrownTimer - clampedDt);
      if (p.hitCooldown > 0) p.hitCooldown = Math.max(0, p.hitCooldown - clampedDt);

      const jp = this.bodyInterface.GetPosition(p.bodyId);
      const jq = this.bodyInterface.GetRotation(p.bodyId);
      const jv = this.bodyInterface.GetLinearVelocity(p.bodyId);

      pos.set(jp.GetX(), jp.GetY(), jp.GetZ());
      vel.set(jv.GetX(), jv.GetY(), jv.GetZ());

      // Clamp velocity & keep safely inside street arena bounds
      const speed = vel.length();
      if (speed > MAX_LINEAR_SPEED) {
        const s = MAX_LINEAR_SPEED / speed;
        const cv = new Jolt.Vec3(vel.x * s, vel.y * s, vel.z * s);
        this.bodyInterface.SetLinearVelocity(p.bodyId, cv);
        Jolt.destroy(cv);
        vel.multiplyScalar(s);
      }

      // Detect sudden deceleration (slamming into wall/floor/prop) for sparks + emotion gain
      if (p.thrownTimer > 0 && p.lastSpeed > 12 && speed < p.lastSpeed * 0.58 && p.hitCooldown <= 0) {
        p.hitCooldown = 0.25;
        if (onHardImpact) onHardImpact(p, pos.clone(), p.lastSpeed);
      }
      p.lastSpeed = speed;

      // Safety fallback if any object somehow exits arena bounds
      if (
        Math.abs(pos.x) > ARENA_BOUNDS.halfWidth + 1.2 ||
        Math.abs(pos.z) > ARENA_BOUNDS.halfLength + 1.2 ||
        pos.y < -1.5
      ) {
        const rpos = new Jolt.RVec3(
          THREE.MathUtils.clamp(pos.x, -ARENA_BOUNDS.halfWidth + 0.8, ARENA_BOUNDS.halfWidth - 0.8),
          Math.max(1.2, pos.y),
          THREE.MathUtils.clamp(pos.z, -ARENA_BOUNDS.halfLength + 0.8, ARENA_BOUNDS.halfLength - 0.8)
        );
        const zero = new Jolt.Vec3(0, 0, 0);
        this.bodyInterface.SetPosition(p.bodyId, rpos, Jolt.EActivation_Activate);
        this.bodyInterface.SetLinearVelocity(p.bodyId, zero);
        Jolt.destroy(rpos);
        Jolt.destroy(zero);
      }

      p.mesh.position.set(jp.GetX(), jp.GetY(), jp.GetZ());
      p.mesh.quaternion.set(jq.GetX(), jq.GetY(), jq.GetZ(), jq.GetW());
    }
  }

  getObjectPositions() {
    const out = [];
    for (const p of this.props) {
      out.push({
        id: p.id,
        name: p.name,
        mass: p.mass,
        x: Number(p.mesh.position.x.toFixed(2)),
        y: Number(p.mesh.position.y.toFixed(2)),
        z: Number(p.mesh.position.z.toFixed(2)),
      });
    }
    return out;
  }
}
