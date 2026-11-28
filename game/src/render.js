// render.js — the three.js view: instanced blocks, a gradient sky, fog, core glows and the beacon beam.
// CORELIGHT is a first-person voxel sandbox on floating sky islands.
// The twist: F flips gravity, and every flip drops each block that nothing braces, so the islands rearrange under you.
// The goal: mine the eight sky-cores and set them in the beacon's eight sockets to light it.
// One InstancedMesh per block type and a shader sky keep the frame cheap enough for software WebGL.
// The beacon's beam brightens as sockets fill, so progress is visible from anywhere on the islands.

import * as THREE from 'three';
import { AIR, BLOCKS, CRYSTAL, HOTBAR, STONE } from './blocks.js';
import { PLAYER, CORES_TO_LIGHT, VIEW } from './config.js';
import { parseKey } from './math.js';

const SKIES = {
  day: {
    top: [0.12, 0.4, 0.8],
    mid: [0.4, 0.7, 0.94],
    bottom: [0.66, 0.82, 0.93],
    sun: [1, 0.94, 0.78],
    fog: '#b3d5ef',
    fogNear: 85,
    fogFar: 340,
    hemiSky: '#d8efff',
    hemiGround: '#7d8a99',
    hemi: 1.2,
    dir: 2.2,
    dirColor: '#fff2cf',
    bounce: 0.65,
    fill: 0.6,
  },
  void: {
    top: [0.06, 0.1, 0.17],
    mid: [0.12, 0.2, 0.32],
    bottom: [0.2, 0.3, 0.44],
    sun: [0.18, 0.22, 0.3],
    fog: '#122238',
    fogNear: 90,
    fogFar: 420,
    hemiSky: '#8fb0dd',
    hemiGround: '#22303f',
    hemi: 2.2,
    dir: 2.2,
    dirColor: '#c8dcf8',
    bounce: 2.2,
    fill: 1.2,
  },
};

const CAPS = { 1: 1600, 2: 1000, 3: 2400, 4: 800, 5: 64, 6: 32, 7: 32, 8: 256 };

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
  uniform vec3 uBottom;
  uniform vec3 uSun;
  void main() {
    vec3 d = normalize(vDir);
    float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 c = mix(uBottom, uMid, smoothstep(0.34, 0.56, h));
    c = mix(c, uTop, smoothstep(0.56, 0.94, h));
    float sun = pow(max(dot(d, normalize(vec3(0.52, 0.42, -0.74))), 0.0), 40.0);
    c += uSun * sun * 0.32;
    gl_FragColor = vec4(c, 1.0);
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
  uniform float uIntensity;
  uniform float uTime;
  void main() {
    float fade = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.35);
    float bands = 0.74 + 0.26 * sin(vUv.y * 34.0 - uTime * 2.2);
    float a = fade * bands * uIntensity;
    gl_FragColor = vec4(uColor, a);
  }
