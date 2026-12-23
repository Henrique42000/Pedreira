import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TREE_SPECIES,
  pickTreeArchetype,
  computeBranchedLimbSpecs,
  computeLeafCardPlacements,
} from './foliage_archetypes.js';

test('pickTreeArchetype is deterministic and respects feature flags', () => {
  const a = pickTreeArchetype(42);
  const b = pickTreeArchetype(42);
  assert.deepEqual(a, b);
  assert.ok(TREE_SPECIES[a.species]);
  assert.ok(a.scale > 0.5 && a.scale < 2.0);

  for (let i = 0; i < 60; i++) {
    const p = pickTreeArchetype(i, { allowPalm: false, allowBlossom: false, allowShrub: false });
    assert.ok(p.species === 'sombra' || p.species === 'amendoeira');
  }
});

test('computeBranchedLimbSpecs builds grounded primary and secondary limbs', () => {
  const limbs = computeBranchedLimbSpecs('sombra', 7);
  assert.ok(limbs.length >= 4);
  assert.ok(limbs.some((l) => l.level === 2));
  for (const lb of limbs) {
    assert.ok(lb.len > 0.5);
    assert.ok(lb.tipZ > lb.startZ * 0.8);
    assert.ok(lb.rBottom > lb.rTop);
  }
  assert.equal(computeBranchedLimbSpecs('palmeira', 3).length, 0);
});

test('computeLeafCardPlacements produces layered canopy cards for every species', () => {
  for (const sp of Object.keys(TREE_SPECIES)) {
    const cards = computeLeafCardPlacements(sp, 19);
    assert.ok(cards.length >= 7, `${sp} must have >= 7 cards`);
    for (const c of cards) {
      assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y) && Number.isFinite(c.z));
      assert.ok(c.w > 0.4 && c.h > 0.4);
    }
  }
});
