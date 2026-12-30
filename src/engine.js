export const WORLD = 2600;
export const wrap = n => ((n % WORLD) + WORLD) % WORLD;
export function delta(a, b) {
  const d = a - b;
  return d >= WORLD / 2 ? d - WORLD : d < -WORLD / 2 ? d + WORLD : d;
}
export const distanceSquared = (a, b) => delta(a.x, b.x) ** 2 + delta(a.y, b.y) ** 2;
export const distance = (a, b) => Math.sqrt(distanceSquared(a, b));
export const mass = snake => snake.mass * (snake.power?.kind === 'bigBite' ? 2 : 1);
export const radius = snake => (9 + Math.sqrt(snake.mass) * .48) * (snake.power?.kind === 'bigBite' ? Math.SQRT2 : 1);
export const threatens = (a, b) => mass(a) > mass(b) * 1.08;
export const COLORS = [
  ['Lavender', '#ad8aff'], ['Mint', '#68e0aa'], ['Coral', '#ff778c'],
  ['Sky', '#65c9ff'], ['Gold', '#ffcb62'], ['Lime', '#beea67']
];
export const POWERS = {
  ghost: { name: 'Ghost', symbol: '◈', color: '#c8aaff', duration: 6, detail: 'Hide from rivals. Collisions still count.' },
  dash: { name: 'Super Dash', symbol: 'ϟ', color: '#ffc870', duration: 5, detail: 'Move 60% faster without draining boost.' },
  bigBite: { name: 'Big Bite', symbol: '↑', color: '#ff8b9e', duration: 5, detail: 'Double your combat mass. Keep any growth you earn.' },
  magnet: { name: 'Snack Magnet', symbol: '∪', color: '#ff9c77', duration: 8, detail: 'Pull nearby yellow balls toward you.' },
  shield: { name: 'Bubble Shield', symbol: '⬡', color: '#72e6ff', duration: 10, detail: 'Survive one hit and get a moment to escape.' },
  quickTurn: { name: 'Quick Turn', symbol: '↶', color: '#9bf0ab', duration: 7, detail: 'Turn twice as sharply.' },
  appetite: { name: 'Golden Appetite', symbol: '✦', color: '#ffdb67', duration: 6, detail: 'Get 50% more growth from yellow balls.' },
  chill: { name: 'Chill Burst', symbol: '❄', color: '#82c8ff', duration: 3, detail: 'Slow nearby rivals by 25% for three seconds.' }
};

const names = ['Noodle', 'Pickle', 'Ziggy', 'Mochi', 'Squiggle', 'Basil', 'Peaches', 'Wiggles', 'Sprout', 'Bean', 'Olive', 'Bubbles'];
const commonPowers = Object.keys(POWERS).filter(kind => kind !== 'bigBite');
const heading = (from, to) => Math.atan2(delta(to.y, from.y), delta(to.x, from.x));
const point = (x, y) => ({ x: wrap(x), y: wrap(y) });

export class Arena {
  constructor(random = Math.random) {
    this.random = random;
    this.reset();
  }

  rand(min, max) { return min + this.random() * (max - min); }

  foodAt(x, y, value = 1) {
    return { ...point(x, y), value, size: this.rand(2.5, 4.5) };
  }

  randomPoint() { return point(this.rand(0, WORLD), this.rand(0, WORLD)); }

  makeSnake(index, position = this.randomPoint(), size = this.rand(28, 180), angle = this.rand(-Math.PI, Math.PI)) {
    const player = index < 0;
    return {
      ...position, id: player ? 'you' : `bot-${index}`, player, name: player ? 'You' : names[index],
      mass: size, color: COLORS[player ? 0 : (index + 1) % COLORS.length][1],
      angle, target: angle, alive: true, protected: 2, wander: 0, power: null, cooldown: 0, slowed: 0,
      trail: Array.from({ length: Math.floor(30 + size * .65) }, (_, i) =>
        point(position.x - Math.cos(angle) * i * 3, position.y - Math.sin(angle) * i * 3))
    };
  }

