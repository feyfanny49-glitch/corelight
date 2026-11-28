// render.js — the picture: one InstancedMesh per block type with face brightness baked into vertex colours,
// a dusk dome shader (indigo overhead, amber at the rim) with two seeded star layers, additive sprites for
// the cores and the lit sockets, a beam for the win, and a small CPU particle pool for broken blocks.
// No shadow map, no post-processing, no antialiasing: this has to hold 60 fps on a software rasterizer.

import * as THREE from 'three';
import { CONFIG, PALETTE, FOG, SHRINE } from './config.js';
import { BLOCKS, TYPE_COUNT, CORE, SOCKET_LIT } from './blocks.js';
import { makeRng } from './rng.js';

const FACE_LIGHT = [0.90, 0.74, 1.0, 0.78, 0.97, 0.66];

/** A soft round dot, drawn once into a canvas: every glow and every spark uses it. */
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
    this.scene.fog = new THREE.Fog(PALETTE.fog, FOG.near, FOG.far);
    this.camera = new THREE.PerspectiveCamera(
      CONFIG.fov,
      (window.innerWidth || 1280) / (window.innerHeight || 800),
      CONFIG.near,
      CONFIG.far,
    );
    this.camera.rotation.order = 'YXZ';

    this.dot = dotTexture();
    this.material = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
    this.typeGeometry = new Array(TYPE_COUNT).fill(null);
    this.pool = new Array(TYPE_COUNT).fill(null);
    this.dummy = new THREE.Object3D();
    this.tint = new THREE.Color();

    this.buildSky();
    this.buildStars();
    this.buildGlows();
    this.buildBeam();
    this.buildParticles();
    this.beamPhase = 0;
    this.viewport = { w: 1280, h: 800 };
  }

  // ---------------------------------------------------------------- sky and stars

  buildSky() {
    const geometry = new THREE.SphereGeometry(330, 32, 20);
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new THREE.Color(PALETTE.skyTop) },
        uMid: { value: new THREE.Color(PALETTE.skyMid) },
        uHorizon: { value: new THREE.Color(PALETTE.skyHorizon) },
        uSun: { value: new THREE.Color(PALETTE.sun) },
        uSunDir: { value: new THREE.Vector3(-0.62, 0.10, -0.78).normalize() },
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
        uniform vec3 uSun;
        uniform vec3 uSunDir;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, -1.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.17, h));
          col = mix(col, uTop, smoothstep(0.10, 0.72, h));
          col = mix(col, mix(uMid, uTop, 0.45) * 0.75, smoothstep(0.0, -0.42, h));
          float halo = pow(max(dot(d, uSunDir), 0.0), 8.0);
          float core = pow(max(dot(d, uSunDir), 0.0), 64.0);
          col += uSun * halo * 0.20 + uSun * core * 0.45;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.sky = new THREE.Mesh(geometry, material);
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
  }

  buildStars() {
    const rng = makeRng(913);
    const layers = [
      { count: 260, radius: 300, size: 2.6, opacity: 0.75 },
      { count: 140, radius: 280, size: 1.7, opacity: 0.55 },
    ];
    this.stars = layers.map((layer) => {
      const positions = new Float32Array(layer.count * 3);
      for (let i = 0; i < layer.count; i++) {
        const theta = rng.float(0, Math.PI * 2);
        const y = rng.float(0.03, 1.0);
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

  // ---------------------------------------------------------------- blocks

  geometryFor(type) {
    if (this.typeGeometry[type]) return this.typeGeometry[type];
    const def = BLOCKS[type];
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const count = geometry.attributes.position.count;
    const colors = new Float32Array(count * 3);
    const color = new THREE.Color();
    for (let face = 0; face < 6; face++) {
      const base = face === 2 ? def.top : face === 3 ? def.bottom : def.side;
      const light = FACE_LIGHT[face];
      color.setHex(base);
      for (let vertex = 0; vertex < 4; vertex++) {
        const index = (face * 4 + vertex) * 3;
        colors[index] = color.r * light;
        colors[index + 1] = color.g * light;
        colors[index + 2] = color.b * light;
      }
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.typeGeometry[type] = geometry;
    return geometry;
  }

  meshFor(type, needed) {
    let entry = this.pool[type];
    if (entry && entry.capacity >= needed) return entry.mesh;
    if (entry) {
      this.scene.remove(entry.mesh);
      entry.mesh.dispose();
    }
    const capacity = Math.max(48, Math.ceil(needed * 1.4));
    const mesh = new THREE.InstancedMesh(this.geometryFor(type), this.material, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    this.scene.add(mesh);
    entry = { mesh, capacity };
    this.pool[type] = entry;
    return mesh;
  }

  /** Rebuild every instance buffer from the world: solid cells plus the loose blocks in mid-air. */
  sync(world) {
    const counts = new Array(TYPE_COUNT).fill(0);
    for (const cell of world.cells.values()) counts[cell.type] += 1;
    for (const body of world.falling) counts[body.type] += 1;

    for (let type = 1; type < TYPE_COUNT; type++) {
      if (counts[type] === 0) {
        const entry = this.pool[type];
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
        index += 1;
      }
      for (const body of world.falling) {
        if (body.type !== type) continue;
        this.dummy.position.set(body.px, body.py, body.pz);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(index, this.dummy.matrix);
        index += 1;
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.computeBoundingSphere) mesh.computeBoundingSphere();
    }

    this.syncGlows(world);
    this.beam.visible = world.won;
  }

  // ---------------------------------------------------------------- glows, sockets, beam

  buildGlows() {
    this.coreGlow = [];
    this.socketGlow = [];
    this.socketDim = [];
    for (let i = 0; i < CONFIG.coresToWin; i++) {
      this.coreGlow.push(this.makeSprite(PALETTE.core, 6.2, 0.55));
      this.socketGlow.push(this.makeSprite(PALETTE.socket, 3.4, 0.5));
      this.socketDim.push(this.makeSprite(PALETTE.socket, 1.25, 0.34));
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

  syncGlows(world) {
    world.cores.forEach((core, i) => {
      const sprite = this.coreGlow[i];
      if (!sprite) return;
      sprite.visible = !core.taken;
      sprite.position.set(core.x + 0.5, core.y + 0.5, core.z + 0.5);
    });
    world.sockets.forEach((socket, i) => {
      const lit = this.socketGlow[i];
      const dim = this.socketDim[i];
      const x = socket.x + 0.5;
      const y = socket.y + 1.06;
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
    const height = 90;
    const outer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 1.15, height, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: PALETTE.beam,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      }),
    );
    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.20, 0.34, height, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      }),
    );
    outer.position.y = height / 2;
    inner.position.y = height / 2;
    this.beam.add(outer, inner);
    this.beamGlow = this.makeSprite(PALETTE.socket, 14, 0.5);
    this.beam.add(this.beamGlow);
    this.beamGlow.position.y = 0.6;
    this.beam.position.set(0.5, SHRINE.y + SHRINE.beaconHeight + 1, 0.5);
    this.beam.visible = false;
    this.scene.add(this.beam);
  }

  // ---------------------------------------------------------------- particles

  buildParticles() {
    this.particleCount = 380;
    this.particleState = new Array(this.particleCount).fill(null).map(() => ({
      life: 0,
      max: 1,
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      r: 1, g: 1, b: 1,
    }));
    this.particleCursor = 0;
    const positions = new Float32Array(this.particleCount * 3);
    const colors = new Float32Array(this.particleCount * 3);
    for (let i = 0; i < this.particleCount; i++) positions[i * 3 + 1] = -9999;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.particleGeometry = geometry;
    this.particles = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        size: 0.24,
        map: this.dot,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      }),
    );
    this.particles.frustumCulled = false;
    this.scene.add(this.particles);
  }

  /** A burst of sparks at a broken block, coloured by what it was made of. */
  burst(x, y, z, hex, count = 12, power = 4.4) {
    const color = new THREE.Color(hex);
    for (let i = 0; i < count; i++) {
      const slot = this.particleState[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particleCount;
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.6;
      const up = Math.random() * 0.9 + 0.2;
      const speed = power * (0.45 + Math.random() * 0.65);
      slot.x = x + 0.5 + (Math.random() - 0.5) * 0.55;
      slot.y = y + 0.5 + (Math.random() - 0.5) * 0.55;
      slot.z = z + 0.5 + (Math.random() - 0.5) * 0.55;
      slot.vx = Math.cos(a) * speed * 0.6;
      slot.vy = up * speed;
      slot.vz = Math.sin(a) * speed * 0.6;
      slot.life = 0.55 + Math.random() * 0.35;
      slot.max = slot.life;
      slot.r = color.r;
      slot.g = color.g;
      slot.b = color.b;
    }
  }

  stepParticles(dt, gravity = -1) {
    const positions = this.particleGeometry.attributes.position.array;
    const colors = this.particleGeometry.attributes.color.array;
    for (let i = 0; i < this.particleCount; i++) {
      const p = this.particleState[i];
      if (p.life <= 0) {
        positions[i * 3 + 1] = -9999;
        colors[i * 3] = 0;
        colors[i * 3 + 1] = 0;
        colors[i * 3 + 2] = 0;
        continue;
      }
      p.life -= dt;
      p.vy += gravity * 9 * dt;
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

  clearParticles() {
    for (const p of this.particleState) p.life = 0;
    this.stepParticles(0);
  }

  // ---------------------------------------------------------------- camera and frame

  setCamera(position, target, fov = CONFIG.fov) {
    this.camera.position.set(position.x, position.y, position.z);
    this.camera.lookAt(target.x, target.y, target.z);
    if (this.camera.fov !== fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  resize(width, height) {
    this.viewport = { w: width, h: height };
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** A slow pulse so the beam and the core light look alive even in a frozen frame. */
  animate(dt) {
    this.beamPhase += dt;
    const pulse = 0.5 + Math.sin(this.beamPhase * 2.1) * 0.12;
    if (this.beam.visible) {
      this.beam.children[0].material.opacity = 0.20 + pulse * 0.12;
      this.beam.children[1].material.opacity = 0.44 + pulse * 0.22;
      this.beamGlow.material.opacity = 0.34 + pulse * 0.2;
    }
    for (let i = 0; i < this.coreGlow.length; i++) {
      const sprite = this.coreGlow[i];
      if (!sprite.visible) continue;
      const wobble = 0.94 + Math.sin(this.beamPhase * 2.6 + i * 1.7) * 0.1;
      sprite.scale.set(6.2 * wobble, 6.2 * wobble, 1);
    }
  }

  render() {
    this.sky.position.copy(this.camera.position);
    this.stars.forEach((points) => points.position.copy(this.camera.position));
    this.renderer.render(this.scene, this.camera);
  }
}
