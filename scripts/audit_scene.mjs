import fs from 'node:fs';
import path from 'node:path';
import { summarizePoleClassification, classifyGeoportalPole } from '../lib/pole_classifier.js';

const root = process.cwd();
const liveDir = path.join(root, 'Modelo3D-Pedreira', 'saida', 'referencias_satelite', 'geoportal_live');
const manifestPath = path.join(liveDir, 'manifest.json');

if (!fs.existsSync(manifestPath)) {
  console.error('manifest.json not found:', manifestPath);
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const camadas = Array.isArray(manifest.camadas) ? manifest.camadas : [];

let okCount = 0;
let missing = [];
let invalidJson = [];
let totalFeatures = 0;

for (const c of camadas) {
  const fpath = path.join(liveDir, c.arquivo);
  if (!fs.existsSync(fpath)) {
    missing.push(c.arquivo);
    continue;
  }
  try {
    const raw = fs.readFileSync(fpath, 'utf8');
    const gj = JSON.parse(raw);
    const n = Array.isArray(gj.features) ? gj.features.length : 0;
    totalFeatures += n;
    okCount++;
  } catch {
    invalidJson.push(c.arquivo);
  }
}

console.log(`Geoportal Live Audit (${manifest.data_consulta || 'sem data'})`);
console.log(`  Camadas OK: ${okCount}/${camadas.length} | Feições totais: ${totalFeatures}`);
if (missing.length) console.log(`  Ausentes (${missing.length}):`, missing.join(', '));
if (invalidJson.length) console.log(`  JSON inválido (${invalidJson.length}):`, invalidJson.join(', '));

const polesPath = path.join(liveDir, 'edgv_1000_poste_ponto.geojson');
if (fs.existsSync(polesPath)) {
  const polesGj = JSON.parse(fs.readFileSync(polesPath, 'utf8'));
  const poles = (polesGj.features || []).filter((f) => f?.geometry?.type === 'Point');
  const classified = poles.map((f, i) =>
    classifyGeoportalPole({
      id: f.properties?.OBJECTID ?? i,
      x: f.geometry.coordinates[0],
      y: f.geometry.coordinates[1],
      rawProps: f.properties || {},
    })
  );
  const summary = summarizePoleClassification(classified);
  console.log(`  Postes 1:1000: ${poles.length} pontos | resumo:`, JSON.stringify(summary));
}

const treesPath = path.join(liveDir, 'edgv_1000_arvore_isolada_ponto.geojson');
if (fs.existsSync(treesPath)) {
  const treesGj = JSON.parse(fs.readFileSync(treesPath, 'utf8'));
  const trees = (treesGj.features || []).filter((f) => f?.geometry?.type === 'Point');
  console.log(`  Árvores 1:1000: ${trees.length} pontos`);
}

if (missing.length || invalidJson.length) {
  process.exit(1);
}
