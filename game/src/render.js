// Job: the picture. One InstancedMesh per block type with face brightness baked into vertex colours (top bright,
// underside dark) and a per-block tint, a shader dusk dome with storm cloud sprites and two star layers, thin fog
// for depth, additive glows on the cores and sockets, the beacon's beam, rain and dust, and a mesh eye per warden.
// No shadow map, no post-processing, no antialiasing: this has to hold up on a software rasterizer.

import * as THREE from 'three';
import { BLOCKS, TYPE_COUNT, isBlock } from './blocks.js';
import { CONFIG, PALETTE, SHRINE } from './config.js';
import { makeRng } from './rng.js';

/** How much light each box face gets: +y full, -y in shadow, sides in between. Baked, never lit. */
const FACE_LIGHT = [0.88, 0.79, 1.0, 0.58, 0.94, 0.72];
const FACE_SIDE = 0.9;

/** A soft round dot drawn once into a canvas: every glow, star and spark uses it. */
function dotTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}

/** A storm cloud: a handful of dark blobs smeared into one soft sheet. */
function cloudTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(4411);
  for (let i = 0; i < 16; i++) {
    const x = size * (0.2 + rng.float(0, 0.6));
    const y = size * (0.35 + rng.float(0, 0.35));
    const r = size * rng.float(0.12, 0.3);
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    const shade = 60 + Math.floor(rng.float(0, 30));
    grad.addColorStop(0, `rgba(${shade},${shade + 4},${shade + 18},0.55)`);
    grad.addColorStop(1, 'rgba(20,20,36,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}

export class View {
  constructor(canvas) {
    THREE.ColorManagement.enabled = false;
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power', alpha: false });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(window.innerWidth || 1280, window.innerHeight || 800, false);
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.shadowMap.enabled = false;
    this.renderer.setClearColor(PALETTE.fog, 1);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(PALETTE.fog, CONFIG.fogNear, CONFIG.fogFar);
    this.camera = new THREE.PerspectiveCamera(CONFIG.fov, (window.innerWidth || 1280) / (window.innerHeight || 800), CONFIG.near, CONFIG.far);
    this.camera.rotation.order = 'YXZ';

    this.dot = dotTexture();
    this.cloud = cloudTexture();
    this.dummy = new THREE.Object3D();
    this.tint = new THREE.Color();
    this.meshes = new Array(TYPE_COUNT).fill(null);
    this.geometries = new Array(TYPE_COUNT).fill(null);
    this.materials = new Array(TYPE_COUNT).fill(null);
    this.won = false;
    this.time = 0;
    this.viewport = { w: 1280, h: 800 };

    this.buildSky();
    this.buildClouds();
    this.buildStars();
    this.buildWeather();
    this.buildGlows();
    this.buildBeam();
    this.buildWardenEyes();
    this.buildParticles();
  }

  // ------------------------------------------------------------------ sky, clouds, stars, weather

  buildSky() {
    const geometry = new THREE.SphereGeometry(340, 32, 20);
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new THREE.Color(PALETTE.skyTop) },
        uMid: { value: new THREE.Color(PALETTE.skyMid) },
        uHorizon: { value: new THREE.Color(PALETTE.skyHorizon) },
        uLow: { value: new THREE.Color(PALETTE.skyLow) },
        uSun: { value: new THREE.Color(PALETTE.sun) },
        uSunDir: { value: new THREE.Vector3(-0.66, 0.09, -0.74).normalize() },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uLow;
        uniform vec3 uSun;
        uniform vec3 uSunDir;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.20, h));
          col = mix(col, uTop, smoothstep(0.12, 0.74, h));
          col = mix(col, uLow, smoothstep(0.0, -0.55, h));
          // a darker storm shelf just above the horizon, so the amber reads as weather rather than a sunset poster
          float shelf = smoothstep(0.02, 0.10, h) * (1.0 - smoothstep(0.12, 0.30, h));
          col = mix(col, vec3(0.130, 0.096, 0.176), shelf * 0.62);
          float halo = pow(max(dot(d, uSunDir), 0.0), 7.0);
          float core = pow(max(dot(d, uSunDir), 0.0), 90.0);
          col += uSun * halo * 0.22 + uSun * core * 0.55;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.sky = new THREE.Mesh(geometry, material);
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
  }

  buildClouds() {
    const rng = makeRng(20261129);
    this.clouds = [];
    for (let i = 0; i < 22; i++) {
      const material = new THREE.SpriteMaterial({
        map: this.cloud,
        color: PALETTE.cloud,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        fog: false,
      });
      const sprite = new THREE.Sprite(material);
      const angle = rng.float(0, Math.PI * 2);
      const radius = rng.float(36, 150);
      const scale = rng.float(26, 62);
      sprite.position.set(Math.cos(angle) * radius, rng.float(26, 58), Math.sin(angle) * radius);
      sprite.scale.set(scale, scale * rng.float(0.34, 0.5), 1);
      sprite.material.rotation = rng.float(-0.2, 0.2);
      this.scene.add(sprite);
      this.clouds.push(sprite);
    }
  }

  buildStars() {
    const layers = [
      { count: 240, radius: 300, size: 2.4, opacity: 0.8 },
      { count: 130, radius: 286, size: 1.6, opacity: 0.55 },
    ];
    this.stars = layers.map((layer, layerIndex) => {
      const rng = makeRng(880 + layerIndex * 31);
      const positions = new Float32Array(layer.count * 3);
      for (let i = 0; i < layer.count; i++) {
        const theta = rng.float(0, Math.PI * 2);
        const y = rng.float(0.06, 1);
        const r = Math.sqrt(1 - y * y);
        positions[i * 3] = Math.cos(theta) * r * layer.radius;
        positions[i * 3 + 1] = y * layer.radius;
        positions[i * 3 + 2] = Math.sin(theta) * r * layer.radius;
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const material = new THREE.PointsMaterial({
        color: PALETTE.star,
        size: layer.size,
        sizeAttenuation: false,
        map: this.dot,
        transparent: true,
        opacity: layer.opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      });
      const points = new THREE.Points(geometry, material);
      points.frustumCulled = false;
      this.scene.add(points);
      return points;
    });
  }

  buildWeather() {
    const rng = makeRng(5150);
    this.weatherCount = 420;
    this.weather = [];
    const positions = new Float32Array(this.weatherCount * 3);
    for (let i = 0; i < this.weatherCount; i++) {
      this.weather.push({
        x: rng.float(-46, 46),
        y: rng.float(-24, 40),
        z: rng.float(-46, 46),
        v: rng.float(3.4, 9.2),
        warm: rng.chance(0.22),
      });
      positions[i * 3] = this.weather[i].x;
      positions[i * 3 + 1] = this.weather[i].y;
      positions[i * 3 + 2] = this.weather[i].z;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.weatherGeometry = geometry;
    this.rain = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        color: PALETTE.rain,
        size: 0.13,
        sizeAttenuation: true,
        map: this.dot,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    this.rain.frustumCulled = false;
    this.scene.add(this.rain);

    // A second, warmer drift of dust around the islands: the light is what makes the air visible.
    this.dustCount = 150;
    this.dust = [];
    const dustPositions = new Float32Array(this.dustCount * 3);
    for (let i = 0; i < this.dustCount; i++) {
      this.dust.push({ x: rng.float(-34, 34), y: rng.float(-4, 30), z: rng.float(-34, 34), v: rng.float(0.4, 1.4) });
      dustPositions[i * 3] = this.dust[i].x;
      dustPositions[i * 3 + 1] = this.dust[i].y;
      dustPositions[i * 3 + 2] = this.dust[i].z;
    }
    const dustGeometry = new THREE.BufferGeometry();
    dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    this.dustGeometry = dustGeometry;
    this.motes = new THREE.Points(
      dustGeometry,
      new THREE.PointsMaterial({
        color: PALETTE.dust,
        size: 0.1,
        sizeAttenuation: true,
        map: this.dot,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    this.motes.frustumCulled = false;
    this.scene.add(this.motes);
  }

  // ------------------------------------------------------------------ blocks

  /** The box for a type: six faces, each with its own baked brightness and the type's own colour. */
  geometryFor(type) {
    if (this.geometries[type]) return this.geometries[type];
    const def = BLOCKS[type];
    const geometry = new THREE.BoxGeometry(0.985, 0.985, 0.985);
    const count = geometry.attributes.position.count;
    const colors = new Float32Array(count * 3);
    const color = new THREE.Color();
    const faces = [def.side, def.side, def.top, def.bottom, def.side, def.side];
    for (let face = 0; face < 6; face++) {
      color.setHex(faces[face]);
      const light = face === 4 || face === 5 ? FACE_SIDE : FACE_LIGHT[face];
      for (let vertex = 0; vertex < 4; vertex++) {
        const index = (face * 4 + vertex) * 3;
        colors[index] = color.r * light;
        colors[index + 1] = color.g * light;
        colors[index + 2] = color.b * light;
      }
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.geometries[type] = geometry;
    return geometry;
  }

  materialFor(type) {
    if (this.materials[type]) return this.materials[type];
    const def = BLOCKS[type];
    const material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: def.alpha < 1,
      opacity: def.alpha,
      depthWrite: def.alpha >= 1,
      fog: true,
    });
    this.materials[type] = material;
    return material;
  }

  meshFor(type, needed) {
    let entry = this.meshes[type];
    if (entry && entry.capacity >= needed) return entry.mesh;
    if (entry) {
      this.scene.remove(entry.mesh);
      entry.mesh.dispose();
    }
    const capacity = Math.max(48, Math.ceil(needed * 1.4));
    const mesh = new THREE.InstancedMesh(this.geometryFor(type), this.materialFor(type), capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    this.scene.add(mesh);
    this.meshes[type] = { mesh, capacity };
    return mesh;
  }

  /** A stable 0.9..1.06 brightness wobble per cell, so a wall of one block type still has grain. */
  tintFor(x, y, z) {
    const raw = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
    return 0.9 + (raw - Math.floor(raw)) * 0.16;
  }

  /** Rebuild every instance buffer from the world, then the glows, the eyes and the beam. */
  sync(world) {
    const counts = new Array(TYPE_COUNT).fill(0);
    for (const cell of world.cells.values()) counts[cell.type] += 1;
    for (const body of world.falling) counts[body.type] += 1;

    for (let type = 1; type < TYPE_COUNT; type++) {
      if (!isBlock(type)) continue;
      if (counts[type] === 0) {
        const entry = this.meshes[type];
        if (entry) entry.mesh.count = 0;
        continue;
      }
      const mesh = this.meshFor(type, counts[type]);
      mesh.count = counts[type];
      let index = 0;
      for (const cell of world.cells.values()) {
        if (cell.type !== type) continue;
        this.dummy.position.set(cell.x + 0.5, cell.y + 0.5, cell.z + 0.5);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(index, this.dummy.matrix);
        const t = this.tintFor(cell.x, cell.y, cell.z);
        this.tint.setRGB(t, t, t);
        mesh.setColorAt(index, this.tint);
        index += 1;
      }
      for (const body of world.falling) {
        if (body.type !== type) continue;
        this.dummy.position.set(body.px, body.py, body.pz);
        this.dummy.rotation.set(body.angle * 0.8, body.angle, body.angle * 0.4);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(index, this.dummy.matrix);
        this.tint.setRGB(1.02, 1.02, 1.02);
        mesh.setColorAt(index, this.tint);
        index += 1;
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    this.syncCores(world);
    this.syncSockets(world);
    this.syncWardens(world);
    this.beam.visible = world.won;
    this.won = world.won;
  }

  // ------------------------------------------------------------------ glows, sockets, beam, eyes

  buildGlows() {
    this.coreSprites = [];
    this.socketLit = [];
    this.socketDim = [];
    for (let i = 0; i < CONFIG.coresToWin; i++) {
      this.coreSprites.push(this.makeSprite(PALETTE.core, 4.6, 0.6));
      this.socketLit.push(this.makeSprite(PALETTE.socket, 2.9, 0.62));
      this.socketDim.push(this.makeSprite(PALETTE.socket, 1.05, 0.3));
    }
  }

  makeSprite(color, scale, opacity) {
    const material = new THREE.SpriteMaterial({
      map: this.dot,
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(scale, scale, 1);
    sprite.visible = false;
    this.scene.add(sprite);
    return sprite;
  }

  syncCores(world) {
    world.cores.forEach((core, i) => {
      const sprite = this.coreSprites[i];
      if (!sprite) return;
      sprite.visible = !core.taken;
      sprite.position.set(core.x + 0.5, core.y + 0.5, core.z + 0.5);
    });
  }

  syncSockets(world) {
    world.sockets.forEach((socket, i) => {
      const lit = this.socketLit[i];
      const dim = this.socketDim[i];
      const x = socket.x + 0.5;
      const y = socket.y + 1.08;
      const z = socket.z + 0.5;
      if (lit) {
        lit.visible = socket.lit;
        lit.position.set(x, y, z);
      }
      if (dim) {
        dim.visible = !socket.lit;
        dim.position.set(x, y, z);
      }
    });
  }

  buildBeam() {
    this.beam = new THREE.Group();
    const height = 100;
    const outer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 1.05, height, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: PALETTE.beam, transparent: true, opacity: 0.17, blending: THREE.AdditiveBlending,
        depthWrite: false, side: THREE.DoubleSide, fog: false,
      }),
    );
    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.26, height, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfff4dd, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending,
        depthWrite: false, side: THREE.DoubleSide, fog: false,
      }),
    );
    outer.position.y = height / 2;
    inner.position.y = height / 2;
    this.beam.add(outer, inner);
    this.beamGlow = this.makeSprite(PALETTE.socket, 16, 0.5);
    this.beamGlow.position.y = 0.4;
    this.beam.add(this.beamGlow);
    this.beam.position.set(SHRINE.x + 0.5, SHRINE.beamBase, SHRINE.z + 0.5);
    this.beam.visible = false;
    this.scene.add(this.beam);
  }

  buildWardenEyes() {
    this.eyes = [];
    for (let i = 0; i < CONFIG.wardenCount; i++) {
      const group = new THREE.Group();
      const white = new THREE.Mesh(
        new THREE.SphereGeometry(0.8, 16, 12),
        new THREE.MeshBasicMaterial({ color: 0xe9fdff, fog: true }),
      );
      const iris = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0x35d8ec, fog: false }),
      );
      const pupil = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0x0a1018, fog: false }),
      );
      iris.position.z = 0.5;
      pupil.position.z = 0.66;
      const glow = this.makeSprite(PALETTE.core, 4.6, 0.5);
      group.add(white, iris, pupil, glow);
      group.visible = false;
      this.scene.add(group);
      this.eyes.push({ group, white, iris, pupil, glow });
    }
  }

  syncWardens(world) {
    const wardens = world.wardens ?? [];
    this.eyes.forEach((eye, i) => {
      const warden = wardens[i];
      const visible = Boolean(warden && warden.alive);
      eye.group.visible = visible;
      if (!visible) return;
      eye.group.position.set(warden.position.x, warden.position.y, warden.position.z);
      eye.group.rotation.y = warden.spin;
      const dim = warden.unmoored && !warden.falling;
      eye.white.material.color.setHex(dim ? 0x8fa4b4 : 0xdffbff);
      eye.glow.material.opacity = warden.falling ? 0.2 : dim ? 0.25 : 0.45;
    });
  }

  // ------------------------------------------------------------------ sparks

  buildParticles() {
    this.particleCount = 320;
    this.particles = new Array(this.particleCount).fill(null).map(() => ({
      life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 1, g: 1, b: 1,
    }));
    this.particleCursor = 0;
    const positions = new Float32Array(this.particleCount * 3);
    const colors = new Float32Array(this.particleCount * 3);
    for (let i = 0; i < this.particleCount; i++) positions[i * 3 + 1] = -9999;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.particleGeometry = geometry;
    this.sparks = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        size: 0.22, map: this.dot, vertexColors: true, transparent: true,
        depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
      }),
    );
    this.sparks.frustumCulled = false;
    this.scene.add(this.sparks);
  }

  /** A burst of chips at a broken block, coloured by what it was made of. */
  burst(x, y, z, hex, count = 14, power = 4.6) {
    const color = new THREE.Color(hex);
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particleCount;
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.7;
      const up = Math.random() * 0.9 + 0.15;
      const speed = power * (0.4 + Math.random() * 0.7);
      slot.x = x + 0.5 + (Math.random() - 0.5) * 0.6;
      slot.y = y + 0.5 + (Math.random() - 0.5) * 0.6;
      slot.z = z + 0.5 + (Math.random() - 0.5) * 0.6;
      slot.vx = Math.cos(angle) * speed * 0.65;
      slot.vy = up * speed;
      slot.vz = Math.sin(angle) * speed * 0.65;
      slot.life = 0.5 + Math.random() * 0.4;
      slot.max = slot.life;
      slot.r = color.r;
      slot.g = color.g;
      slot.b = color.b;
    }
  }

  stepParticles(dt, gravity = 1) {
    const positions = this.particleGeometry.attributes.position.array;
    const colors = this.particleGeometry.attributes.color.array;
    for (let i = 0; i < this.particleCount; i++) {
      const p = this.particles[i];
      if (p.life <= 0) {
        positions[i * 3 + 1] = -9999;
        colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = 0;
        continue;
      }
      p.life -= dt;
      p.vy -= gravity * 9 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const fade = Math.max(0, p.life / p.max);
      positions[i * 3] = p.x;
      positions[i * 3 + 1] = p.y;
      positions[i * 3 + 2] = p.z;
      colors[i * 3] = p.r * fade;
      colors[i * 3 + 1] = p.g * fade;
      colors[i * 3 + 2] = p.b * fade;
    }
    this.particleGeometry.attributes.position.needsUpdate = true;
    this.particleGeometry.attributes.color.needsUpdate = true;
  }

  // ------------------------------------------------------------------ camera and frame

  setCamera(position, target, fov = CONFIG.fov) {
    this.camera.position.set(position.x, position.y, position.z);
    this.camera.lookAt(target.x, target.y, target.z);
    if (this.camera.fov !== fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  /** First-person: the eye, then the mouse's yaw and pitch through the camera's YXZ order. */
  followPlayer(player) {
    const eye = player.eye();
    this.camera.position.set(eye.x, eye.y, eye.z);
    this.camera.rotation.set(player.pitch, player.yaw, 0);
  }

  resize(width, height) {
    this.viewport = { w: width, h: height };
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** The living bits of the frame: glow pulses, the beam, weather drifting with gravity, warden pupils. */
  animate(dt, world) {
    this.time += dt;
    const pulse = 0.5 + Math.sin(this.time * 2.1) * 0.12;
    if (this.beam.visible) {
      this.beam.children[0].material.opacity = 0.2 + pulse * 0.14;
      this.beam.children[1].material.opacity = 0.46 + pulse * 0.22;
      this.beamGlow.material.opacity = 0.34 + pulse * 0.2;
    }
    for (let i = 0; i < this.coreSprites.length; i++) {
      const sprite = this.coreSprites[i];
      if (!sprite.visible) continue;
      const wobble = 0.94 + Math.sin(this.time * 2.6 + i * 1.7) * 0.1;
      sprite.scale.set(4.6 * wobble, 4.6 * wobble, 1);
    }
    const gravity = world ? world.gravity : 1;
    const rain = this.weatherGeometry.attributes.position.array;
    for (let i = 0; i < this.weather.length; i++) {
      const drop = this.weather[i];
      drop.y -= gravity * drop.v * dt;
      drop.x += dt * 1.4;
      if (drop.y < -30) drop.y += 70;
      if (drop.y > 42) drop.y -= 70;
      if (drop.x > 48) drop.x -= 96;
      rain[i * 3] = drop.x;
      rain[i * 3 + 1] = drop.y;
      rain[i * 3 + 2] = drop.z;
    }
    this.weatherGeometry.attributes.position.needsUpdate = true;
    const dust = this.dustGeometry.attributes.position.array;
    for (let i = 0; i < this.dust.length; i++) {
      const mote = this.dust[i];
      mote.y += Math.sin(this.time * 0.6 + i) * 0.02;
      mote.x += dt * 0.32;
      if (mote.x > 36) mote.x -= 72;
      dust[i * 3] = mote.x;
      dust[i * 3 + 1] = mote.y;
      dust[i * 3 + 2] = mote.z;
    }
    this.dustGeometry.attributes.position.needsUpdate = true;
    if (world && world.wardens) {
      world.wardens.forEach((warden, i) => {
        const eye = this.eyes[i];
        if (!eye || !eye.group.visible) return;
        eye.group.rotation.y = warden.spin;
      });
    }
  }

  render() {
    this.sky.position.copy(this.camera.position);
    for (const points of this.stars) points.position.copy(this.camera.position);
    this.renderer.render(this.scene, this.camera);
  }
}
