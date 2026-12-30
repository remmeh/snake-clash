import test from 'node:test';
import assert from 'node:assert/strict';
import { Arena, POWERS, threatens, distance } from '../src/engine.js';

function isolated() {
  const arena = new Arena(() => .5);
  arena.snakes = [arena.player];
  arena.food = [];
  arena.pickups = [];
  arena.player.angle = 0;
  return arena;
}

test('an active effect prevents stacking and expiry enforces a cooldown', () => {
  const arena = isolated();
  for (const kind of Object.keys(POWERS)) {
    arena.player.cooldown = 0;
    assert.equal(arena.activate(arena.player, kind), true);
    assert.equal(arena.activate(arena.player, 'shield'), false);
    arena.player.power.remaining = .01;
    arena.update(.02);
    assert.equal(arena.player.power, null);
    assert.equal(arena.activate(arena.player, 'shield'), false);
  }
});

test('Big Bite flips combat eligibility until it wears off', () => {
  const arena = isolated();
  const rival = arena.makeSnake(0, { x: 1650, y: 1400 }, 100, 0);
  assert.ok(threatens(rival, arena.player));
  arena.activate(arena.player, 'bigBite');
  assert.ok(threatens(arena.player, rival));
  arena.player.power.remaining = .01;
  arena.update(.02);
  assert.ok(threatens(rival, arena.player));
});

test('shield absorbs a lethal contact and queues the break sound', () => {
  const arena = isolated();
  const rival = arena.makeSnake(0, { x: 1305, y: 1300 }, 200, 0);
  arena.snakes.push(rival);
  arena.player.protected = rival.protected = 0;
  arena.activate(arena.player, 'shield');
  arena.update(.016);
  assert.equal(arena.over, false);
  assert.equal(arena.player.power, null);
  assert.ok(arena.player.protected > 0);
  assert.deepEqual(arena.events.map(e => e.type), ['power', 'shieldBreak']);
});

test('Super Dash does not stack with Boost or drain energy', () => {
  const normal = isolated(), powered = isolated();
  const start = { x: normal.player.x, y: normal.player.y };
  normal.update(.04, { angle: 0 });
  powered.activate(powered.player, 'dash');
  powered.update(.04, { boost: true, angle: 0 });
  assert.ok(Math.abs(distance(start, powered.player) / distance(start, normal.player) - 1.6) < .001);
  assert.equal(powered.energy, 1);
});

test('power-ups and positions survive a browser save without replaying audio', () => {
  const original = new Arena(() => .5);
  original.activate(original.player, 'magnet');
  original.update(.02, { angle: 0 });
  const restored = new Arena();
  assert.equal(restored.restore(original.serialize()), true);
  assert.equal(restored.serialize(), original.serialize());
  assert.deepEqual(restored.events, []);
  assert.equal(restored.restore('{"version":1}'), false);
  assert.equal(restored.player.power.kind, 'magnet');
});
