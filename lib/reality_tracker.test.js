import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compassToLocalRotZ,
  isInsideIgrejaQuadrangular,
  isInsideCeiIrmaMariaClara,
  isInsideCrasPedreira,
  isInsideCentroComunitario,
  isInsideEmPedreira,
  isInsideEeBethania,
  isInsidePsfPedreira,
  isInsideIgrejaNsg,
  isInsideCampoPedreira,
  isInsideQuadra213,
  isInsideQuadra184,
  isInsideQuadra194,
  isInsideQuadra214,
  REBUILT_SPORTS_OBJECT_IDS,
  isInsideCustomPublicLandmark,
  PUBLIC_LANDMARK_SPECS,
} from './pedreira_public_landmarks.js';
import {
  buildRealityInventory,
  REALITY_LANDMARK_CATALOG,
} from './reality_tracker.js';

test('compassToLocalRotZ maps cardinal compass headings to exact local (sin, -cos) front vectors', () => {
  const vec = (deg) => {
    const r = compassToLocalRotZ(deg);
    return [
      Math.round(Math.sin(r) * 1000) / 1000 || 0,
      Math.round(-Math.cos(r) * 1000) / 1000 || 0,
    ];
  };
  assert.deepEqual(vec(0), [0, 1]);    // North (+Y)
  assert.deepEqual(vec(90), [1, 0]);   // East (+X)
  assert.deepEqual(vec(180), [0, -1]); // South (-Y)
  assert.deepEqual(vec(270), [-1, 0]); // West (-X)
});

test('footprint bounds helpers match all 13 custom public landmarks and reject distant points', () => {
  assert.equal(isInsideIgrejaQuadrangular(-92.5, -69.5), true);
  assert.equal(isInsideCeiIrmaMariaClara(147.8, -57.0), true);
  assert.equal(isInsideCrasPedreira(-433.6, -245.2), true);
  assert.equal(isInsideCentroComunitario(114.5, 107.0), true);
  assert.equal(isInsideEmPedreira(-5.5, -11.5), true);
  assert.equal(isInsideEeBethania(200.5, 88.5), true);
  assert.equal(isInsidePsfPedreira(-123.6, -109.4), true);
  assert.equal(isInsideIgrejaNsg(-70.0, -179.0), true);
  assert.equal(isInsideCampoPedreira(34.5, 625.9), true);
  assert.equal(isInsideQuadra213(-169.0, -150.2), true);
  assert.equal(isInsideQuadra184(123.7, -428.5), true);
  assert.equal(isInsideQuadra194(-527.9, -161.6), true);
  assert.equal(isInsideQuadra214(10.5, -10.4), true);
  assert.equal(isInsideCustomPublicLandmark(-92.5, -69.5), true);
  assert.equal(isInsideCustomPublicLandmark(-123.6, -109.4), true);
  assert.equal(isInsideCustomPublicLandmark(34.5, 625.9), true);
  assert.equal(isInsideCustomPublicLandmark(50, 50), false);
  assert.equal(REBUILT_SPORTS_OBJECT_IDS.size, 5);
  assert.equal(PUBLIC_LANDMARK_SPECS.length, 13);
});

test('buildRealityInventory aggregates faithful vs generic landmarks and houses accurately', () => {
  const mockCatalog = {
    streets: [
      {
        key: 'TRAVESSA PARDAL',
        rua: 'Travessa Pardal',
        items: [
          { id: 'h1', numeroOficial: '39', defaultStatus: 'fiel', fotosCount: 4, confiancaScore: 95 },
          { id: 'h2', numeroOficial: '41', defaultStatus: 'pendente', fotosCount: 0, confiancaScore: 70 },
          { id: 'h3', numeroOficial: '43', defaultStatus: 'pendente', fotosCount: 2, confiancaScore: 80 },
        ],
      },
      {
        key: 'RUA PINTASSILGO',
        rua: 'Rua Pintassilgo',
        items: [
          { id: 'h4', numeroOficial: '10', defaultStatus: 'pendente', fotosCount: 0, confiancaScore: 60 },
        ],
      },
    ],
  };

  const inv = buildRealityInventory({
    catalog: mockCatalog,
    reviewStore: { h2: { status: 'revisao' } },
  });

  const expectedFielLm = REALITY_LANDMARK_CATALOG.filter((l) => l.status === 'fiel').length;
  const expectedGenLm = REALITY_LANDMARK_CATALOG.length - expectedFielLm;
  assert.equal(expectedFielLm, 16);
  assert.equal(expectedGenLm, 0);
  assert.equal(inv.summary.landmarksFiel, 16);
  assert.equal(inv.summary.landmarksGenerico, 0);
  assert.equal(inv.summary.pctLandmarksFiel, 100);
  assert.equal(inv.summary.housesTotal, 4);
  assert.equal(inv.summary.housesFiel, 1);
  assert.equal(inv.summary.housesGenerico, 3);
  assert.equal(inv.summary.housesRevisao, 1);
  assert.equal(inv.genericHousesPriority[0].id, 'h3');
});
