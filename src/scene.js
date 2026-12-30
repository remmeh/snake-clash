import * as THREE from 'three';
import { delta, radius, threatens, POWERS } from './engine.js';

function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  gradient.addColorStop(0, '#ffffffb8');
  gradient.addColorStop(.36, '#ffffff60');
  gradient.addColorStop(1, '#ffffff00');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

export class ArenaView {
  constructor(canvas, labels) {
    this.canvas = canvas;
    this.labels = labels;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#111424');
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1800);
    this.camera.position.set(0, 650, 350);
    this.camera.lookAt(0, 0, 0);
    this.scene.add(new THREE.HemisphereLight('#f0e9ff', '#4c4267', 2));
    const light = new THREE.DirectionalLight('#f9f4ff', 2.2);
    light.position.set(-220, 420, -180);
    this.scene.add(light);

    this.floor = new THREE.GridHelper(4800, 120, '#22263d', '#22263d');
    this.floor.position.y = -.5;
    this.scene.add(this.floor);
    const ball = new THREE.SphereGeometry(1, 12, 8);
    const solid = new THREE.MeshStandardMaterial({ roughness: .5 });
    const ghost = new THREE.MeshStandardMaterial({ roughness: .5, transparent: true, opacity: .38, depthWrite: false });
    this.body = this.batch(ball, solid, 5200);
    this.ghost = this.batch(ball, ghost, 5200);
    this.ghost.renderOrder = 2;
    this.eyes = this.batch(ball, solid, 52);
    this.food = this.batch(ball, new THREE.MeshStandardMaterial({ roughness: .43, emissive: '#cf891b', emissiveIntensity: .46 }), 1800);
    this.crystals = this.batch(new THREE.OctahedronGeometry(1), new THREE.MeshStandardMaterial({ roughness: .35, metalness: .14 }), 48);
    const glow = new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const plane = new THREE.PlaneGeometry(2, 2);
    plane.rotateX(-Math.PI / 2);
    this.halos = this.batch(plane, glow, 3400);
    this.effects = this.batch(ball, new THREE.MeshBasicMaterial({ color: '#ffe286' }), 240);
    this.matrix = new THREE.Object3D();
    this.color = new THREE.Color();
    this.projected = new THREE.Vector3();
    this.nameTags = new Map();
    this.bursts = [];
    this.width = this.height = 0;
    this.batches = [this.body, this.ghost, this.eyes, this.food, this.crystals, this.halos, this.effects];
  }

  batch(geometry, material, capacity) {
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.count = 0;
    mesh.capacity = capacity;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(mesh);
    return mesh;
  }

  instance(batch, x, y, z, scale, color, rotation = 0, height = scale) {
    if (batch.count >= batch.capacity) return;
    const index = batch.count++;
    this.matrix.position.set(x, y, z);
    this.matrix.scale.set(scale, height, scale);
    this.matrix.rotation.set(0, rotation, 0);
    this.matrix.updateMatrix();
    batch.setMatrixAt(index, this.matrix.matrix);
    if (color) batch.setColorAt(index, this.color.set(color));
  }

  resize() {
    const width = this.canvas.clientWidth, height = this.canvas.clientHeight;
    if (!width || !height || (this.width === width && this.height === height)) return;
    this.width = width;
    this.height = height;
    const span = Math.max(475, Math.min(700, height * .9));
    const horizontal = span * width / height;
    this.camera.left = -horizontal / 2;
    this.camera.right = horizontal / 2;
    this.camera.top = span / 2;
    this.camera.bottom = -span / 2;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  label(key, title, x, y, z, color) {
    let node = this.nameTags.get(key);
    if (!node) {
      node = document.createElement('span');
      this.labels.append(node);
      this.nameTags.set(key, node);
    }
    const p = this.projected.set(x, y, z).project(this.camera);
    const sx = (p.x + 1) * .5 * this.width;
    const sy = (1 - p.y) * .5 * this.height;
    node.textContent = title;
    node.style.color = color;
    node.style.transform = `translate(${sx}px,${sy}px) translate(-50%,-100%)`;
    node.hidden = false;
  }

  burst(x, y, time) {
    const particles = Array.from({ length: 30 }, (_, i) => {
      const angle = i / 30 * Math.PI * 2;
      const speed = 42 + Math.random() * 100;
      return { dx: Math.cos(angle) * speed, dy: Math.sin(angle) * speed };
    });
    this.bursts.push({ x, y, time, particles });
  }

  draw(arena, time, menu) {
    this.resize();
    const player = arena.player;
    const halfWidth = this.camera.right + 55;
    const halfHeight = this.camera.top * 1.22 + 70;
    const visible = (x, z, pad = 0) => Math.abs(x) < halfWidth + pad && Math.abs(z) < halfHeight + pad;
    this.floor.position.x = -(player.x % 40);
    this.floor.position.z = -(player.y % 40);
    this.camera.updateMatrixWorld();
    for (const batch of this.batches) batch.count = 0;
    for (const node of this.nameTags.values()) node.hidden = true;

    for (const f of arena.food) {
      const x = delta(f.x, player.x), z = delta(f.y, player.y);
      if (!visible(x, z)) continue;
      const size = f.size * (f.value === 2 ? 1.2 : 1);
      this.instance(this.food, x, size, z, size, f.value === 2 ? '#ffd063' : '#e6b54c');
      if (f.value === 2) this.instance(this.halos, x, .12, z, size * 3, '#77462a');
    }
    for (const [i, item] of arena.pickups.entries()) {
      const x = delta(item.x, player.x), z = delta(item.y, player.y);
      if (!visible(x, z)) continue;
      const power = POWERS[item.kind];
      const lift = 15 + Math.sin(time * 3 + item.phase) * 4;
      this.instance(this.crystals, x, lift, z, 11, power.color, time * 1.8 + item.phase, 14);
      this.instance(this.halos, x, .15, z, 33, power.color);
      if (!menu) this.label(`pickup-${i}`, `${power.symbol} ${power.name}`, x, lift + 18, z, power.color);
    }

    for (const snake of arena.snakes) {
      if (!snake.alive) continue;
      const danger = !snake.player && threatens(snake, player);
      const r = radius(snake);
      const ghosted = snake.power?.kind === 'ghost';
      const batch = ghosted ? this.ghost : this.body;
      const x = delta(snake.x, player.x), z = delta(snake.y, player.y);
      const range = Math.max(2, Math.min(4, Math.floor(r / 5)));
      const haloColor = this.color.set(danger ? '#ff484c' : snake.color)
        .multiplyScalar(ghosted ? .16 : danger ? .65 : .27).getHex();
      for (let i = snake.trail.length - 1; i >= 0; i -= range) {
        const p = snake.trail[i];
        const sx = delta(p.x, player.x), sz = delta(p.y, player.y);
        if (!visible(sx, sz, r)) continue;
        const scale = r * Math.min(.92, .5 + (snake.trail.length - i) / 45);
        this.instance(batch, sx, scale * .72, sz, scale, snake.color);
        if (i % (range * 2) === (snake.trail.length - 1) % (range * 2)) {
          this.instance(this.halos, sx, .16, sz, scale + 12, haloColor);
        }
        if (danger) this.instance(this.body, sx, scale * .42, sz, scale + 2, '#cc3047', 0, scale * .48);
      }
      if (!visible(x, z, r)) continue;
      if (danger) this.instance(this.body, x, r * .42, z, r + 2, '#cc3047', 0, r * .48);
      this.instance(batch, x, r * .82, z, r, snake.color);
      this.instance(this.halos, x, .17, z, r + 14, haloColor);
      if (snake.power?.kind === 'shield' || snake.protected > 0) {
        this.instance(this.halos, x, .18, z, r + 20, snake.power?.kind === 'shield' ? '#5cdfff' : '#62549a');
      }
      const fx = Math.cos(snake.angle), fz = Math.sin(snake.angle);
      if (!ghosted || snake.player) {
        for (const sign of [-1, 1]) {
          const ex = x + r * (fx * .53 - fz * sign * .42);
          const ez = z + r * (fz * .53 + fx * sign * .42);
          this.instance(this.eyes, ex, r * 1.47, ez, r * .31, '#fff6ec');
          this.instance(this.eyes, ex + fx * r * .16, r * 1.68, ez + fz * r * .16, r * .135, '#161329');
        }
      }
      if (!menu) {
        const power = snake.power;
        const effect = power ? ` · ${POWERS[power.kind].symbol} ${Math.ceil(power.remaining)}s` : '';
        const name = snake.player ? 'YOU' : snake.name + (danger ? ' · BIGGER' : '');
        this.label(snake.id, name + effect + (snake.slowed > 0 ? ' · ❄' : ''), x, r * 2 + 8, z, danger ? '#ff8997' : '#ede4ff');
      }
    }
    this.bursts = this.bursts.filter(burst => time - burst.time < .7);
    for (const { x, y, time: start, particles } of this.bursts) {
      const age = time - start;
      for (const { dx, dy } of particles) {
        this.instance(this.effects, delta(x, player.x) + dx * age, 3 + Math.sin(age / .7 * Math.PI) * 24,
          delta(y, player.y) + dy * age, Math.max(.1, 3.8 * (1 - age / .7)));
      }
    }
    for (const batch of this.batches) {
      batch.instanceMatrix.needsUpdate = true;
      if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
    }
    this.renderer.render(this.scene, this.camera);
  }
}