  reset() {
    this.time = this.score = this.eaten = 0;
    this.energy = 1;
    this.over = false;
    this.events = [];
    this.respawns = [];
    this.nextPowerSpawn = 12;
    this.player = this.makeSnake(-1, { x: 1300, y: 1300 }, 70, -.35);
    this.snakes = [this.player, ...names.map((_, index) => this.makeSnake(index))];
    this.snakes[1] = this.makeSnake(0, { x: 1450, y: 1150 }, 32, 2.4);
    this.snakes[2] = this.makeSnake(1, { x: 1130, y: 1410 }, 42, -.6);
    this.snakes[3] = this.makeSnake(2, { x: 1620, y: 1490 }, 105, 2.4);
    this.food = Array.from({ length: 650 }, () => this.randomFood());
    this.pickups = Array.from({ length: 6 }, () => this.makePickup());
    Object.assign(this.pickups[0], { x: 1480, y: 1280 });
  }

  randomFood() {
    const { x, y } = this.randomPoint();
    return this.foodAt(x, y);
  }

  makePickup() {
    const kind = this.random() < 1 / 29 ? 'bigBite' : commonPowers[Math.floor(this.rand(0, commonPowers.length))];
    return { ...this.randomPoint(), kind, lifetime: 45, phase: this.rand(0, 2 * Math.PI) };
  }

  activate(snake, kind) {
    if (!snake.alive || snake.power || snake.cooldown > 0) return false;
    snake.power = { kind, remaining: POWERS[kind].duration };
    if (kind === 'chill') {
      for (const other of this.snakes) {
        if (other !== snake && other.alive && distanceSquared(snake, other) < 260 ** 2) other.slowed = 3;
      }
    }
    for (const other of this.snakes) other.wander = 0;
    if (snake.player) this.events.push({ type: 'power', kind });
    return true;
  }

  eatSnake(winner, loser) {
    if (!loser.alive) return;
    if (loser.power?.kind === 'shield') {
      loser.power = null;
      loser.protected = 1.5;
      loser.cooldown = 4;
      if (loser.player) this.events.push({ type: 'shieldBreak' });
      return;
    }
    loser.alive = false;
    const count = Math.min(140, Math.floor(loser.mass * .6) + 20);
    for (let i = 0; i < count; i++) {
      const spot = loser.trail[Math.floor(this.rand(0, loser.trail.length))] ?? loser;
      this.food.push(this.foodAt(spot.x + this.rand(-30, 30), spot.y + this.rand(-30, 30), 2));
    }
    winner.mass += 5;
    if (winner.player) {
      this.eaten++;
      this.score += 50;
      this.events.push({ type: 'eat', x: loser.x, y: loser.y, name: loser.name, count });
    }
    if (loser.player) {
      this.over = true;
      this.events.push({ type: 'over' });
    } else {
      this.respawns.push({ index: Number(loser.id.slice(4)), at: this.time + 3 });
    }
  }

  chooseTarget(snake) {
    let threat, prey;
    let threatDistance = 300 ** 2, preyDistance = 300 ** 2;
    for (const other of this.snakes) {
      if (!other.alive || other === snake || other.power?.kind === 'ghost') continue;
      const d = distanceSquared(snake, other);
      if (d < threatDistance && mass(other) > mass(snake) * 1.12) {
        threat = other;
        threatDistance = d;
      }
      if (d < preyDistance && mass(snake) > mass(other) * 1.12) {
        prey = other;
        preyDistance = d;
      }
    }
    if (threat) return heading(threat, snake);
    if (prey) return heading(snake, prey);

    let closest, best = 320 ** 2;
    if (!snake.power && snake.cooldown <= 0) {
      for (const pickup of this.pickups) {
        const d = distanceSquared(snake, pickup);
        if (d < best) { closest = pickup; best = d; }
      }
    }
    if (closest) return heading(snake, closest);
    for (let i = 0; i < this.food.length; i += 4) {
      const d = distanceSquared(snake, this.food[i]);
      if (d < best) { closest = this.food[i]; best = d; }
    }
    return closest ? heading(snake, closest) : snake.angle + this.rand(-1, 1);
  }

