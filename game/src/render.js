// render.js — the three.js view: instanced blocks, a dusk sky dome with stars, fog, core glows, the beam.
// CORELIGHT is looked at, not read: the frame has to say "floating dusk islands" in one glance at a third size.
// One InstancedMesh per block type, a shader gradient dome, additive sprites and a beam: no shadow map, no
// post-processing, no antialiasing, so a software WebGL2 rasterizer still draws it. All art is made in code.
// v4 pass: the burst that hangs over shot 2's pit is thrown by `burst()` from the crater floor, so the shards in
// the frame are the same debris a player's pick throws, only frozen mid-climb under the flipped pull.

import * as THREE from 'three';
import { AIR, BLOCKS, HOTBAR } from './blocks.js';
import { PLAYER, VIEW } from './config.js';
import { hash3, splitKey } from './math.js';
import { mulberry32 } from './rng.js';

/** The two skies a run can be seen under: the dusk the islands live in, and the void a fall drops into. */
const SKIES = {
  dusk: {
    top: '#0c1132', mid: '#3b2b5e', horizon: '#ff9a52', deep: '#141731', glow: '#ffcf8a', haze: 1,
    fog: '#2b2649', fogNear: 70, fogFar: 320,
    hemiSky: '#9b8de0', hemiGround: '#e0955e', hemi: 1.35,
    sun: '#ffc48c', sunI: 2.55, fill: '#6f88cf', fillI: 0.7, bounce: '#8a6b9e', bounceI: 0.55,
    stars: 0.9,
  },
  void: {
    top: '#03040c', mid: '#0b1120', horizon: '#1d2740', deep: '#04050d', glow: '#3c4d72', haze: 0.45,
    fog: '#090e1a', fogNear: 85, fogFar: 380,
    hemiSky: '#6d7ea9', hemiGround: '#5a3f50', hemi: 2.15,
    sun: '#b6c8ea', sunI: 1.05, fill: '#556ba6', fillI: 0.95, bounce: '#41537f', bounceI: 0.85,
    stars: 1,
  },
};

/** Room for every block the generator, the player and the flip can produce, per type. */
const CAP = { 1: 700, 2: 700, 3: 760, 4: 480, 5: 40, 6: 24, 7: 16, 8: 320, 9: 24 };

const SKY_VERT = `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = `
  varying vec3 vDir;
  uniform vec3 uTop;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uDeep;
  uniform vec3 uGlow;
  uniform float uHaze;
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 c = mix(uHorizon, uMid, smoothstep(-0.06, 0.30, h));
    c = mix(c, uTop, smoothstep(0.26, 0.86, h));
    c = mix(c, uDeep, smoothstep(0.03, -0.60, h));
    float band = pow(max(0.0, 1.0 - abs(h - 0.01) * 3.0), 2.0);
    vec3 across = vec3(d.x, 0.0, d.z);
    float len = length(across);
    float side = len > 0.0001 ? max(0.0, dot(across / len, normalize(vec3(-0.62, 0.0, -0.78)))) : 0.0;
    c += uGlow * band * (0.18 + 0.62 * side) * uHaze;
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }
`;

const BEAM_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BEAM_FRAG = `
  varying vec2 vUv;
  uniform vec3 uColor;
  uniform float uPower;
  uniform float uTime;
  void main() {
    float fade = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.35);
    float bands = 0.72 + 0.28 * sin(vUv.y * 42.0 - uTime * 3.2);
    gl_FragColor = vec4(uColor, fade * bands * uPower);
    #include <colorspace_fragment>
  }
