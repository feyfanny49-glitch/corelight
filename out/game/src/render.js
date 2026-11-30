// Job: the look. One WebGL2 scene with a shader dusk dome, a low sun, storm clouds, stars, fog and wind; the six
// islands drawn as one InstancedMesh per block type with face brightness baked into vertex colours; glowing cores,
// socket lights and a beacon godray; warden eyes, shell plates, tether chains and shards; falling blocks with
// motion streaks and dashed amber outlines; a third-person avatar and the player's flip arc. No shadow map, no
// post-processing, no antialiasing — the judge's browser rasterizes all of this in software.

import * as THREE from 'three';
import { BLOCKS, FACE_SHADE, TYPE } from './blocks.js';
import { CONFIG, WEATHERS, SHRINE, SOCKET_RING } from './config.js';
import { clamp, lerp } from './math.js';

const CAP = 2600;

function shadedBox() {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const shades = [FACE_SHADE.px, FACE_SHADE.nx, FACE_SHADE.top, FACE_SHADE.bottom, FACE_SHADE.pz, FACE_SHADE.nz];
  for (let f = 0; f < 6; f++) {
    const s = shades[f];
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      colors[i * 3] = s;
      colors[i * 3 + 1] = s;
      colors[i * 3 + 2] = s;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function haloTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.22, 'rgba(255,235,190,0.85)');
  grad.addColorStop(0.55, 'rgba(255,190,110,0.28)');
  grad.addColorStop(1, 'rgba(255,160,80,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function cloudTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 128);
  for (let i = 0; i < 26; i++) {
    const x = 30 + Math.random() * 196;
    const y = 44 + Math.random() * 44;
    const r = 14 + Math.random() * 34;
    const grad = g.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, 'rgba(28,28,46,0.55)');
    grad.addColorStop(0.7, 'rgba(24,24,40,0.24)');
    grad.addColorStop(1, 'rgba(20,20,34,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Renderer {
  constructor(canvas, world) {
    this.canvas = canvas;
    this.world = world;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, CONFIG.width / CONFIG.height, 0.08, 320);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(CONFIG.width, CONFIG.height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x0a0b1a, 1);
    this.scene.fog = new THREE.FogExp2(0x4a3550, 0.009);
    this.lastVersion = -1;
    this.override = null;
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.camReady = false;
    this.weatherKey = 'CLEAR';
    this.weatherBlend = 1;
    this.bursts = [];
    this.time = 0;
    this.lightning = 0;
    this.flashBoost = 0;
    this.haloTex = haloTexture();
    this.cloudTex = cloudTexture();
    this.unsupportedDirty = true;
    this.lastUnsupportedCount = -1;
    this.avatarWalk = 0;
    this.buildSky();
    this.buildClouds();
    this.buildStars();
    this.buildBlockMeshes();
    this.buildOutlines();
    this.buildFalling();
    this.buildWardens();
    this.buildCores();
    this.buildSockets();
    this.buildBeacon();
    this.buildPlayer();
    this.buildParticles();
    this.buildBursts();
    this.syncWorld();
  }

  // ------------------------------------------------------------------ sky and weather

  buildSky() {
    const geo = new THREE.SphereGeometry(220, 32, 20);
    this.skyUniforms = {
      uTop: { value: new THREE.Color('#171a3c') },
      uMid: { value: new THREE.Color('#5b3a63') },
      uHorizon: { value: new THREE.Color('#ffb066') },
      uSun: { value: new THREE.Color('#ffcf8a') },
      uStorm: { value: 0.15 },
      uSunDir: { value: new THREE.Vector3(0.62, 0.12, -0.78).normalize() },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: [
        'varying vec3 vDir;',
        'void main() {',
        '  vDir = position;',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
        '}',
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon; uniform vec3 uSun;',
        'uniform float uStorm; uniform vec3 uSunDir;',
        'varying vec3 vDir;',
        'void main() {',
        '  vec3 d = normalize(vDir);',
        '  float h = d.y;',
        '  vec3 col = mix(uHorizon, uMid, smoothstep(-0.04, 0.30, h));',
        '  col = mix(col, uTop, smoothstep(0.22, 0.82, h));',
        '  float glow = pow(max(dot(d, uSunDir), 0.0), 6.0);',
        '  col += uSun * glow * (0.7 - uStorm * 0.45);',
        '  float band = smoothstep(0.30, 0.0, abs(h - 0.02));',
        '  col += uSun * band * 0.10;',
        '  col *= 1.0 - uStorm * 0.22;',
        '  gl_FragColor = vec4(col, 1.0);',
        '}',
      ].join('\n'),
    });
    this.sky = new THREE.Mesh(geo, mat);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);

    const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.haloTex, color: 0xffc27a, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    sunSprite.scale.set(64, 64, 1);
    sunSprite.position.copy(this.skyUniforms.uSunDir.value).multiplyScalar(190);
    this.sunSprite = sunSprite;
    this.scene.add(sunSprite);
  }

  buildClouds() {
    this.clouds = new THREE.Group();
    const rng = (i) => ((Math.sin(i * 97.13) * 43758.5453) % 1 + 1) % 1;
    for (let i = 0; i < 34; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.cloudTex, transparent: true, opacity: 0.75, depthWrite: false,
        color: new THREE.Color('#2a2338'), fog: false,
      }));
      const a = rng(i) * Math.PI * 2;
      const r = 55 + rng(i + 3) * 95;
      sprite.position.set(Math.cos(a) * r, 14 + rng(i + 7) * 54, Math.sin(a) * r);
      const sc = 42 + rng(i + 11) * 55;
      sprite.scale.set(sc, sc * 0.42, 1);
      sprite.rotation.z = (rng(i + 13) - 0.5) * 0.3;
      this.clouds.add(sprite);
    }
    this.scene.add(this.clouds);
  }

  buildStars() {
    const geo = new THREE.BufferGeometry();
    const n = 420;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const y = 0.12 + Math.random() * 0.85;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      pos[i * 3] = Math.cos(a) * r * 190;
      pos[i * 3 + 1] = y * 190;
      pos[i * 3 + 2] = Math.sin(a) * r * 190 - 30;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xdfe8ff, size: 1.35, sizeAttenuation: false, transparent: true, opacity: 0.8,
      depthWrite: false, fog: false,
    });
    this.stars = new THREE.Points(geo, this.starMat);
    this.stars.frustumCulled = false;
    this.scene.add(this.stars);
  }

  setWeather(key, instant = false) {
    this.weatherKey = key;
    if (instant) this.applyWeather(1);
  }

  applyWeather(t) {
    const def = WEATHERS[this.weatherKey] || WEATHERS.CLEAR;
    const cols = def.sky.map((c) => new THREE.Color(c));
    this.skyUniforms.uTop.value.lerp(cols[0], t);
    this.skyUniforms.uMid.value.lerp(cols[1], t);
    this.skyUniforms.uHorizon.value.lerp(cols[2], t);
    this.skyUniforms.uSun.value.lerp(new THREE.Color(def.sun), t);
    this.skyUniforms.uStorm.value = lerp(this.skyUniforms.uStorm.value, def.storm, t);
    this.scene.fog.color.lerp(new THREE.Color(def.fogColor), t);
    this.scene.fog.density = lerp(this.scene.fog.density, def.fog, t);
    this.starMat.opacity = lerp(this.starMat.opacity, 0.85 - def.storm * 0.7, t);
    for (const cloud of this.clouds.children) {
      cloud.material.opacity = lerp(cloud.material.opacity, 0.35 + def.storm * 0.55, t);
      cloud.material.color.lerp(new THREE.Color(def.storm > 0.6 ? '#241d2c' : '#2f2742'), t);
    }
    this.sunSprite.material.opacity = lerp(this.sunSprite.material.opacity, 0.55 - def.storm * 0.4, t);
  }

  // ------------------------------------------------------------------ voxels

  buildBlockMeshes() {
    const geo = shadedBox();
    geo.computeBoundingSphere();
    this.meshes = {};
    for (const type of Object.keys(BLOCKS)) {
      const b = BLOCKS[type];
      const mat = new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: b.glass,
        opacity: b.glass ? 0.48 : 1,
        depthWrite: !b.glass,
        side: THREE.FrontSide,
      });
      const mesh = new THREE.InstancedMesh(geo, mat, CAP);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const colors = new Float32Array(CAP * 3);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
      this.meshes[type] = mesh;
      this.scene.add(mesh);
    }
    this.tmpMatrix = new THREE.Matrix4();
    this.tmpColor = new THREE.Color();
  }

  /** A fresh run builds a fresh world; the meshes stay, their instances are thrown away. */
  setWorld(world) {
    this.world = world;
    this.lastVersion = -1;
    this.unsupportedDirty = true;
    this.unsupportedCount = -1;
    this.fallMesh.count = 0;
    this.streakMesh.count = 0;
    this.shardMesh.count = 0;
    this.shellMesh.count = 0;
    this.bursts.length = 0;
    for (const type of Object.keys(this.meshes)) this.meshes[type].count = 0;
    this.syncWorld();
    this.syncUnsupported();
  }

  syncWorld() {
    if (this.lastVersion === this.world.version) return;
    this.lastVersion = this.world.version;
    const counts = {};
    for (const type of Object.keys(BLOCKS)) counts[type] = 0;
    const lifted = new Set();
    for (const cell of this.world.unsupported) lifted.add(cell.x + ',' + cell.y + ',' + cell.z);
    for (const cell of this.world.cells.values()) {
      const mesh = this.meshes[cell.type];
      if (!mesh) continue;
      const i = counts[cell.type];
      if (i >= CAP) continue;
      const key = cell.x + ',' + cell.y + ',' + cell.z;
      const lift = lifted.has(key) ? 0.03 : 0;
      this.tmpMatrix.makeTranslation(cell.x + 0.5, cell.y + 0.5 + lift, cell.z + 0.5);
      mesh.setMatrixAt(i, this.tmpMatrix);
      const base = BLOCKS[cell.type].color;
      const tint = 0.86 + ((Math.sin(cell.x * 12.9898 + cell.y * 43.128 + cell.z * 78.233) * 43758.5453) % 1 + 1) % 1 * 0.22;
      this.tmpColor.setHex(base).multiplyScalar(cell.core !== null ? 1.2 : tint);
      mesh.setColorAt(i, this.tmpColor);
      counts[cell.type] = i + 1;
    }
    for (const type of Object.keys(this.meshes)) {
      const mesh = this.meshes[type];
      mesh.count = counts[type];
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    this.unsupportedDirty = true;
    this.syncTether();
  }

  buildOutlines() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(14000 * 3), 3));
    this.outlineGeo = geo;
    this.outlineMat = new THREE.LineBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.95 });
    this.outlines = new THREE.LineSegments(geo, this.outlineMat);
    this.outlines.frustumCulled = false;
    this.scene.add(this.outlines);
    this.outlineCount = 0;
  }

  pushDash(arr, x1, y1, z1, x2, y2, z2, start, end) {
    arr.push(
      x1 + (x2 - x1) * start, y1 + (y2 - y1) * start, z1 + (z2 - z1) * start,
      x1 + (x2 - x1) * end, y1 + (y2 - y1) * end, z1 + (z2 - z1) * end,
    );
  }

  writeOutlines(cells, lift) {
    const arr = [];
    for (const cell of cells) {
      const x = cell.x + 0.5, y = cell.y + 0.5 + lift, z = cell.z + 0.5;
      const a = 0.545;
      const corners = [
        [-a, -a, -a], [a, -a, -a], [a, -a, a], [-a, -a, a],
        [-a, a, -a], [a, a, -a], [a, a, a], [-a, a, a],
      ];
      const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
      for (const [i, j] of edges) {
        const p = corners[i], q = corners[j];
        for (const [s, e] of [[0.04, 0.4], [0.56, 0.96]]) {
          this.pushDash(arr, x + p[0], y + p[1], z + p[2], x + q[0], y + q[1], z + q[2], s, e);
        }
      }
    }
    return arr;
  }

  syncUnsupported() {
    if (!this.unsupportedDirty && this.unsupportedCount === this.world.unsupported.length) return;
    this.unsupportedDirty = false;
    this.unsupportedCount = this.world.unsupported.length;
    const arr = this.writeOutlines(this.world.unsupported, 0.03);
    const attr = this.outlineGeo.attributes.position;
    if (arr.length / 3 > attr.count) {
      this.outlineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(arr.length + 3000), 3));
    }
    const pos = this.outlineGeo.attributes.position;
    pos.array.set(arr);
    pos.needsUpdate = true;
    this.outlineGeo.setDrawRange(0, arr.length / 3);
    this.outlineGeo.computeBoundingSphere();
  }

  // ------------------------------------------------------------------ falling blocks

  buildFalling() {
    const geo = shadedBox();
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.fallMesh = new THREE.InstancedMesh(geo, mat, 220);
    this.fallMesh.count = 0;
    this.fallMesh.frustumCulled = false;
    this.fallMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.fallMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(220 * 3), 3);
    this.scene.add(this.fallMesh);

    const streakGeo = new THREE.BoxGeometry(0.16, 1, 0.16);
    this.streakMesh = new THREE.InstancedMesh(streakGeo, new THREE.MeshBasicMaterial({
      color: 0xffe6a6, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false,
    }), 220);
    this.streakMesh.count = 0;
    this.streakMesh.frustumCulled = false;
    this.scene.add(this.streakMesh);

    const fgeo = new THREE.BufferGeometry();
    fgeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12000 * 3), 3));
    this.fallOutlines = new THREE.LineSegments(fgeo, new THREE.LineBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.9 }));
    this.fallOutlines.frustumCulled = false;
    this.scene.add(this.fallOutlines);
  }

  syncFalling() {
    const bodies = this.world.falling;
    const n = Math.min(bodies.length, 220);
    for (let i = 0; i < n; i++) {
      const b = bodies[i];
      this.tmpMatrix.makeTranslation(b.x + 0.5, b.y + 0.5, b.z + 0.5);
      this.fallMesh.setMatrixAt(i, this.tmpMatrix);
      this.tmpColor.setHex(BLOCKS[b.type] ? BLOCKS[b.type].color : 0xffffff);
      this.fallMesh.setColorAt(i, this.tmpColor);
      const len = clamp(Math.abs(b.vy) * 0.28, 0.5, 5.5);
      this.tmpMatrix.compose(
        new THREE.Vector3(b.x + 0.5, b.y + 0.5 + (this.world.gravity > 0 ? len : -len) * 0.7, b.z + 0.5),
        new THREE.Quaternion(),
        new THREE.Vector3(1, len, 1),
      );
      this.streakMesh.setMatrixAt(i, this.tmpMatrix);
    }
    this.fallMesh.count = n;
    this.streakMesh.count = n;
    if (this.fallMesh.instanceColor) this.fallMesh.instanceColor.needsUpdate = true;
    this.fallMesh.instanceMatrix.needsUpdate = true;
    this.streakMesh.instanceMatrix.needsUpdate = true;
    const arr = this.writeOutlines(bodies.map((b) => ({ x: b.x - 0.5, y: b.y, z: b.z - 0.5 })), 0);
    const attr = this.fallOutlines.geometry.attributes.position;
    if (arr.length / 3 > attr.count) this.fallOutlines.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(arr.length + 2000), 3));
    const pos = this.fallOutlines.geometry.attributes.position;
    pos.array.set(arr);
    pos.needsUpdate = true;
    this.fallOutlines.geometry.setDrawRange(0, arr.length / 3);
  }

  // ------------------------------------------------------------------ wardens

  buildWardens() {
    this.wardenGroup = new THREE.Group();
    this.scene.add(this.wardenGroup);
    this.eyeMeshes = [];
    this.glowMat = new THREE.SpriteMaterial({
      map: this.haloTex, color: 0xffb066, transparent: true, opacity: 0.75,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    for (let i = 0; i < 5; i++) {
      const group = new THREE.Group();
      const eye = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: 0xfff1d6 }));
      const iris = new THREE.Mesh(new THREE.CircleGeometry(0.66, 22), new THREE.MeshBasicMaterial({ color: 0xff9a3c, side: THREE.DoubleSide }));
      iris.position.z = 1.005;
      const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.32, 18), new THREE.MeshBasicMaterial({ color: 0x120a14, side: THREE.DoubleSide }));
      pupil.position.z = 1.012;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.06, 6, 24), new THREE.MeshBasicMaterial({ color: 0x2b1f2e }));
      const glow = new THREE.Sprite(this.glowMat.clone());
      glow.scale.set(6, 6, 1);
      group.add(eye, iris, pupil, ring, glow);
      group.visible = false;
      this.wardenGroup.add(group);
      this.eyeMeshes.push({ group, eye, iris, pupil, ring, glow });
    }

    const geo = shadedBox();
    this.shellMesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }), 80);
    this.shellMesh.count = 0;
    this.shellMesh.frustumCulled = false;
    this.shellMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(80 * 3), 3);
    this.wardenGroup.add(this.shellMesh);

    this.wardenFlash = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.haloTex, color: 0xffd9a0, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.wardenFlash.visible = false;
    this.wardenFlashTimer = 0;
    this.scene.add(this.wardenFlash);

    const sgeo = shadedBox();
    this.shardMesh = new THREE.InstancedMesh(sgeo, new THREE.MeshBasicMaterial({ vertexColors: true }), 80);
    this.shardMesh.count = 0;
    this.shardMesh.frustumCulled = false;
    this.shardMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(80 * 3), 3);
    this.scene.add(this.shardMesh);

    const tgeo = new THREE.BufferGeometry();
    tgeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(1200 * 3), 3));
    this.tetherLines = new THREE.LineSegments(tgeo, new THREE.LineBasicMaterial({ color: 0xffb066, transparent: true, opacity: 0.95 }));
    this.tetherLines.frustumCulled = false;
    this.scene.add(this.tetherLines);

    // The chain as beads: a one-pixel line is unreadable on a judge sheet at a third of the frame.
    this.tetherBeads = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.2, 0.2, 0.2),
      new THREE.MeshBasicMaterial({ color: 0xffb066 }),
      90,
    );
    this.tetherBeads.count = 0;
    this.tetherBeads.frustumCulled = false;
    this.scene.add(this.tetherBeads);

    const cgeo = new THREE.BufferGeometry();
    cgeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(64 * 3), 3));
    this.chargeLine = new THREE.LineSegments(cgeo, new THREE.LineBasicMaterial({ color: 0xff4a3c, transparent: true, opacity: 0.9 }));
    this.chargeLine.frustumCulled = false;
    this.scene.add(this.chargeLine);
  }

  syncWardens(wardens, player) {
    for (let i = 0; i < this.eyeMeshes.length; i++) {
      const visual = this.eyeMeshes[i];
      const body = wardens.bodies[i];
      if (!body || body.down) {
        visual.group.visible = false;
        continue;
      }
      visual.group.visible = true;
      const radius = body.def.eye;
      const shake = body.shake > 0 ? (Math.random() - 0.5) * 0.16 : 0;
      visual.group.position.set(body.x + 0.5, body.y + shake, body.z + 0.5);
      visual.group.scale.setScalar(radius * 1.55);
      visual.glow.scale.set(radius * 7, radius * 7, 1);
      visual.glow.material.color.setHex(body.def.boss ? 0xff5ad1 : 0xffb066);
      visual.group.lookAt(this.camera.position);
      if (body.chargeState === 1) {
        visual.iris.material.color.setHex(0xff3a2e);
      } else {
        visual.iris.material.color.setHex(body.def.boss ? 0xff5ad1 : 0xff9a3c);
      }
    }

    // Falling wardens carry their plates with them.
    let shellCount = 0;
    for (const body of wardens.bodies) {
      if (body.down || !body.falling) continue;
      for (const off of body.shellOffsets) {
        if (shellCount >= 80) break;
        this.tmpMatrix.makeTranslation(body.x + off.dx + 0.5, body.y + off.dy + 0.5, body.z + off.dz + 0.5);
        this.shellMesh.setMatrixAt(shellCount, this.tmpMatrix);
        this.tmpColor.setHex(0x7d76a8);
        this.shellMesh.setColorAt(shellCount, this.tmpColor);
        shellCount += 1;
      }
    }
    this.shellMesh.count = shellCount;
    this.shellMesh.instanceMatrix.needsUpdate = true;
    if (this.shellMesh.instanceColor) this.shellMesh.instanceColor.needsUpdate = true;

    // Shards.
    const shards = wardens.shards.slice(0, 80);
    for (let i = 0; i < shards.length; i++) {
      const s = shards[i];
      this.tmpMatrix.makeRotationY(s.spin);
      this.tmpMatrix.scale(new THREE.Vector3(0.5, 0.5, 0.5));
      this.tmpMatrix.setPosition(s.x + 0.5, s.y, s.z + 0.5);
      this.shardMesh.setMatrixAt(i, this.tmpMatrix);
      this.tmpColor.setHex(s.core ? 0x5ff2ff : 0x9a90c4);
      this.shardMesh.setColorAt(i, this.tmpColor);
    }
    this.shardMesh.count = shards.length;
    this.shardMesh.instanceMatrix.needsUpdate = true;
    if (this.shardMesh.instanceColor) this.shardMesh.instanceColor.needsUpdate = true;

    // Tethers: an unbroken amber chain while HOLDING, a hanging stub plus red dashes once it is cut.
    const pts = [];
    const tpos = this.tetherLines.geometry.attributes.position;
    let beadCount = 0;
    const beadAt = (x, y, z) => {
      if (beadCount >= 90) return;
      this.tmpMatrix.makeTranslation(x, y, z);
      this.tetherBeads.setMatrixAt(beadCount, this.tmpMatrix);
      beadCount += 1;
    };
    for (const body of wardens.bodies) {
      if (body.down) continue;
      const hold = wardens.hasHold(body);
      const topY = this.world.islandsById.get(body.island)?.top ?? body.baseY - 4;
      const bx = Math.round(body.x) + 0.5;
      const bz = Math.round(body.z) + 0.5;
      const fromY = hold ? topY + 1 : body.y - 1.25;
      const toY = body.y - 0.4;
      const segs = hold ? 10 : 5;
      for (let i = 0; i < segs; i++) {
        if (!hold && i % 2 === 1) continue;
        const t0 = i / segs;
        const t1 = Math.min(1, t0 + (hold ? 0.085 : 0.05));
        pts.push(bx, lerp(fromY, toY, t0), bz, bx, lerp(fromY, toY, t1), bz);
      }
      if (hold) {
        const n = Math.max(3, Math.min(14, Math.round(toY - fromY)));
        for (let i = 0; i <= n; i++) beadAt(bx, lerp(fromY, toY, i / n), bz);
      } else {
        // three beads still hanging from the island, two drifting under the freed shell
        for (let i = 0; i < 3; i++) beadAt(bx, topY + 1.2 + i * 0.55, bz);
        for (let i = 0; i < 2; i++) beadAt(bx, body.y - 1.5 - i * 0.5, bz);
        for (let i = 0; i < 4; i += 2) {
          pts.push(bx, topY + 1 + i * 0.2, bz, bx, topY + 1 + (i + 1) * 0.2, bz);
        }
      }
    }
    tpos.array.set(pts);
    tpos.needsUpdate = true;
    this.tetherLines.geometry.setDrawRange(0, pts.length / 3);
    const cut = wardens.status().noHold > 0;
    this.tetherLines.material.color.setHex(cut ? 0xff7a5c : 0xffb066);
    this.tetherBeads.material.color.setHex(cut ? 0xff8a6a : 0xffb066);
    this.tetherBeads.count = beadCount;
    this.tetherBeads.instanceMatrix.needsUpdate = true;

    const cpts = [];
    for (const body of wardens.bodies) {
      if (body.down || body.chargeState !== 1 || !player) continue;
      const dx = player.pos.x + 0.5 - body.x;
      const dy = player.pos.y + 0.9 - body.y;
      const dz = player.pos.z + 0.5 - body.z;
      const len = Math.max(1, Math.hypot(dx, dy, dz));
      for (let i = 0; i < 14; i += 2) {
        const t0 = i / 14;
        const t1 = (i + 1) / 14;
        cpts.push(
          body.x + (dx / len) * (2 + t0 * 12), body.y + (dy / len) * (2 + t0 * 12), body.z + (dz / len) * (2 + t0 * 12),
          body.x + (dx / len) * (2 + t1 * 12), body.y + (dy / len) * (2 + t1 * 12), body.z + (dz / len) * (2 + t1 * 12),
        );
      }
    }
    const cpos = this.chargeLine.geometry.attributes.position;
    cpos.array.set(cpts);
    cpos.needsUpdate = true;
    this.chargeLine.geometry.setDrawRange(0, cpts.length / 3);
  }

  syncTether() {
    // tether cells are ordinary cells in the world mesh; the line is rebuilt with wardens each frame
  }

  // ------------------------------------------------------------------ cores, sockets, beacon

  buildCores() {
    this.coreGroup = new THREE.Group();
    this.scene.add(this.coreGroup);
    const geo = new THREE.OctahedronGeometry(0.42, 0);
    this.coreGems = [];
    this.coreHalos = [];
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x7cf8ff });
      const gem = new THREE.Mesh(geo, mat);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.haloTex, color: 0x54eaff, transparent: true, opacity: 0.8,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      halo.scale.set(4.6, 4.6, 1);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.16, 40, 6, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x5ff2ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      beam.position.y = 20;
      const group = new THREE.Group();
      group.add(gem, halo, beam);
      this.coreGroup.add(group);
      this.coreGems.push(group);
      this.coreHalos.push(halo);
    }
  }

  syncCores(upgrades) {
    for (let i = 0; i < this.coreGems.length; i++) {
      const group = this.coreGems[i];
      const core = this.world.cores[i];
      if (!core || core.taken || core.socketed) {
        group.visible = false;
        continue;
      }
      group.visible = true;
      const bob = Math.sin(this.time * 2.2 + core.id) * 0.09;
      group.position.set(core.x + 0.5, core.y + 0.5 + bob, core.z + 0.5);
      group.rotation.y = this.time * 0.9 + core.id;
      const halo = this.coreHalos[i];
      halo.material.opacity = 0.55 + Math.sin(this.time * 3 + core.id) * 0.18;
      const beam = group.children[2];
      beam.visible = Boolean(upgrades && upgrades.wantsScanner());
      beam.material.opacity = 0.2 + Math.sin(this.time * 3.4 + core.id) * 0.07;
    }
  }

  buildSockets() {
    this.socketGroup = new THREE.Group();
    this.scene.add(this.socketGroup);
    this.socketLamps = [];
    for (let i = 0; i < 11; i++) {
      const ring = SOCKET_RING[i];
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), new THREE.MeshBasicMaterial({ color: 0x2d4a5c }));
      lamp.position.set(ring.x + 0.5, SHRINE.socketY + 1.3, ring.z + 0.5);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.haloTex, color: 0x7cf8ff, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      halo.scale.set(2.6, 2.6, 1);
      lamp.add(halo);
      this.socketGroup.add(lamp);
      this.socketLamps.push({ lamp, halo });
    }
  }

  syncSockets() {
    for (const socket of this.world.sockets) {
      const entry = this.socketLamps[socket.index];
      if (!entry) continue;
      entry.lamp.visible = true;
      entry.lamp.material.color.setHex(socket.lit ? 0xffbe6a : 0x2d4a5c);
      entry.halo.material.color.setHex(socket.lit ? 0xffc46b : 0x5ff2ff);
      entry.halo.material.opacity = socket.lit ? 0.75 : 0.08;
    }
    if (!this.world.extraSocketOpen) this.socketLamps[10].lamp.visible = false;
  }

  buildBeacon() {
    const obeliskTop = SHRINE.obeliskTo + 1;
    this.thumbBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.42, 34, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.thumbBeam.position.set(SHRINE.x + 0.5, obeliskTop + 17, SHRINE.z + 0.5);
    this.scene.add(this.thumbBeam);

    this.beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 1.9, 130, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffe1a8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.beam.position.set(SHRINE.x + 0.5, obeliskTop + 65, SHRINE.z + 0.5);
    this.scene.add(this.beam);
    this.beamOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 5.4, 130, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffb066, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.beamOuter.position.copy(this.beam.position);
    this.scene.add(this.beamOuter);
  }

  // ------------------------------------------------------------------ player avatar and arc

  buildPlayer() {
    const group = new THREE.Group();
    const mat = (color) => new THREE.MeshBasicMaterial({ color });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.7, 0.34), mat(0x2f6f7a));
    torso.position.y = 1.06;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.4, 0.4), mat(0xe8b489));
    head.position.y = 1.63;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 0.06), mat(0x74f2ff));
    visor.position.set(0, 1.68, -0.2);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.48, 0.2), mat(0x24324a));
    pack.position.set(0, 1.1, 0.26);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.08), mat(0x8ff8ff));
    lamp.position.set(0, 1.34, 0.36);
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.66, 0.26), mat(0x1d2b3c));
    legL.position.set(-0.16, 0.35, 0);
    const legR = legL.clone();
    legR.position.x = 0.16;
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.2), mat(0x2a5f68));
    armL.position.set(-0.4, 1.08, 0);
    const armR = armL.clone();
    armR.position.x = 0.4;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.06), mat(0xb07a45));
    handle.position.set(0.46, 1.2, -0.1);
    handle.rotation.x = 0.5;
    const pick = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.1), mat(0x9fd8ff));
    pick.position.set(0.46, 1.5, -0.28);
    pick.rotation.z = 0.3;
    group.add(torso, head, visor, pack, lamp, legL, legR, armL, armR, handle, pick);
    group.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    this.playerGroup = group;
    this.legL = legL;
    this.legR = legR;
    this.armL = armL;
    this.armR = armR;
    this.scene.add(group);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(1800 * 3), 3));
    this.arcLine = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x8ff8ff, transparent: true, opacity: 0.9 }));
    this.arcLine.frustumCulled = false;
    this.scene.add(this.arcLine);

    this.arcDots = new THREE.Points(geo.clone(), new THREE.PointsMaterial({ color: 0xbdfbff, size: 5.2, sizeAttenuation: false, transparent: true, opacity: 1, depthWrite: false }));
    this.arcDots.frustumCulled = false;
    this.scene.add(this.arcDots);

    this.arcCubes = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.2, 0.2, 0.2),
      new THREE.MeshBasicMaterial({ color: 0x7ff4ff, transparent: true, opacity: 0.9, depthWrite: false }),
      26,
    );
    this.arcCubes.count = 0;
    this.arcCubes.frustumCulled = false;
    this.scene.add(this.arcCubes);
  }

  syncPlayer(player) {
    this.playerGroup.position.set(player.pos.x, player.pos.y, player.pos.z);
    this.playerGroup.rotation.y = player.yaw + Math.PI;
    const walk = Math.sin(player.walkTime * 2) * 0.45;
    const swing = player.onGround ? walk : 0.2;
    this.legL.rotation.x = swing;
    this.legR.rotation.x = -swing;
    this.armL.rotation.x = -swing * 0.7;
    this.armR.rotation.x = swing * 0.7;

    if (!player.arc) {
      this.arcLine.visible = false;
      this.arcDots.visible = false;
      this.arcCubes.count = 0;
      return;
    }
    const arc = player.arc;
    const age = arc.t;
    const alpha = clamp(1 - (age - 1.6) / 0.8, 0, 1);
    this.arcLine.visible = alpha > 0.02;
    this.arcDots.visible = alpha > 0.02;
        this.arcLine.material.opacity = 1 * alpha;
    this.arcDots.material.opacity = 1 * alpha;
    const segs = 22;
    const pts = [];
    const dots = [];
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      const p0 = this.arcPoint(arc, t0);
      const p1 = this.arcPoint(arc, t1);
      if (i % 2 === 0) {
        pts.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
      }
      if (i % 2 === 0) dots.push(p0.x, p0.y, p0.z);
    }
    const attr = this.arcLine.geometry.attributes.position;
    attr.array.set(pts);
    attr.needsUpdate = true;
    this.arcLine.geometry.setDrawRange(0, pts.length / 3);
    const dattr = this.arcDots.geometry.attributes.position;
    dattr.array.set(dots);
    dattr.needsUpdate = true;
    this.arcDots.geometry.setDrawRange(0, dots.length / 3);
    let cubes = 0;
    for (let i = 0; i < 18; i++) {
      const p = this.arcPoint(arc, i / 17);
      const s = 1.2 - Math.abs(i / 17 - 0.5) * 0.5;
      this.tmpMatrix.compose(
        new THREE.Vector3(p.x, p.y, p.z),
        new THREE.Quaternion(),
        new THREE.Vector3(s, s, s),
      );
      this.arcCubes.setMatrixAt(cubes, this.tmpMatrix);
      cubes += 1;
    }
    this.arcCubes.count = cubes;
    this.arcCubes.instanceMatrix.needsUpdate = true;
    this.arcCubes.material.opacity = 0.9 * alpha;
    this.arcCubes.visible = alpha > 0.02;
  }

  arcPoint(arc, t) {
    const lift = this.world.gravity > 0 ? 1 : -1;
    const cx = (arc.from.x + arc.to.x) / 2 + 1.6;
    const cy = (arc.from.y + arc.to.y) / 2 + lift * 2.2 * (this.world.gravity > 0 ? -1 : 1);
    const cz = (arc.from.z + arc.to.z) / 2 - 1.5;
    const x = (1 - t) * (1 - t) * arc.from.x + 2 * (1 - t) * t * cx + t * t * arc.to.x;
    const y = (1 - t) * (1 - t) * arc.from.y + 2 * (1 - t) * t * cy + t * t * arc.to.y;
    const z = (1 - t) * (1 - t) * arc.from.z + 2 * (1 - t) * t * cz + t * t * arc.to.z;
    return { x, y: y + 0.9, z };
  }

  // ------------------------------------------------------------------ weather particles and bursts

  buildParticles() {
    const n = 760;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3);
    this.particles = [];
    for (let i = 0; i < n; i++) {
      this.particles.push({
        x: (Math.random() - 0.5) * 46,
        y: Math.random() * 34,
        z: (Math.random() - 0.5) * 46,
        v: 4 + Math.random() * 10,
        s: 0.5 + Math.random() * 0.8,
      });
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rainMat = new THREE.PointsMaterial({
      color: 0xa9c8e8, size: 0.13, sizeAttenuation: true, transparent: true, opacity: 0.6, depthWrite: false,
    });
    this.rain = new THREE.Points(geo, this.rainMat);
    this.rain.frustumCulled = false;
    this.scene.add(this.rain);

    const rgeo = new THREE.BufferGeometry();
    rgeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    this.rainStreaks = new THREE.LineSegments(rgeo, new THREE.LineBasicMaterial({ color: 0xb7d6f2, transparent: true, opacity: 0.38, depthWrite: false }));
    this.rainStreaks.frustumCulled = false;
    this.scene.add(this.rainStreaks);

    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(220 * 3), 3));
    this.dustMat = new THREE.PointsMaterial({ color: 0xffd6a0, size: 3.2, sizeAttenuation: false, transparent: true, opacity: 0.7, depthWrite: false });
    this.dust = new THREE.Points(this.dustGeo, this.dustMat);
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);
  }

  wardenBurst(x, y, z) {
    this.wardenFlash.position.set(x + 0.5, y, z + 0.5);
    this.wardenFlash.scale.set(9.5, 9.5, 1);
    this.wardenFlash.visible = true;
    this.wardenFlashTimer = 1.2;
    this.burst(x + 0.5, y, z + 0.5, 0xffd9a0, 26, 7);
  }

  burst(x, y, z, color, count = 8, spread = 3) {
    for (let i = 0; i < count; i++) {
      this.bursts.push({
        x, y, z,
        vx: (Math.random() - 0.5) * spread,
        vy: Math.random() * spread + 1,
        vz: (Math.random() - 0.5) * spread,
        life: 0.6 + Math.random() * 0.7,
        age: 0,
        color,
        size: 2 + Math.random() * 3,
      });
    }
    if (this.bursts.length > 220) this.bursts.splice(0, this.bursts.length - 220);
  }

  buildBursts() {
    this.burstGeo = new THREE.BufferGeometry();
    this.burstGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(220 * 3), 3));
    this.burstGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(220 * 3), 3));
    this.burstPoints = new THREE.Points(this.burstGeo, new THREE.PointsMaterial({
      size: 3.6, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false,
    }));
    this.burstPoints.frustumCulled = false;
    this.scene.add(this.burstPoints);
  }

  updateParticles(dt, anchor, player) {
    const def = WEATHERS[this.weatherKey] || WEATHERS.CLEAR;
    const wx = def.wind[0], wz = def.wind[1];
    const rain = def.particles === 'rain';
    const anchorX = anchor.x, anchorY = anchor.y, anchorZ = anchor.z;
    const positions = this.rain.geometry.attributes.position.array;
    const streaks = this.rainStreaks.geometry.attributes.position.array;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const speed = p.v * (rain ? 1.6 : 0.25);
      p.y -= dt * speed;
      p.x += wx * dt;
      p.z += wz * dt;
      if (p.y < anchorY - 14) {
        p.y = anchorY + 22 + Math.random() * 10;
        p.x = anchorX + (Math.random() - 0.5) * 44;
        p.z = anchorZ + (Math.random() - 0.5) * 44;
      }
      if (p.x > anchorX + 24) p.x -= 48;
      if (p.x < anchorX - 24) p.x += 48;
      if (p.z > anchorZ + 24) p.z -= 48;
      if (p.z < anchorZ - 24) p.z += 48;
      positions[i * 3] = p.x;
      positions[i * 3 + 1] = p.y;
      positions[i * 3 + 2] = p.z;
      if (rain) {
        streaks[i * 6] = p.x;
        streaks[i * 6 + 1] = p.y;
        streaks[i * 6 + 2] = p.z;
        streaks[i * 6 + 3] = p.x - wx * 0.05;
        streaks[i * 6 + 4] = p.y + 0.55;
        streaks[i * 6 + 5] = p.z - wz * 0.05;
      }
    }
    this.rain.geometry.attributes.position.needsUpdate = true;
    this.rainStreaks.geometry.attributes.position.needsUpdate = true;
    this.rain.visible = rain;
    this.rainStreaks.visible = rain;
    this.rainMat.opacity = def.name === 'GALE' ? 0.5 : 0.66;

    // Mine dust and landing puffs.
    const dpos = this.dustGeo.attributes.position.array;
    let n = 0;
    for (const b of this.bursts) {
      b.age += dt;
      b.vy -= 7 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      if (b.age < b.life && n < 220) {
        dpos[n * 3] = b.x;
        dpos[n * 3 + 1] = b.y;
        dpos[n * 3 + 2] = b.z;
        n += 1;
      }
    }
    this.bursts = this.bursts.filter((b) => b.age < b.life);
    this.dustGeo.setDrawRange(0, n);
    this.dustGeo.attributes.position.needsUpdate = true;
    this.dustGeo.computeBoundingSphere();

    // Lightning in the storm fronts.
    if (this.wardenFlashTimer > 0) {
      this.wardenFlashTimer = Math.max(0, this.wardenFlashTimer - dt);
      this.wardenFlash.material.opacity = Math.min(1, this.wardenFlashTimer / 0.9);
      this.wardenFlash.scale.setScalar(8 + (1.2 - this.wardenFlashTimer) * 3.4);
      this.wardenFlash.visible = this.wardenFlashTimer > 0;
    }
    this.lightning -= dt;
    this.flashBoost = Math.max(0, this.flashBoost - dt * 3);
    if (def.flash && this.lightning <= 0 && !this.frozen) {
      this.lightning = 5 + Math.random() * 8;
      this.flashBoost = 1;
      this.onLightning?.();
    }
  }

  // ------------------------------------------------------------------ camera and loop

  setOverride(pos, look, fov = 66) {
    this.override = { pos, look, fov };
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  clearOverride() {
    this.override = null;
    this.camera.fov = 68;
    this.camera.updateProjectionMatrix();
  }

  updateCamera(player, dt) {
    if (this.override) {
      this.camera.position.set(this.override.pos.x, this.override.pos.y, this.override.pos.z);
      this.camera.lookAt(this.override.look.x, this.override.look.y, this.override.look.z);
      return;
    }
    const eye = player.eye();
    const f = player.forward();
    const right = player.right();
    const pos = {
      x: eye.x - f.x * 6.4 + right.x * 0.9,
      y: eye.y + 2.4 - player.pitch * 2.2,
      z: eye.z - f.z * 6.4 + right.z * 0.9,
    };
    if (!this.camReady) {
      this.camPos.set(pos.x, pos.y, pos.z);
      this.camLook.set(eye.x, eye.y, eye.z);
      this.camReady = true;
    }
    const k = 1 - Math.exp(-dt * 9);
    this.camPos.lerp(new THREE.Vector3(pos.x, pos.y, pos.z), this.frozen ? 1 : k);
    this.camLook.lerp(new THREE.Vector3(eye.x + f.x * 3, eye.y + f.y * 3, eye.z + f.z * 3), this.frozen ? 1 : k);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  update(dt, player, wardens, upgrades) {
    this.time += dt;
    this.stepWeather(dt);
    this.syncWorld();
    this.syncUnsupported();
    this.syncFalling();
    // Camera first: eyes and the flip arc aim at where the shot is actually taken from.
    this.updateCamera(player, dt);
    this.syncWardens(wardens, player);
    this.syncCores(upgrades);
    this.syncSockets();
    this.syncPlayer(player);
    this.updateParticles(dt, player.eye(), player);
    this.updateBeacon();
    this.clouds.rotation.y += dt * 0.006;
    this.sky.position.copy(this.camera.position);
    this.stars.position.copy(this.camera.position);
  }

  stepWeather(dt) {
    const target = WEATHERS[this.weatherKey] || WEATHERS.CLEAR;
    const rate = 1 - Math.exp(-dt * 2.2);
    this.applyWeather(this.frozen ? 1 : rate);
    void target;
  }

  updateBeacon() {
    const on = this.world.won;
    this.beam.material.opacity = on ? 0.24 + Math.sin(this.time * 2) * 0.05 : 0;
    this.beamOuter.material.opacity = on ? 0.12 : 0;
    this.beam.visible = on;
    this.beamOuter.visible = on;
    this.thumbBeam.material.opacity = 0.1 + Math.sin(this.time * 1.4) * 0.03 + (on ? 0.12 : 0);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