  update(dt, input = {}) {
    if (this.over) return;
    dt = Math.max(0, Math.min(dt, .04));
    this.time += dt;
    for (const snake of this.snakes) {
      snake.protected = Math.max(0, snake.protected - dt);
      snake.slowed = Math.max(0, snake.slowed - dt);
      snake.cooldown = Math.max(0, snake.cooldown - dt);
      if (snake.power) {
        snake.power.remaining -= dt;
        if (snake.power.remaining <= 0) {
          snake.power = null;
          snake.cooldown = 4;
        }
      }
    }
    for (const pickup of this.pickups) {
      pickup.lifetime -= dt;
      pickup.x = wrap(pickup.x + Math.cos(this.time * .35 + pickup.phase) * 7 * dt);
      pickup.y = wrap(pickup.y + Math.sin(this.time * .3 + pickup.phase) * 7 * dt);
    }
    this.pickups = this.pickups.filter(pickup => pickup.lifetime > 0);
    if (this.time >= this.nextPowerSpawn) {
      if (this.pickups.length < 6) this.pickups.push(this.makePickup());
      this.nextPowerSpawn = this.time + 12;
    }

    const boosting = input.boost && this.energy > .03 && this.player.power?.kind !== 'dash';
    this.energy = Math.max(0, Math.min(1, this.energy + dt * (boosting ? -.24 : .14)));
    this.player.target = input.angle ?? this.player.target;
    for (const snake of this.snakes) {
      if (!snake.alive) continue;
      snake.wander -= dt;
      if (!snake.player && snake.wander <= 0) {
        snake.wander = this.rand(.4, 1.3);
        snake.target = this.chooseTarget(snake);
      }
      const turn = Math.atan2(Math.sin(snake.target - snake.angle), Math.cos(snake.target - snake.angle));
      const turnLimit = dt * (snake.power?.kind === 'quickTurn' ? 6.2 : 3.1);
      snake.angle += Math.max(-turnLimit, Math.min(turnLimit, turn));
      const speedMultiplier = snake.power?.kind === 'dash' ? 1.6 : snake.player && boosting ? 1.85 : 1;
      const speed = (snake.player ? 110 : 78) * speedMultiplier * (snake.slowed > 0 ? .75 : 1);
      snake.x = wrap(snake.x + Math.cos(snake.angle) * speed * dt);
      snake.y = wrap(snake.y + Math.sin(snake.angle) * speed * dt);
      if (distanceSquared(snake, snake.trail[0]) >= 9) {
        snake.trail.unshift({ x: snake.x, y: snake.y });
        snake.trail.length = Math.min(snake.trail.length, 1200, Math.floor(30 + snake.mass * .65));
      }
      if (!snake.power && snake.cooldown <= 0) {
        const pickup = this.pickups.findIndex(item => distanceSquared(snake, item) < (radius(snake) + 16) ** 2);
        if (pickup >= 0 && this.activate(snake, this.pickups[pickup].kind)) this.pickups.splice(pickup, 1);
      }
      if (snake.power?.kind === 'magnet') {
        for (const food of this.food) {
          const d = distanceSquared(snake, food);
          if (d <= 0 || d >= 150 ** 2) continue;
          const step = Math.min(1, dt * 180 / Math.sqrt(d));
          food.x = wrap(food.x + delta(snake.x, food.x) * step);
          food.y = wrap(food.y + delta(snake.y, food.y) * step);
        }
      }
      let reach = (radius(snake) + 5) ** 2;
      for (let i = this.food.length - 1; i >= 0; i--) {
        const food = this.food[i];
        if (distanceSquared(snake, food) >= reach) continue;
        this.food.splice(i, 1);
        snake.mass += food.value * .55 * (snake.power?.kind === 'appetite' ? 1.5 : 1);
        reach = (radius(snake) + 5) ** 2;
        if (snake.player) {
          this.score += food.value * 2;
          input.onFood?.();
        }
      }
    }
    for (let i = 0; i < this.snakes.length && !this.over; i++) {
      for (let j = i + 1; j < this.snakes.length && !this.over; j++) {
        const a = this.snakes[i], b = this.snakes[j];
        if (!a.alive || !b.alive || a.protected > 0 || b.protected > 0) continue;
        const [big, small] = mass(a) > mass(b) ? [a, b] : [b, a];
        if (!threatens(big, small)) continue;
        const reach = (radius(big) + radius(small)) ** 2;
        if (distanceSquared(big, small) < reach || this.hitsTrail(big, small, reach) || this.hitsTrail(small, big, reach)) {
          this.eatSnake(big, small);
        }
      }
    }
    this.respawns = this.respawns.filter(({ index, at }) => {
      if (at > this.time) return true;
      let spawn = this.randomPoint();
      if (distanceSquared(spawn, this.player) < 500 ** 2) spawn = point(this.player.x + 900, this.player.y + 900);
      this.snakes[index + 1] = this.makeSnake(index, spawn);
      return false;
    });
    while (this.food.length < 650) this.food.push(this.randomFood());
    if (this.food.length > 1800) this.food.splice(0, this.food.length - 1800);
  }

