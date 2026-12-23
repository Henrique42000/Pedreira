// Inventário central de elementos fiéis à realidade vs. ainda genéricos (pendentes de reconstrução real)
import { PUBLIC_LANDMARK_SPECS } from './pedreira_public_landmarks.js';

export const REALITY_LANDMARK_CATALOG = [
  // Praças Oficiais (3/3 fiéis!)
  {
    id: 'praca_joao_de_barro',
    name: 'Praça João de Barro (Ponto BR)',
    category: 'praca',
    categoryLabel: 'Praça Oficial',
    status: 'fiel',
    reason: 'Reconstruída com fotos reais: abrigo bordô em arco, placa de ônibus, canteiros, mesas e árvore de sombra.',
    street: 'Rodovia MG-462 / Rua João de Barro',
    x: -361.0,
    z: -74.0,
    lookX: -358.0,
    lookZ: -86.0,
    priority: 'baixa',
  },
  {
    id: 'praca_luiz_lott',
    name: 'Praça Luiz Lott (Academia & Ponto)',
    category: 'praca',
    categoryLabel: 'Praça Oficial',
    status: 'fiel',
    reason: 'Reconstruída com fotos reais: piso intertravado, abrigo vermelho em T, academia laranja, mesas e árvores.',
    street: 'Av. Luiz Lott',
    x: 61.5,
    z: -99.5,
    lookX: 80.5,
    lookZ: -98.5,
    priority: 'baixa',
  },
  {
    id: 'praca_pintassilgo',
    name: 'Praça Rua Pintassilgo (Academia)',
    category: 'praca',
    categoryLabel: 'Praça Oficial',
    status: 'fiel',
    reason: 'Reconstruída com fotos reais: piso cimentado, academia amarelo/azul, canteiro divisor, bancos e amendoeiras.',
    street: 'Rua Pintassilgo',
    x: -443.5,
    z: 261.0,
    lookX: -444.5,
    lookZ: 278.5,
    priority: 'baixa',
  },
  // Equipamentos Públicos e Esportivos reconstruídos sobre Geoportal 1:1000 / Street View (13/13)
  ...PUBLIC_LANDMARK_SPECS.map((lm) => ({
    id: lm.id,
    name: lm.name,
    category: lm.category,
    categoryLabel:
      lm.category === 'religiosa'
        ? 'Igreja'
        : lm.category === 'ensino'
          ? 'Escola / Creche'
          : lm.category === 'saude'
            ? 'Unidade de Saúde'
            : lm.category === 'esporte'
              ? 'Esporte / Lazer'
              : 'Assistência / Comunitário',
    status: 'fiel',
    reason: `Reconstruído (${lm.sourceDate}): ${lm.detail}`,
    street: 'Geoportal Itabira 1:1000',
    x: lm.spawnX,
    z: lm.spawnZ,
    lookX: lm.lookX,
    lookZ: lm.lookZ,
    priority: 'baixa',
  })),
];

export const REALITY_SYSTEM_GENERICS = [
  {
    id: 'sys_arvores',
    name: 'Árvores detectadas pela ortofoto (ramificadas)',
    detail: 'Troncos ramificados com cartas de folhagem alpha-tested por espécie (sombra, amendoeira, ipê amarelo/roxo, palmeira e arbustos). Pendente apenas calibrar espécie individual por lote.',
    priority: 'baixa',
  },
  {
    id: 'sys_postes',
    name: 'Postes e fiação fora dos corredores revisados',
    detail: 'Postes padronizados sem verificação individual de transformadores, luminárias e fiação real.',
    priority: 'media',
  },
  {
    id: 'sys_muros',
    name: 'Muros, portões e janelas das casas pendentes',
    detail: 'Muros limpos já possuem textura PBR e capeamento; fachadas procedurais fora dos corredores detalhados aguardam revisão por rua no Street View.',
    priority: 'alta',
  },
];

export function buildRealityInventory({ catalog, reviewStore = {} } = {}) {
  const streets = Array.isArray(catalog?.streets) ? catalog.streets : [];
  const landmarks = REALITY_LANDMARK_CATALOG.slice();

  const landmarkFiel = landmarks.filter((l) => l.status === 'fiel').length;
  const landmarkGenerico = landmarks.length - landmarkFiel;

  let totalHouses = 0;
  let faithfulHouses = 0;
  let reviewHouses = 0;
  const streetBreakdown = [];
  const genericHousesPriority = [];

  for (const st of streets) {
    const items = Array.isArray(st?.items) ? st.items : [];
    let stFiel = 0;
    let stGenerico = 0;
    let stRevisao = 0;
    let stWithPhotos = 0;
    for (const it of items) {
      totalHouses++;
      const status = reviewStore[it.id]?.status || it.defaultStatus || 'pendente';
      const hasPhotos = (it.fotosCount || 0) > 0;
      if (hasPhotos) stWithPhotos++;
      if (status === 'fiel' || status === 'restaurada') {
        faithfulHouses++;
        stFiel++;
      } else {
        stGenerico++;
        if (status === 'revisao') {
          reviewHouses++;
          stRevisao++;
        }
        genericHousesPriority.push({
          ...it,
          status,
          hasPhotos,
          priorityScore:
            (hasPhotos ? 100 : 0) +
            (it.confiancaScore || 0) * 0.5 +
            (it.frentesCount >= 2 ? 15 : 0) +
            (status === 'revisao' ? 40 : 0),
        });
      }
    }
    if (items.length) {
      streetBreakdown.push({
        key: st.key || st.rua,
        rua: st.rua,
        total: items.length,
        fiel: stFiel,
        generico: stGenerico,
        revisao: stRevisao,
        withPhotos: stWithPhotos,
      });
    }
  }

  // Ruas com mais casas genéricas pendentes (com bônus para ruas já iniciadas ou com fotos)
  streetBreakdown.sort((a, b) => {
    const pa = a.withPhotos * 20 + a.fiel * 10 + a.generico;
    const pb = b.withPhotos * 20 + b.fiel * 10 + b.generico;
    return pb - pa;
  });

  genericHousesPriority.sort((a, b) => b.priorityScore - a.priorityScore);

  const genericHouses = totalHouses - faithfulHouses;

  return {
    summary: {
      landmarksTotal: landmarks.length,
      landmarksFiel: landmarkFiel,
      landmarksGenerico: landmarkGenerico,
      housesTotal: totalHouses,
      housesFiel: faithfulHouses,
      housesGenerico: genericHouses,
      housesRevisao: reviewHouses,
      systemsGenerico: REALITY_SYSTEM_GENERICS.length,
      totalGenericItems: landmarkGenerico + genericHouses,
      pctLandmarksFiel: landmarks.length ? Math.round((landmarkFiel / landmarks.length) * 100) : 0,
      pctHousesFiel: totalHouses ? Math.round((faithfulHouses / totalHouses) * 1000) / 10 : 0,
    },
    landmarks,
    systems: REALITY_SYSTEM_GENERICS,
    streetBreakdown,
    genericHousesPriority: genericHousesPriority.slice(0, 120),
  };
}
