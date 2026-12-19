// Tests of the time on each tile.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Heat } from './heat.ts';

test('each player adds time to the tile below, and places outside the map add none', () => {
  const heat = new Heat();
  heat.add({ x: 12, z: 4 }, [{ x: 12, z: 4 }, { x: 20, z: 4 }, { x: -5, z: 4 }, { x: 4, z: 9999 }], 2);
  assert.deepEqual([...heat.levels().slice(0, 3)].map((level) => Math.round(level * 100)), [0, 100, 71]);
});

test('a report has only the time of this player, and starts again after it', () => {
  const heat = new Heat();
  assert.equal(heat.report(), null);
  for (let i = 0; i < 10; i++) heat.add({ x: 12, z: 20 }, [{ x: 100, z: 100 }], 0.3);
  heat.add({ x: 30, z: 20 }, [], 0.2);
  assert.deepEqual(heat.report(), { '1,2': 3 });
  assert.equal(heat.report(), null);
});