  hitsTrail(head, body, reach) {
    for (let i = 0; i < body.trail.length; i += 4) {
      if (distanceSquared(head, body.trail[i]) < reach) return true;
    }
    return false;
  }

  serialize() {
    const { snakes, food, pickups, respawns, time, score, eaten, energy, nextPowerSpawn } = this;
    return JSON.stringify({ version: 1, snakes, food, pickups, respawns, time, score, eaten, energy, nextPowerSpawn });
  }

  restore(data) {
    try {
      const saved = JSON.parse(data);
      if (!validSave(saved)) return false;
      const { snakes, food, pickups, respawns, time, score, eaten, energy, nextPowerSpawn } = saved;
      Object.assign(this, { snakes, food, pickups, respawns, time, score, eaten, energy, nextPowerSpawn });
      this.player = this.snakes[0];
      this.events = [];
      this.over = false;
      return true;
    } catch {
      return false;
    }
  }
}

function validSave(saved) {
  const finite = Number.isFinite;
  const coordinate = n => finite(n) && n >= 0 && n < WORLD;
  const position = p => p && coordinate(p.x) && coordinate(p.y);
  return saved?.version === 1 &&
    [saved.time, saved.score, saved.eaten, saved.energy, saved.nextPowerSpawn].every(n => finite(n) && n >= 0) &&
    saved.energy <= 1 && Array.isArray(saved.snakes) && saved.snakes.length === 13 && saved.snakes[0]?.alive === true &&
    saved.snakes.every((s, i) => position(s) && s.id === (i === 0 ? 'you' : `bot-${i - 1}`) && s.player === (i === 0) &&
      typeof s.name === 'string' && /^#[0-9a-f]{6}$/i.test(s.color) && typeof s.alive === 'boolean' &&
      [s.mass, s.angle, s.target, s.protected, s.wander, s.cooldown, s.slowed].every(finite) && s.mass > 0 &&
      Array.isArray(s.trail) && s.trail.length > 0 && s.trail.length <= 1200 && s.trail.every(position) &&
      (s.power === null || (s.power && Object.hasOwn(POWERS, s.power.kind) && finite(s.power.remaining) && s.power.remaining > 0))) &&
    Array.isArray(saved.food) && saved.food.length <= 1800 &&
    saved.food.every(f => position(f) && [1, 2].includes(f.value) && finite(f.size) && f.size > 0) &&
    Array.isArray(saved.pickups) && saved.pickups.length <= 6 &&
    saved.pickups.every(p => position(p) && Object.hasOwn(POWERS, p.kind) && finite(p.phase) && finite(p.lifetime)) &&
    Array.isArray(saved.respawns) && saved.respawns.length <= 12 &&
    saved.respawns.every(r => r && Number.isInteger(r.index) && r.index >= 0 && r.index < 12 && finite(r.at));
}
