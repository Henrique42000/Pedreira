// Harness offline da física do kart.
//
// Extrai do próprio saida/visualizador.html o bloco entre
// "// ── FÍSICA DO KART" e "function updateDrive" (KART, COLISOR, contatoKart,
// classeImpacto, passoKart, simularKart e o gancho window.kartTeste) e roda os
// cenários C-01..C-07 sobre uma parede reta sintética com chão plano. Assim o
// ajuste é de milissegundos e com o MESMO código que roda no navegador — só o
// cenário muda (parede + superfície), não a física.
//
//   node testes/harness_kart_node.mjs                    # tabela C-01..C-07
//   node testes/harness_kart_node.mjs 10 12 0.35 --traco # histórico passo a passo

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const html = fs.readFileSync(path.join(raiz, 'saida', 'visualizador.html'), 'utf8');

const ini = html.indexOf('// ── FÍSICA DO KART');
const fim = html.indexOf('function updateDrive');
if (ini < 0 || fim < 0 || fim <= ini) throw new Error('marcadores da física não encontrados no HTML');
const codigo = html.slice(ini, fim);

// ── Stub do mínimo de THREE usado pelo bloco ─────────────────────────────────
class Vec3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  crossVectors(a, b) {
    return this.set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
  }
  normalize() {
    const n = Math.hypot(this.x, this.y, this.z) || 1;
    this.x /= n; this.y /= n; this.z /= n;
    return this;
  }
}
const THREE = { MathUtils: { clamp: (v, a, b) => Math.min(b, Math.max(a, v)) }, Vector3: Vec3 };

const car = { position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } } };
const carState = { vx: 0, vz: 0, omega: 0, heading: 0, steering: 0, naPista: true, ultimaVelocidade: 0 };
const janela = {};

// Parede reta sintética: linha do meio-fio em z = 0, pista no semi-plano z < 0.
const pontos = [];
for (let x = -60; x <= 60; x += 1) pontos.push([x, 0]);
const doc = { altura_m: 0.14, segmentos: [{ via: 'sintética', lado: 'harness', pontos }] };

function surfaceUnderCar(x, z) {
  return { y: 0, naPista: z < 0 };
}

const mundo = new Function('THREE', 'window', 'car', 'carState', 'frontVec', 'rightVec',
  'upWorld', 'surfaceUnderCar',
  codigo + '\nreturn { passoKart, simularKart, construirColisores, KART, COLISOR, ESTATISTICAS, kartTeste: window.kartTeste };'
)(THREE, janela, car, carState, new Vec3(), new Vec3(), new Vec3(0, 1, 0), surfaceUnderCar);

mundo.construirColisores(doc);
if (!mundo.COLISOR.pronto) throw new Error('colisores não montados');
// O gancho window.kartTeste vem extraído do HTML junto com a física: o cenário
// roda com o mesmo código do navegador, só mudam o chão e a parede.
const K = mundo.kartTeste;

const parede = K.paredeLonga(12);
if (!parede) throw new Error('paredeLonga não aceitou a parede sintética');

const cenarios = new Function(fs.readFileSync(path.join(raiz, 'testes', 'cenarios_colisao_kart.js'), 'utf8')
  + '\nreturn montarCenarios;')()(K, parede);

if (process.argv.includes('--traco')) {
  const pos = process.argv.slice(2).filter(a => !a.startsWith('--'));
  const alpha = Number(pos[0] ?? 10);
  const v = Number(pos[1] ?? 12);
  const gap = Number(pos[2] ?? 0.35);
  const RAD = Math.PI / 180;
  const dx = parede.tangenteX * Math.cos(alpha * RAD) - parede.normalX * Math.sin(alpha * RAD);
  const dz = parede.tangenteZ * Math.cos(alpha * RAD) - parede.normalZ * Math.sin(alpha * RAD);
  const n = Math.hypot(dx, dz);
  K.montar(parede.x + parede.normalX * (0.81 + gap), parede.z + parede.normalZ * (0.81 + gap),
           Math.atan2(-dx / n, -dz / n), v);
  const r = K.rodar(2.0, { frente: false, re: false, turbo: false, esterco: 0 }, 1);
  for (const s of r.historico) {
    const head = (s.heading / RAD).toFixed(1).padStart(7);
    console.log(`t=${s.t.toFixed(3).padStart(6)} v=${String(s.v).padStart(6)} ` +
                `contatos=${String(s.contatos).padStart(4)} heading=${head}°`);
  }
} else {
  const linhas = cenarios.todos();
  console.log(`parede sintética: ${parede.comprimento} m, desvio ${parede.desvio} m, ` +
              `normal (${parede.normalX}, ${parede.normalZ})\n`);
  for (const m of linhas) {
    const { id, cenario, ok, ...dados } = m;
    console.log(`${ok ? 'APROVADO  ' : 'REPROVADO '} ${id}  ${cenario}`);
    console.log(`            ${JSON.stringify(dados)}`);
  }
  const reprovados = linhas.filter(m => !m.ok).length;
  console.log(`\n${linhas.length - reprovados}/${linhas.length} aprovados.`);
  process.exitCode = reprovados ? 1 : 0;
}
