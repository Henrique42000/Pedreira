import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseBuildingFloors,
  extractMultiFrontFlags,
  deriveBuildingStyleProfile,
  buildCadastralConfidence,
} from './cadastral_enrichment.js';

test('parseBuildingFloors prefers n_total_pa and validates bounds', () => {
  assert.deepEqual(parseBuildingFloors({ n_total_pa: '3', n_paviment: '1' }), { floors: 3, source: 'n_total_pa' });
  assert.deepEqual(parseBuildingFloors({ n_total_pa: '', n_paviment: '2' }), { floors: 2, source: 'n_paviment' });
  assert.deepEqual(parseBuildingFloors({ n_total_pa: '99' }), { floors: null, source: null });
});

test('extractMultiFrontFlags collects all active fronts on corner lots', () => {
  const res = extractMultiFrontFlags({
    testada_1: 12.4,
    meio_fio_1: 'Sim',
    passeio_1: 'Sim',
    calcada_1: 'Cimentado',
    testada_2: 18.0,
    meio_fio_2: 'Não',
    passeio_2: 'Não',
    calcada_2: 'Sem',
    testada_3: 0,
    meio_fio_3: 'Não Preenchido',
  });
  assert.equal(res.count, 2);
  assert.equal(res.hasAnyCurb, true);
  assert.equal(res.hasAnySidewalk, true);
  assert.equal(res.fronts[1].meioFio, false);
  assert.equal(res.fronts[0].calcada, 'Cimentado');
});

test('deriveBuildingStyleProfile maps typology, floors, conservation, and enclosure', () => {
  const loja = deriveBuildingStyleProfile({
    tipologia: 'Loja',
    uso: 'Comercial',
    pavimentos: 3,
    conservacao: 'Regular',
    padrao: 'Médio',
    demarcFrente: 'Muro',
    tipoCalcada: 'Mosaico',
    implantacao: 'Alinhada',
  });
  assert.equal(loja.isCommercial, true);
  assert.ok(Math.abs(loja.targetHeight - (3.45 + 2 * 2.92)) < 1e-6);
  assert.equal(loja.roofPreference, 'parapet_slab');
  assert.equal(loja.sidewalkMaterial, 'mosaico');
  assert.equal(loja.frontEnclosure, 'muro');

  const barracao = deriveBuildingStyleProfile({
    tipologia: 'Barracão',
    conservacao: 'Ruim',
    padrao: 'Baixo',
    pavimentos: 1,
    demarcFrente: 'Cerca',
  });
  assert.equal(barracao.isLowUtility, true);
  assert.equal(barracao.targetHeight, 2.75);
  assert.equal(barracao.wallFinish, 'brick_or_weathered');
  assert.equal(barracao.frontEnclosure, 'cerca');
});

test('buildCadastralConfidence distinguishes photo-verified, official, CBGE, and heuristic houses', () => {
  assert.equal(buildCadastralConfidence({ isRefHouse: true }).badge, 'Verificado Foto');
  const off = buildCadastralConfidence({
    fonteCadastro: 'edificacoes_230310',
    numeroOficial: '353',
    pavimentos: 3,
    temMeioFioReal: true,
    fotosCount: 0,
  });
  assert.equal(off.badge, 'Cadastro Oficial');
  assert.ok(off.score >= 65 && off.score < 90);

  const cbge = buildCadastralConfidence({
    fonteCadastro: 'cbge_lotes_ajustados',
    numeroOficial: '12',
  });
  assert.equal(cbge.badge, 'Lote CBGE');

  const heur = buildCadastralConfidence({
    fonteCadastro: 'edgv_1000',
    numeroOficial: 'S/N',
  });
  assert.equal(heur.badge, 'Heurística');
});