`;

/** A soft radial blob drawn into a canvas: the only texture in the game, and it is generated here. */
function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.2, 'rgba(215,255,255,0.9)');
  g.addColorStop(0.5, 'rgba(120,235,255,0.32)');
  g.addColorStop(0.8, 'rgba(60,120,255,0.08)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class View {
  constructor(canvas, world) {
    this.world = world;
    this.rev = -1;
    this.stage = 0;
    this.prand = mulberry32(20261128);
    this.parts = [];
    this.partMax = 190;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x2a2445, 72, 330);
    this.camera = new THREE.PerspectiveCamera(72, VIEW.width / VIEW.height, 0.05, 1400);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.glow = glowTexture();
    this.tmpObj = new THREE.Object3D();
    this.tmpColor = new THREE.Color();

    this.buildSky();
    this.buildLights();
    this.buildBlocks();
    this.buildMarks();
    this.buildBeam();
    this.buildHeld();
    this.buildParticles();
    this.setSky('dusk');
    this.resize();
    this.sync();
  }

  // ---------------------------------------------------------------- construction

  buildSky() {
    this.skyUniforms = {
      uTop: { value: new THREE.Color('#0a0d26') },
      uMid: { value: new THREE.Color('#2c2450') },
      uHorizon: { value: new THREE.Color('#ff9a52') },
      uDeep: { value: new THREE.Color('#141731') },
      uGlow: { value: new THREE.Color('#ffcf8a') },
      uHaze: { value: 1 },
    };
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(520, 32, 20),
      new THREE.ShaderMaterial({
        uniforms: this.skyUniforms,
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    );
    dome.renderOrder = -10;
    this.scene.add(dome);

    // Stars: two point layers of seeded positions on the upper dome, brighter ones rarer.
    this.starLayers = [];
    const rng = mulberry32(4041);
    for (const [count, size, tint, alpha] of [[260, 2.1, '#d8e2ff', 0.75], [48, 3.4, '#ffe6c2', 0.95]]) {
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i += 1) {
        const a = rng() * Math.PI * 2;
        const y = 0.12 + rng() * 0.86;
        const r = Math.sqrt(Math.max(0, 1 - y * y));
        pos[i * 3] = Math.cos(a) * r * 460;
        pos[i * 3 + 1] = y * 460;
        pos[i * 3 + 2] = Math.sin(a) * r * 460;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        color: tint, size, sizeAttenuation: false, transparent: true,
        opacity: alpha, depthWrite: false, fog: false,
      });
      const points = new THREE.Points(geo, mat);
      points.renderOrder = -9;
      points.frustumCulled = false;
      this.scene.add(points);
      this.starLayers.push({ mat, base: alpha });
    }
  }

  buildLights() {
    this.hemi = new THREE.HemisphereLight(0x9b8de0, 0xe0955e, 1.35);
    this.scene.add(this.hemi);
    // The low sun sits off the islands' south-west, so the sides a player looks at carry the light.
    this.sun = new THREE.DirectionalLight(0xffc48c, 2.55);
    this.sun.position.set(-120, 58, 122);
    this.scene.add(this.sun);
    this.fill = new THREE.DirectionalLight(0x6f88cf, 0.7);
    this.fill.position.set(80, 40, 90);
    this.scene.add(this.fill);
    this.bounce = new THREE.DirectionalLight(0x8a6b9e, 0.55);
    this.bounce.position.set(20, -60, 20);
    this.scene.add(this.bounce);
  }

  buildBlocks() {
    this.geometry = new THREE.BoxGeometry(1, 1, 1);
    this.meshes = new Map();
    this.palette = new Map();
    for (const block of BLOCKS) {
      if (block.id === AIR) continue;
      this.palette.set(block.id, new THREE.Color(block.color));
      const material = block.glow
        ? new THREE.MeshBasicMaterial({ color: 0xffffff })
        : new THREE.MeshLambertMaterial({ color: 0xffffff });
      const mesh = new THREE.InstancedMesh(this.geometry, material, CAP[block.id] ?? 64);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.scene.add(mesh);
      this.meshes.set(block.id, mesh);
    }
  }

  buildMarks() {
    const sprite = (color, scale, opacity) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glow, color, transparent: true, opacity,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      s.scale.setScalar(scale);
      s.visible = false;
      this.scene.add(s);
      return s;
    };
    this.coreSprites = [];
    for (let i = 0; i < 8; i += 1) this.coreSprites.push(sprite('#8ff8ff', 3.6, 0.95));
    this.socketSprites = [];
    for (let i = 0; i < 8; i += 1) this.socketSprites.push(sprite('#9ae8ff', 1.15, 0.26));
    this.beaconGlow = sprite('#ffc074', 2.2, 0.12);
    this.beaconGlow.position.set(0.5, 5.2, 0.5);
  }

  buildBeam() {
    const make = (rTop, rBottom, color, inner) => {
      const geo = new THREE.CylinderGeometry(rTop, rBottom, 82, 14, 1, true);
      geo.translate(0, 41, 0);
      const uniforms = {
        uColor: { value: new THREE.Color(color) },
        uPower: { value: 0 },
        uTime: { value: 0 },
      };
      const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
        uniforms, vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
        side: THREE.DoubleSide, fog: false,
      }));
      mesh.position.set(0.5, 5, 0.5);
      mesh.renderOrder = 4;
      this.scene.add(mesh);
      return { mesh, uniforms, inner };
    };
    this.beams = [make(0.75, 1.25, '#ffb45c', false), make(0.26, 0.45, '#fff2dc', true)];
  }

  buildHeld() {
    this.held = new THREE.Group();
    this.heldBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.24, 0.24),
      new THREE.MeshLambertMaterial({ color: '#8b92a4', emissive: '#000000' }),
    );
    this.heldBox.position.set(0.42, -0.32, -1.02);
    this.heldBox.rotation.set(0.34, 0.72, 0.16);
    this.held.add(this.heldBox);
    this.heldGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glow, color: '#8ff8ff', transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.heldGlow.position.copy(this.heldBox.position);
    this.heldGlow.scale.setScalar(0.62);
    this.held.add(this.heldGlow);
    this.held.visible = false;
    this.camera.add(this.held);
  }

  buildParticles() {
    this.partMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.26, 0.26, 0.26),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      this.partMax,
    );
    this.partMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.partMesh.frustumCulled = false;
    this.partMesh.count = 0;
    this.scene.add(this.partMesh);
  }

  // ---------------------------------------------------------------- world sync

  bindWorld(world) {
    this.world = world;
    this.rev = -1;
    this.parts = [];
    this.partMesh.count = 0;
    this.sync();
  }

  /** Rewrite every instance from the world's cells plus the blocks a flip has in the air. */
  sync() {
    if (!this.world) return;
    const counts = new Map();
    for (const id of this.meshes.keys()) counts.set(id, 0);

    const push = (x, y, z, type, shadeCells) => {
      const mesh = this.meshes.get(type);
      if (!mesh) return;
      const i = counts.get(type);
      if (i >= mesh.instanceMatrix.count) return;
      this.tmpObj.position.set(x + 0.5, y + 0.5, z + 0.5);
      this.tmpObj.scale.setScalar(1);
      this.tmpObj.rotation.set(0, 0, 0);
      this.tmpObj.updateMatrix();
      mesh.setMatrixAt(i, this.tmpObj.matrix);
      const base = this.palette.get(type);
      if (shadeCells) {
        this.tmpColor.copy(base).multiplyScalar(0.88 + hash3(x, y, z) * 0.24);
      } else {
        this.tmpColor.copy(base);
      }
      mesh.setColorAt(i, this.tmpColor);
      counts.set(type, i + 1);
    };

    for (const [key, type] of this.world.cells) {
      const [x, y, z] = splitKey(key);
      push(x, y, z, type, true);
    }
    for (const f of this.world.falling) {
      push(f.x, f.y + this.world.gravity * f.off, f.z, f.type, true);
    }
    for (const [type, mesh] of this.meshes) {
      mesh.count = counts.get(type);
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    this.syncMarks();
    this.rev = this.world.revision;
  }

  syncMarks() {
    let i = 0;
    for (const core of this.world.cores.values()) {
      const s = this.coreSprites[i];
      if (!s) break;
      s.visible = true;
      s.position.set(core.x + 0.5, core.y + 0.5, core.z + 0.5);
      i += 1;
    }
    for (; i < this.coreSprites.length; i += 1) this.coreSprites[i].visible = false;
    for (let k = 0; k < this.socketSprites.length; k += 1) {
      const socket = this.world.sockets[k];
      const s = this.socketSprites[k];
      const open = Boolean(socket) && !socket.filled;
      s.visible = open;
      if (open) s.position.set(socket.x + 0.5, socket.y + 1.02, socket.z + 0.5);
    }
  }

  // ---------------------------------------------------------------- particles

  /** Throw shards off a broken block, in that block's own colour. */
  burst(x, y, z, type, count = 9, life = 0.8) {
    const color = new THREE.Color(BLOCKS[type]?.color ?? '#cdd6e6');
    for (let i = 0; i < count; i += 1) {
      if (this.parts.length >= this.partMax) break;
      const a = this.prand() * Math.PI * 2;
      const speed = 1.3 + this.prand() * 2.6;
      this.parts.push({
        x: x + 0.5 + (this.prand() - 0.5) * 0.7,
        y: y + 0.5 + (this.prand() - 0.5) * 0.7,
        z: z + 0.5 + (this.prand() - 0.5) * 0.7,
        vx: Math.cos(a) * speed,
        vy: 1.4 + this.prand() * 2.8,
        vz: Math.sin(a) * speed,
        age: 0,
        life: life * (0.7 + this.prand() * 0.6),
        color,
      });
    }
    this.drawParticles();
  }

  stepParticles(dt, pull) {
    if (this.parts.length === 0) {
      if (this.partMesh.count !== 0) { this.partMesh.count = 0; }
      return;
    }
    const keep = [];
    for (const p of this.parts) {
      p.age += dt;
      if (p.age >= p.life) continue;
      p.vy += 13 * pull * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= 0.985;
      p.vz *= 0.985;
      keep.push(p);
    }
    this.parts = keep;
    this.drawParticles();
  }

  drawParticles() {
    const mesh = this.partMesh;
    let n = 0;
    for (const p of this.parts) {
      if (n >= this.partMax) break;
      this.tmpObj.position.set(p.x, p.y, p.z);
      this.tmpObj.scale.setScalar(Math.max(0.22, 1 - p.age / p.life));
      this.tmpObj.rotation.set(p.age * 7, p.age * 9, p.age * 5);
      this.tmpObj.updateMatrix();
      mesh.setMatrixAt(n, this.tmpObj.matrix);
      mesh.setColorAt(n, p.color);
      n += 1;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  // ---------------------------------------------------------------- frame

  setSky(mode) {
    const sky = SKIES[mode] ?? SKIES.dusk;
    this.skyUniforms.uTop.value.set(sky.top);
    this.skyUniforms.uMid.value.set(sky.mid);
    this.skyUniforms.uHorizon.value.set(sky.horizon);
    this.skyUniforms.uDeep.value.set(sky.deep);
    this.skyUniforms.uGlow.value.set(sky.glow);
    this.skyUniforms.uHaze.value = sky.haze;
    this.scene.fog.color.set(sky.fog);
    this.scene.fog.near = sky.fogNear;
    this.scene.fog.far = sky.fogFar;
    this.hemi.color.set(sky.hemiSky);
    this.hemi.groundColor.set(sky.hemiGround);
    this.hemi.intensity = sky.hemi;
    this.sun.color.set(sky.sun);
    this.sun.intensity = sky.sunI;
    this.fill.color.set(sky.fill);
    this.fill.intensity = sky.fillI;
    this.bounce.color.set(sky.bounce);
    this.bounce.intensity = sky.bounceI;
    for (const star of this.starLayers) star.mat.opacity = star.base * sky.stars;
    this.skyMode = mode;
  }

  resize() {
    const w = window.innerWidth || VIEW.width;
    const h = window.innerHeight || VIEW.height;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  frameCamera(cam) {
    this.camera.up.set(0, 1, 0);
    this.camera.position.set(cam.pos.x, cam.pos.y, cam.pos.z);
    this.camera.lookAt(cam.look.x, cam.look.y, cam.look.z);
    const fov = cam.fov ?? 70;
    if (this.camera.fov !== fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  followPlayer(player) {
    this.camera.up.set(0, 1, 0);
    this.camera.position.set(
      player.pos.x,
      player.pos.y + PLAYER.eye + Math.sin(player.bob) * 0.03,
      player.pos.z,
    );
    this.camera.rotation.set(player.pitch, player.yaw, 0);
    if (this.camera.fov !== 74) {
      this.camera.fov = 74;
      this.camera.updateProjectionMatrix();
    }
  }

  showHeld(game) {
    const show = !game.stageCam && game.mode !== 'title';
    this.held.visible = show;
    if (!show) return;
    const block = BLOCKS[HOTBAR[game.selected] ?? 0];
    this.heldBox.material.color.set(block.color);
    this.heldBox.material.emissive.set(block.glow ? block.color : '#000000');
    this.heldGlow.visible = Boolean(block.glow);
  }

  render(game) {
    if (game.stageCam) this.frameCamera(game.stageCam);
    else this.followPlayer(game.player);
    if (this.world !== game.world) this.bindWorld(game.world);
    else if (this.world.revision !== this.rev) this.sync();

    const set = this.world.coresSet();
    const win = set >= 8;
    // The beam is the win's payoff and nothing else: before 8/8 the sockets are the only progress light.
    const power = win ? 0.95 : 0;
    const pulse = win ? 1 + Math.sin(game.anim * 2.8) * 0.14 : 1;
    for (const beam of this.beams) {
      beam.uniforms.uPower.value = (beam.inner ? 0.6 : 0.34) * power * pulse;
      beam.uniforms.uTime.value = game.anim;
    }
    this.beaconGlow.material.opacity = set === 0 ? 0.09 : win ? 0.9 : 0.12 + set * 0.05;
    this.beaconGlow.scale.setScalar(set === 0 ? 1.6 : win ? 5.2 : 2.1);
    this.showHeld(game);
    this.renderer.render(this.scene, this.camera);
  }
}
