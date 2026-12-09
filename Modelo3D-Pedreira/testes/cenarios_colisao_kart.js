// Cenários de aceite C-01..C-07 da ESPECIFICACAO_PISTA_CORRIDA.md.
//
// O corpo é a função pura montarCenarios(K, p): K é o gancho de teste do
// visualizador (window.kartTeste) e p é a parede achada por K.paredeLonga().
// Roda no navegador (instalado no bloco do fim do arquivo) e no Node pelo
// harness testes/harness_kart_node.mjs, que extrai a física do HTML. Assim os
// números do navegador e os do ajuste offline vêm do mesmo cenário.
//
// No navegador:
//   .venv/Scripts/python.exe -m http.server 8765      (pasta do projeto)
//   http://localhost:8765/saida/visualizador.html  ->  tecla V, depois W
//   await (await fetch('/testes/cenarios_colisao_kart.js')).text().then(eval)
//   console.table(window.cenariosColisao.todos())
//
// Cada cenário é determinístico: monta o kart encostado na parede e roda a
// física em subpassos fixos, sem teclado.

function montarCenarios(K, p) {
  const RAD = Math.PI / 180;
  const KA = K.dimensoes ? K.dimensoes() : { meiaLargura: 0.81, meiaLongitud: 1.05 };
  const AMOSTRA = 4;               // subpassos por amostra => 30 ms
  const ENTRADA = { frente: false, re: false, turbo: false, esterco: 0 };
  const MAX = 25;                  // nº de repetições do teste de fps

  // Meia-extensão da caixa do kart na direção da normal do meio-fio: é a
  // distância do centro até o primeiro toque, e depende do ângulo (a 90° bate o
  // parachoques, a 5° bate o canto da frente). `gap` é a folga a partir daí.
  function clearance(alphaRad) {
    return KA.meiaLargura * Math.cos(alphaRad) + KA.meiaLongitud * Math.abs(Math.sin(alphaRad));
  }

  // Monta o cenário: `alphaDeg` é o angulo de aproximação (0 = paralelo ao
  // meio-fio, 90 = de frente) e `gap` a folga entre a carroceria e a linha.
  // Devolve o ponto montado, que a referência de arrasto reutiliza.
  function montar(alphaDeg, v, gap) {
    const a = alphaDeg * RAD;
    const d = clearance(a) + gap;
    const dx = p.tangenteX * Math.cos(a) - p.normalX * Math.sin(a);
    const dz = p.tangenteZ * Math.cos(a) - p.normalZ * Math.sin(a);
    const n = Math.hypot(dx, dz);
    const x = p.x + p.normalX * d, z = p.z + p.normalZ * d;
    K.montar(x, z, Math.atan2(-dx / n, -dz / n), v);
    return { x, z };
  }

  // Referência de arrasto: o mesmo kart, no mesmo ponto e com a mesma velocidade,
  // rodando PARALELO ao meio-fio. Dá a velocidade que restaria no mesmo tempo só
  // com rolagem/arrasto do ar, sem encostar em nada — espelhar o rumo (sair da
  // parede em diagonal) fazia a referência bater no meio-fio do outro lado da via
  // e sobrava a retenção.
  function montarReferencia(m, v) {
    K.montar(m.x, m.z, Math.atan2(-p.tangenteX, -p.tangenteZ), v);
  }

  // Ângulo de aproximação da parede (positivo = fechando sobre o meio-fio),
  // lido do rumo do kart. É a única grandeza de guinada que não depende se a
  // polilinha da rua curva para a esquerda ou para a direita.
  function anguloDeAproximacao(heading) {
    const dx = -Math.sin(heading), dz = -Math.cos(heading);
    const paraDentro = -(dx * p.normalX + dz * p.normalZ);
    const aoLongo = dx * p.tangenteX + dz * p.tangenteZ;
    return Math.atan2(paraDentro, Math.abs(aoLongo)) / RAD;
  }

  // Distância perpendicular assinada até a linha: >0 = lado da pista.
  function distanciaLinha() {
    const e = K.estado();
    const proj = (e.x - p.x) * p.normalX + (e.z - p.z) * p.normalZ;
    return Math.abs(proj) * Math.sign(proj);
  }

  function analisar(m, v, com) {
    const his = com.historico;
    let k = -1;
    for (let i = 1; i < his.length; i++) if (his[i].contatos > his[i - 1].contatos) { k = i; break; }
    if (k < 0) return { contato: false, vInicial: his[0].v, vFinal: his[his.length - 1].v };
    const antes = his[k - 1].v;
    const j = Math.min(his.length - 1, k + Math.round(0.3 / (AMOSTRA / 120)));
    const depois = his[j].v;
    const lado = +distanciaLinha().toFixed(3);
    let vMinima = Infinity;
    for (const s of his) vMinima = Math.min(vMinima, s.v);
    // Referência de arrasto no mesmo instante j (ver montarReferencia).
    montarReferencia(m, v);
    const sem = K.rodar(his[j].t + AMOSTRA / 120, ENTRADA);
    const vSem = sem.estado.v;
    const alphaAntes = anguloDeAproximacao(his[k - 1].heading);
    const alphaDepois = anguloDeAproximacao(his[j].heading);
    return {
      contato: true, tContato: his[k].t, vAntes: +antes.toFixed(3), vDepois: depois,
      // Retenção contra a corrida paralela sem contato: separa o impacto do
      // arrasto de roda livre, que na janela de 0,3 s vale 1,5% a 12 m/s e 9% a 2 m/s.
      retencao: +(depois / vSem).toFixed(3),
      retencaoBruta: +(depois / antes).toFixed(3),
      arrasto: +(1 - vSem / antes).toFixed(3),
      alphaAntes: +alphaAntes.toFixed(2), alphaDepois: +alphaDepois.toFixed(2),
      guinadaParaForaGraus: +(alphaAntes - alphaDepois).toFixed(2),
      vMinima: +vMinima.toFixed(3),
      penetracaoMax: +com.estatisticas.penetracaoMax.toFixed(4),
      contatos: com.estatisticas.contatos,
      paradas: com.estatisticas.paradasIndevidas,
      ladoDaLinha: lado,
    };
  }

  function comReferencia(alphaDeg, v, gap, segundos, entrada) {
    const m = montar(alphaDeg, v, gap);
    return analisar(m, v, K.rodar(segundos, entrada || ENTRADA, AMOSTRA));
  }

  // Roda até o carro encostar e parar, medindo a distância percorrida DESDE o
  // primeiro contato (é o "para em <= 1,5 m" da tabela C-04).
  function ateParar(alphaDeg, v, gap, segundos) {
    montar(alphaDeg, v, gap);
    const vInicial = K.estado().v;
    let percorrido = 0, desdeContato = null, paradoEm = null, contatosAntes = 0;
    for (let i = 0; i < Math.round(segundos * 120); i++) {
      const antes = K.estado();
      K.rodar(1 / 120, ENTRADA);
      const depois = K.estado();
      const passo = Math.hypot(depois.x - antes.x, depois.z - antes.z);
      const st = K.estatisticas();
      if (desdeContato === null && st.contatos > contatosAntes) desdeContato = 0;
      contatosAntes = st.contatos;
      if (desdeContato !== null) desdeContato += passo;
      percorrido += passo;
      if (paradoEm === null && depois.v < 0.5) paradoEm = desdeContato;
      if (depois.v < 0.05) break;
    }
    const f = K.estado();
    return { contato: K.estatisticas().contatos > 0, vInicial, vFinal: +f.v.toFixed(3),
             paradoEmMetros: paradoEm === null ? null : +paradoEm.toFixed(2),
             percorridoAteParar: +percorrido.toFixed(2),
             penetracaoMax: +K.estatisticas().penetracaoMax.toFixed(4),
             ladoDaLinha: +distanciaLinha().toFixed(3), naPista: f.naPista };
  }

  function mesmaCoisaAEspiar(fps, repeticoes) {
    const s = [];
    for (let i = 0; i < repeticoes; i++) {
      montar(15, 11, 0.35);
      for (let j = 0; j < Math.round(1.2 * fps); j++) K.quadro(1 / fps, ENTRADA);
      const e = K.estado(), st = K.estatisticas();
      s.push({ x: +e.x.toFixed(3), z: +e.z.toFixed(3), v: +e.v.toFixed(3),
               pen: +st.penetracaoMax.toFixed(4) });
    }
    return s;
  }

  const testes = {
    'C-01': () => comReferencia(10, 12, 0.35, 2.0),
    'C-02': () => comReferencia(20, 10, 0.35, 2.0),
    'C-03': () => comReferencia(45, 8, 0.35, 2.0),
    'C-04': () => ateParar(90, 5, 0.35, 3),
    'C-05': () => comReferencia(4, 2, 0.05, 2.0),
    'C-06': () => {
      const a = mesmaCoisaAEspiar(60, MAX), b = mesmaCoisaAEspiar(15, MAX);
      const par = a.map((v, i) => Math.hypot(v.x - b[i].x, v.z - b[i].z));
      return { repeticoes: MAX,
               desvio60vs15: +Math.max(...par).toFixed(3),
               espalhamento60: +(Math.max(...a.map(v => v.x)) - Math.min(...a.map(v => v.x))).toFixed(3),
               penetracaoMax: Math.max(...a.concat(b).map(v => v.pen)) };
    },
    'C-07': () => {
      montar(0, 8, 0.02);
      const r = K.rodar(1.5, { frente: true, re: false, turbo: false, esterco: 0 }, AMOSTRA);
      return { vFinal: +r.estado.v.toFixed(2), naPista: r.estado.naPista,
               contatos: r.estatisticas.contatos,
               penetracaoMax: +r.estatisticas.penetracaoMax.toFixed(4),
               paradas: r.estatisticas.paradasIndevidas,
               ladoDaLinha: +distanciaLinha().toFixed(3) };
    },
  };

  const NOME = {
    'C-01': '10° a 12 m/s', 'C-02': '20° a 10 m/s', 'C-03': '45° a 8 m/s',
    'C-04': '90° a 5 m/s', 'C-05': 'roçar 4° a 2 m/s',
    'C-06': '60 vs 15 fps, 25 repetições', 'C-07': 'sarjeta colada no meio-fio a 8 m/s',
  };

  // Critérios da seção 6.1, na mesma ordem da tabela.
  const criterios = {
    'C-01': (m) => m.contato && m.retencao >= 0.85 && m.guinadaParaForaGraus >= 2 && m.paradas === 0,
    'C-02': (m) => m.contato && m.retencao >= 0.70 && m.guinadaParaForaGraus >= 2 && m.ladoDaLinha > 0,
    'C-03': (m) => m.contato && m.retencao >= 0.40 && m.guinadaParaForaGraus >= 2 && m.ladoDaLinha > 0,
    'C-04': (m) => m.contato && m.paradoEmMetros !== null && m.paradoEmMetros <= 1.5 &&
                   m.ladoDaLinha > 0 && m.naPista,
    'C-05': (m) => m.contato && m.retencao >= 0.90 && m.paradas === 0 && m.vMinima > 0.5,
    'C-06': (m) => m.penetracaoMax <= 0.02 && m.desvio60vs15 <= 0.30,
    'C-07': (m) => m.contatos === 0 && m.naPista && m.vFinal >= 7.5,
  };

  function avaliar(id) {
    const m = testes[id]();
    return Object.assign({ id, cenario: NOME[id] }, m, { ok: !!criterios[id](m) });
  }

  return {
    parede: p,
    rodar: avaliar,
    todos: () => Object.keys(testes).map(avaliar),
    nomes: NOME,
  };
}

// ── Instalação no navegador ──────────────────────────────────────────────────
if (typeof window !== 'undefined') {
  (async () => {
    const K = window.kartTeste;
    if (!K) throw new Error('window.kartTeste não existe — abra saida/visualizador.html');
    const p = K.paredeLonga(12);
    if (!p) throw new Error('nenhum trecho reto de meio-fio >= 12 m (saida/colisores_calcada.json carregado?)');
    window.cenariosColisao = montarCenarios(K, p);
    return { parede: `${p.via} (${p.lado}) ${p.comprimento} m, desvio ${p.desvio} m`,
             em: { x: p.x, z: p.z }, ids: Object.keys(window.cenariosColisao.nomes) };
  })();
}