`;

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(200,255,255,0.92)');
  g.addColorStop(0.48, 'rgba(90,235,255,0.34)');
  g.addColorStop(0.78, 'rgba(40,150,255,0.09)');
  g.addColorStop(1, 'rgba(0,60,180,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class View {
  constructor(canvas, world) {
    this.world = world;
    this.lastRevision = -1;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xc9e6fb, 60, 290);
    this.camera = new THREE.PerspectiveCamera(72, VIEW.width / VIEW.height, 0.06, 900);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    this.texture = glowTexture();
    this.buildSky();
    this.buildLights();
    this.buildBlocks();
    this.buildGlow();
    this.buildBeam();
    this.buildHeld();
    this.setSky('day');
    this.resize();
    this.syncBlocks();
  }

  // ---- construction -------------------------------------------------------------------------

  buildSky() {
    this.skyUniforms = {
      uTop: { value: new THREE.Vector3(0.16, 0.46, 0.84) },
      uMid: { value: new THREE.Vector3(0.55, 0.8, 0.96) },
      uBottom: { value: new THREE.Vector3(0.9, 0.97, 1) },
      uSun: { value: new THREE.Vector3(1, 0.94, 0.78) },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(340, 24, 16), mat);
    dome.renderOrder = -10;
    this.scene.add(dome);

    const sunMat = new THREE.SpriteMaterial({
      map: this.texture,
      color: '#fff6d8',
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.4,
    });
    this.sun = new THREE.Sprite(sunMat);
    this.sun.position.set(250, 200, -355);
    this.sun.scale.setScalar(100);
    this.scene.add(this.sun);
  }

  buildLights() {
    this.hemi = new THREE.HemisphereLight(0xd8efff, 0x7d8a99, 1.5);
    this.scene.add(this.hemi);
    this.dir = new THREE.DirectionalLight(0xfff2cf, 2.5);
    this.dir.position.set(60, 90, -50);
    this.scene.add(this.dir);
    // A cool bounce from below keeps the islands' undersides readable when the camera looks up.
    this.bounce = new THREE.DirectionalLight(0x9fc4e8, 0.85);
    this.bounce.position.set(-40, -70, 30);
    this.scene.add(this.bounce);
    // A soft fill from the viewer's side lifts the faces the sun leaves in shadow.
    this.fill = new THREE.DirectionalLight(0xcfe6ff, 0.9);
    this.fill.position.set(-40, 45, 90);
    this.scene.add(this.fill);
  }

  buildBlocks() {
    this.boxGeometry = new THREE.BoxGeometry(1, 1, 1);
    this.meshes = new Map();
    for (const b of BLOCKS) {
      if (b.id === AIR) continue;
      const material = b.glow
        ? new THREE.MeshBasicMaterial({ color: b.id === CRYSTAL ? '#4feaff' : b.color })
        : new THREE.MeshLambertMaterial({ color: b.color });
      const mesh = new THREE.InstancedMesh(this.boxGeometry, material, CAPS[b.id] ?? 64);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.scene.add(mesh);
      this.meshes.set(b.id, mesh);
    }
    this.tmp = new THREE.Object3D();
  }

  buildGlow() {
    const coreMat = new THREE.SpriteMaterial({
      map: this.texture,
      color: '#8df7ff',
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.95,
    });
    this.coreSprites = [];
    for (let i = 0; i < 8; i += 1) {
      const s = new THREE.Sprite(coreMat);
      s.scale.setScalar(3.8);
      s.visible = false;
      this.scene.add(s);
      this.coreSprites.push(s);
    }
    const socketMat = new THREE.SpriteMaterial({
      map: this.texture,
      color: '#5fd6ff',
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.42,
    });
    this.socketSprites = [];
    for (let i = 0; i < 8; i += 1) {
      const s = new THREE.Sprite(socketMat);
      s.scale.setScalar(1.1);
      s.visible = false;
      this.scene.add(s);
      this.socketSprites.push(s);
    }
    const beaconMat = new THREE.SpriteMaterial({
      map: this.texture,
      color: '#c6fbff',
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.9,
    });
    this.beaconGlow = new THREE.Sprite(beaconMat);
    this.beaconGlow.position.set(0, 4.4, 0);
    this.beaconGlow.scale.setScalar(2.4);
    this.scene.add(this.beaconGlow);
  }

  buildBeam() {
    const make = (inner) => {
      const geo = new THREE.CylinderGeometry(inner ? 0.12 : 0.4, inner ? 0.18 : 0.8, 46, 16, 1, true);
      geo.translate(0, 23, 0);
      const uniforms = {
        uColor: { value: new THREE.Vector3(inner ? 0.85 : 0.25, 1, 1) },
        uIntensity: { value: inner ? 0.6 : 0.3 },
        uTime: { value: 0 },
      };
      const mat = new THREE.ShaderMaterial({
        uniforms,
        vertexShader: BEAM_VERT,
        fragmentShader: BEAM_FRAG,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, 4.5, 0);
      mesh.renderOrder = 4;
      this.scene.add(mesh);
      return { mesh, uniforms, inner };
    };
    this.beams = [make(1, false), make(1, true)];
  }

  buildHeld() {
    this.held = new THREE.Group();
    const material = new THREE.MeshLambertMaterial({ color: '#8d99a6' });
    this.heldBox = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.17), material);
    this.heldBox.position.set(0.38, -0.28, -1.05);
    this.heldBox.rotation.set(0.32, 0.72, 0.18);
    this.held.add(this.heldBox);
    this.heldGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.texture,
        color: '#8df7ff',
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.9,
      }),
    );
    this.heldGlow.position.copy(this.heldBox.position);
    this.heldGlow.scale.setScalar(0.44);
    this.held.add(this.heldGlow);
    this.held.visible = false;
    this.camera.add(this.held);
  }

  // ---- world sync ---------------------------------------------------------------------------

  bindWorld(world) {
    this.world = world;
    this.lastRevision = -1;
    this.syncBlocks();
  }

  syncBlocks() {
    if (!this.world) return;
    const counts = new Map();
    for (const id of this.meshes.keys()) counts.set(id, 0);
    const add = (x, y, z, type) => {
      const mesh = this.meshes.get(type);
      if (!mesh) return;
      const i = counts.get(type);
      if (i >= mesh.instanceMatrix.count) return;
      this.tmp.position.set(x, y, z);
      this.tmp.scale.setScalar(type === CRYSTAL ? 1.08 : 1);
      this.tmp.updateMatrix();
      mesh.setMatrixAt(i, this.tmp.matrix);
      counts.set(type, i + 1);
    };
    for (const [key, type] of this.world.cells) {
      const [x, y, z] = parseKey(key);
      add(x, y, z, type);
    }
    for (const f of this.world.falling) add(f.x, f.y + f.off, f.z, f.type);
    for (const [type, mesh] of this.meshes) {
      mesh.count = counts.get(type);
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.syncGlows();
    this.lastRevision = this.world.revision;
  }

  syncGlows() {
    const cores = this.world.beacon.cores;
    for (let i = 0; i < this.coreSprites.length; i += 1) {
      const sprite = this.coreSprites[i];
      const core = cores[i];
      sprite.visible = Boolean(core);
      if (core) sprite.position.set(core.x, core.y, core.z);
    }
    for (let i = 0; i < this.socketSprites.length; i += 1) {
      const sprite = this.socketSprites[i];
      const socket = this.world.beacon.sockets[i];
      sprite.visible = Boolean(socket) && !socket.filled;
      if (socket) sprite.position.set(socket.x, socket.y + 0.55, socket.z);
    }
  }

  // ---- frame --------------------------------------------------------------------------------

  setSky(mode) {
    const sky = SKIES[mode] ?? SKIES.day;
    this.skyUniforms.uTop.value.set(...sky.top);
    this.skyUniforms.uMid.value.set(...sky.mid);
    this.skyUniforms.uBottom.value.set(...sky.bottom);
    this.skyUniforms.uSun.value.set(...sky.sun);
    this.scene.fog.color.set(sky.fog);
    this.scene.fog.near = sky.fogNear;
    this.scene.fog.far = sky.fogFar;
    this.hemi.color.set(sky.hemiSky);
    this.hemi.groundColor.set(sky.hemiGround);
    this.hemi.intensity = sky.hemi;
    this.dir.color.set(sky.dirColor);
    this.dir.intensity = sky.dir;
    this.bounce.intensity = sky.bounce ?? 0.4;
    this.fill.intensity = sky.fill ?? 0;
    this.sun.visible = mode === 'day';
  }

  resize() {
    const w = window.innerWidth || VIEW.width;
    const h = window.innerHeight || VIEW.height;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  frameCamera(c) {
    this.camera.up.set(0, 1, 0);
    this.camera.position.set(c.pos.x, c.pos.y, c.pos.z);
    this.camera.lookAt(c.look.x, c.look.y, c.look.z);
    const fov = c.fov ?? 72;
    if (this.camera.fov !== fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  followPlayer(player) {
    this.camera.up.set(0, 1, 0);
    this.camera.position.set(
      player.pos.x,
      player.pos.y + PLAYER.eye + Math.sin(player.bob) * 0.035,
      player.pos.z,
    );
    this.camera.rotation.set(player.pitch, player.yaw, 0);
  }

  showHeldBlock(game) {
    const showing = !game.camera && (game.mode === 'play' || game.mode === 'won');
    this.held.visible = showing;
    if (!showing) return;
    const type = HOTBAR[game.selected] ?? STONE;
    const block = BLOCKS[type];
    this.heldBox.material.color.set(block.color);
    this.heldBox.material.emissive.set(block.glow ? block.color : '#000000');
    this.heldGlow.visible = Boolean(block.glow);
  }

  render(game) {
    if (game.camera) this.frameCamera(game.camera);
    else this.followPlayer(game.player);
    if (this.world.revision !== this.lastRevision) this.syncBlocks();
    const filled = this.world.beacon.coresSet();
    const win = filled >= CORES_TO_LIGHT;
    const pulse = win ? 1 + Math.sin(game.animTime * 3) * 0.12 : 1;
    const level = (win ? 1.6 : 0.3 + filled * 0.09) * pulse;
    for (const beam of this.beams) {
      beam.uniforms.uIntensity.value = level * (beam.inner ? 0.55 : 0.3);
      beam.uniforms.uTime.value = game.animTime;
    }
    // A lit beacon throws a wider halo than a half-filled one.
    const halo = win ? 2.3 : 1;
    this.beams[0].mesh.scale.set(halo, 1, halo);
    this.beaconGlow.material.opacity = win ? 0.6 : 0.22;
    this.beaconGlow.scale.setScalar(win ? 4.2 : 2.2);
    this.showHeldBlock(game);
    this.renderer.render(this.scene, this.camera);
  }
}
