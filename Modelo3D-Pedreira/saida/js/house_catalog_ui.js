// Painel do Catálogo Oficial Numerado de Casas por Rua (Geoportal Itabira 230310 + CBGE + 1:1000)
import { buildRealityInventory } from '/lib/reality_tracker.js';
import { PERIQUITO_PARDAL_QUADRANTS } from '/lib/quadrant_audit.js';

const STORAGE_KEY = 'pedreira_house_catalog_review_v1';

const STATUS_META = {
  pendente: { label: 'Pendente', color: '#94a3b8', bg: 'rgba(148,163,184,0.14)' },
  revisao: { label: 'Em Revisão', color: '#fbbf24', bg: 'rgba(251,191,36,0.16)' },
  fiel: { label: 'Fiel', color: '#34d399', bg: 'rgba(52,211,153,0.16)' },
  restaurada: { label: 'Restaurada', color: '#38bdf8', bg: 'rgba(56,189,248,0.16)' },
};

const CONF_META = {
  emerald: { color: '#34d399', bg: 'rgba(52,211,153,0.14)' },
  sky: { color: '#38bdf8', bg: 'rgba(56,189,248,0.14)' },
  amber: { color: '#fbbf24', bg: 'rgba(251,191,36,0.14)' },
  slate: { color: '#94a3b8', bg: 'rgba(148,163,184,0.14)' },
};

function loadReviewStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveReviewStore(store) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore quota errors
  }
}

function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function createHouseCatalogUI({
  drawerEl,
  bodyEl,
  countEl,
  catalog,
  auditReport = null,
  onTeleportHouse,
  onTeleportIssue,
  onTeleportLandmark,
  onHighlightHouse,
  getPhotosForHouse,
}) {
  const store = loadReviewStore();
  let syncState = 'local'; // 'local' | 'synced' | 'saving'
  let syncTimer = null;
  let activeTab = 'casas'; // 'casas' | 'auditoria' | 'genericos' | 'aereo'
  let aerialQuadId = 'Q3';
  let aerialMode = 'sobreposto'; // 'lado' | 'sobreposto'
  let aerialVersion = 'depois'; // 'antes' | 'depois'
  let aerialOpacity = 55;
  let query = '';
  let statusFilter = 'todos';
  let onlyWithPhotos = false;
  let selectedId = null;
  let auditQuery = '';
  let auditCategory = 'todas';
  let auditStatus = 'todos';
  let selectedIssueId = null;
  let genQuery = '';
  let genFilter = 'pendentes'; // 'pendentes' | 'fieis' | 'ruas' | 'sistemas' | 'todos'
  let selectedGenId = null;
  const expandedStreets = new Set(['TRAVESSA PARDAL', 'RUA PERIQUITO']);

  const streets = Array.isArray(catalog?.streets) ? catalog.streets : [];

  const getStatus = (item) => store[item.id]?.status || item.defaultStatus || 'pendente';
  const getNote = (item) => store[item.id]?.note || '';

  const pushReviewsToServer = async (patchObj) => {
    try {
      syncState = 'saving';
      const r = await fetch('/api/catalog-reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviews: patchObj }),
      });
      if (r.ok) {
        syncState = 'synced';
      } else {
        syncState = 'local';
      }
    } catch {
      syncState = 'local';
    }
    const badge = bodyEl.querySelector('#cat-sync-label');
    if (badge) {
      badge.textContent = syncState === 'synced' ? 'Salvo no servidor' : syncState === 'saving' ? 'Salvando...' : 'Salvo localmente';
      badge.dataset.state = syncState;
    }
  };

  const pendingPatches = {};
  const scheduleServerSync = (id, entry) => {
    pendingPatches[id] = entry;
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      const payload = { ...pendingPatches };
      for (const k of Object.keys(payload)) delete pendingPatches[k];
      pushReviewsToServer(payload);
    }, 350);
  };

  const hydrateFromServer = async () => {
    try {
      const r = await fetch('/api/catalog-reviews', { cache: 'no-store' });
      if (!r.ok) return;
      const data = await r.json();
      const serverReviews = data?.reviews && typeof data.reviews === 'object' ? data.reviews : {};
      let changed = false;
      const localNewer = {};
      for (const [id, sv] of Object.entries(serverReviews)) {
        if (!sv || typeof sv !== 'object') continue;
        const lv = store[id];
        if (!lv || (sv.updatedAt && (!lv.updatedAt || sv.updatedAt > lv.updatedAt))) {
          store[id] = { ...(lv || {}), ...sv };
          changed = true;
        } else if (lv.updatedAt && sv.updatedAt && lv.updatedAt > sv.updatedAt) {
          localNewer[id] = lv;
        }
      }
      for (const [id, lv] of Object.entries(store)) {
        if (!serverReviews[id] && lv && typeof lv === 'object') {
          localNewer[id] = lv;
        }
      }
      syncState = 'synced';
      if (changed) {
        saveReviewStore(store);
        render();
      } else {
        const badge = bodyEl.querySelector('#cat-sync-label');
        if (badge) {
          badge.textContent = 'Salvo no servidor';
          badge.dataset.state = 'synced';
        }
      }
      if (Object.keys(localNewer).length) {
        pushReviewsToServer(localNewer);
      }
    } catch {
      syncState = 'local';
    }
  };

  const setReview = (id, patch) => {
    const entry = { ...(store[id] || {}), ...patch, updatedAt: new Date().toISOString() };
    store[id] = entry;
    saveReviewStore(store);
    scheduleServerSync(id, entry);
    render();
  };

  const countDone = (items) => {
    let n = 0;
    for (const it of items) {
      const s = getStatus(it);
      if (s === 'fiel' || s === 'restaurada') n++;
    }
    return n;
  };

  const allItems = [];
  for (const s of streets) for (const it of s.items) allItems.push(it);

  const exportAuditJson = () => {
    const report = {
      exportedAt: new Date().toISOString(),
      totalHouses: allItems.length,
      reviewed: allItems
        .filter((it) => store[it.id] || it.defaultStatus !== 'pendente')
        .map((it) => ({
          id: it.id,
          rua: it.rua,
          numeroOficial: it.numeroOficial,
          inscricao: it.inscricao,
          tipologia: it.tipologia || '',
          confiancaScore: it.confiancaScore ?? null,
          confiancaBadge: it.confiancaBadge || '',
          status: getStatus(it),
          nota: getNote(it),
        })),
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `catalogo_pedreira_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const findItemById = (id) => allItems.find((it) => it.id === id) || null;

  const auditIssues = Array.isArray(auditReport?.issues) ? auditReport.issues : [];
  const auditCategories = auditReport?.categories && typeof auditReport.categories === 'object' ? auditReport.categories : {};
  const auditSummary = auditReport?.summary || { total: auditIssues.length, corrigidos: 0, revisao: 0, totalOccurrences: 0 };
  const auditMetrics = auditReport?.metrics || {};

  const exportFullAuditJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      ...auditReport,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `auditoria_pedreira_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const renderTabsHtml = () => {
    const inv = buildRealityInventory({ catalog, reviewStore: store });
    return `
    <div class="cat-tabs" role="tablist" aria-label="Seções do catálogo">
      <button type="button" role="tab" aria-selected="${activeTab === 'casas'}" class="cat-tab ${activeTab === 'casas' ? 'active' : ''}" data-cat-tab="casas">
        Casas &amp; Ruas
      </button>
      <button type="button" role="tab" aria-selected="${activeTab === 'genericos'}" class="cat-tab ${activeTab === 'genericos' ? 'active' : ''}" data-cat-tab="genericos">
        Genéricos (${inv.summary.landmarksGenerico})
      </button>
      <button type="button" role="tab" aria-selected="${activeTab === 'auditoria'}" class="cat-tab ${activeTab === 'auditoria' ? 'active' : ''}" data-cat-tab="auditoria">
        Auditoria (${auditIssues.length})
      </button>
      <button type="button" role="tab" aria-selected="${activeTab === 'aereo'}" class="cat-tab ${activeTab === 'aereo' ? 'active' : ''}" data-cat-tab="aereo">
        Aéreo (${PERIQUITO_PARDAL_QUADRANTS.length})
      </button>
    </div>
  `;
  };

  const bindTabClicks = () => {
    bodyEl.querySelectorAll('[data-cat-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-cat-tab');
        if (tab === 'casas' || tab === 'auditoria' || tab === 'genericos' || tab === 'aereo') {
          activeTab = tab;
          render();
        }
      });
    });
  };

  const renderAuditTab = () => {
    if (countEl) {
      countEl.textContent = `${auditSummary.corrigidos}/${auditSummary.total} corrigidas · ${auditSummary.revisao} em revisão`;
    }
    const q = auditQuery.trim().toLowerCase();
    const filtered = auditIssues.filter((it) => {
      if (auditCategory !== 'todas' && it.category !== auditCategory) return false;
      if (auditStatus !== 'todos' && it.status !== auditStatus) return false;
      if (!q) return true;
      return (
        String(it.title || '').toLowerCase().includes(q) ||
        String(it.street || '').toLowerCase().includes(q) ||
        String(it.cause || '').toLowerCase().includes(q) ||
        String(it.action || '').toLowerCase().includes(q)
      );
    });

    const catOptions = Object.values(auditCategories)
      .map((c) => `<option value="${esc(c.id)}" ${auditCategory === c.id ? 'selected' : ''}>${esc(c.label)}</option>`)
      .join('');
    const fmtNum = (n) => Number(n ?? 0).toLocaleString('pt-BR');

    let html = `
      ${renderTabsHtml()}
      <div class="cat-toolbar">
        <input id="cat-audit-search" class="ed-input" type="search" placeholder="Buscar rua, problema ou ação aplicada..." value="${esc(auditQuery)}" />
        <div class="cat-filters">
          <select id="cat-audit-category" class="ed-input" style="flex:1.25;">
            <option value="todas" ${auditCategory === 'todas' ? 'selected' : ''}>Todas as categorias</option>
            ${catOptions}
          </select>
          <select id="cat-audit-status" class="ed-input" style="flex:0.85;">
            <option value="todos" ${auditStatus === 'todos' ? 'selected' : ''}>Todos</option>
            <option value="corrigido" ${auditStatus === 'corrigido' ? 'selected' : ''}>Corrigidas</option>
            <option value="revisao" ${auditStatus === 'revisao' ? 'selected' : ''}>Revisão</option>
          </select>
          <button id="cat-audit-export" class="sv-mini-btn" type="button" title="Exportar relatório de auditoria">JSON</button>
        </div>
        <div class="cat-summary-bar">
          <span><strong>${fmtNum(auditSummary.corrigidos)}</strong> ok</span>
          <span>·</span>
          <span><strong>${fmtNum(auditSummary.revisao)}</strong> rev.</span>
          <span>·</span>
          <span><strong>${fmtNum(auditMetrics.totalRetainingQuads)}</strong> contenções</span>
          <span>·</span>
          <span><strong>${fmtNum(auditMetrics.totalSvFiltered)}</strong> SV filtradas</span>
        </div>
      </div>
    `;

    if (!filtered.length) {
      html += `<div class="cat-empty">Nenhuma ocorrência encontrada para os filtros atuais.</div>`;
    } else {
      html += `<div class="cat-audit-list">`;
      for (const it of filtered) {
        const isSel = it.id === selectedIssueId;
        const catMeta = auditCategories[it.category] || { shortLabel: it.category || 'Item' };
        const stLabel = it.status === 'revisao' ? 'Em revisão' : 'Corrigido';
        const stClass = it.status === 'revisao' ? 'audit-status-review' : 'audit-status-ok';
        const sevLabel = it.severity === 'alta' ? 'Alta' : it.severity === 'baixa' ? 'Baixa' : 'Média';
        const occTxt = Number(it.occurrences) > 1 ? `${it.occurrences} pontos` : '1 ponto';
        html += `
          <div class="cat-audit-card ${isSel ? 'selected' : ''}">
            <div class="cat-audit-head">
              <div class="cat-audit-title">${esc(it.title || it.street)}</div>
              <span class="cat-audit-status ${stClass}">${stLabel}</span>
            </div>
            <div class="cat-audit-meta">
              ${esc(catMeta.shortLabel)} · ${esc(it.street || 'Via sem nome')} · Gravidade ${sevLabel} · ${occTxt}
            </div>
            <div class="cat-audit-text">${esc(it.cause || '')}</div>
            <div class="cat-audit-action-row">
              <span class="cat-audit-fix">${esc(it.action || '')}</span>
              <button class="sv-mini-btn cat-audit-go" type="button" data-issue-id="${esc(it.id)}">Ver no mapa</button>
            </div>
          </div>
        `;
      }
      html += `</div>`;
    }

    const activeEl = document.activeElement;
    const keepFocusSearch = activeEl?.id === 'cat-audit-search';
    const selStart = keepFocusSearch ? activeEl.selectionStart : null;

    bodyEl.innerHTML = html;
    bindTabClicks();

    const searchInput = bodyEl.querySelector('#cat-audit-search');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        auditQuery = e.target.value;
        render();
      });
      if (keepFocusSearch) {
        searchInput.focus();
        if (selStart != null) searchInput.setSelectionRange(selStart, selStart);
      }
    }
    bodyEl.querySelector('#cat-audit-category')?.addEventListener('change', (e) => {
      auditCategory = e.target.value;
      render();
    });
    bodyEl.querySelector('#cat-audit-status')?.addEventListener('change', (e) => {
      auditStatus = e.target.value;
      render();
    });
    bodyEl.querySelector('#cat-audit-export')?.addEventListener('click', exportFullAuditJson);
    bodyEl.querySelectorAll('.cat-audit-go').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-issue-id');
        const it = auditIssues.find((x) => x.id === id);
        if (!it) return;
        selectedIssueId = id;
        if (onHighlightHouse) onHighlightHouse(it);
        if (onTeleportIssue) onTeleportIssue(it);
        render();
      });
    });
  };

  const renderGenericsTab = () => {
    const inv = buildRealityInventory({ catalog, reviewStore: store });
    const s = inv.summary;
    const fmtNum = (n) => Number(n ?? 0).toLocaleString('pt-BR');
    if (countEl) {
      countEl.textContent = `${s.landmarksFiel}/${s.landmarksTotal} marcos fiéis · ${fmtNum(s.housesGenerico)} casas genéricas`;
    }
    const q = genQuery.trim().toLowerCase();

    const exportGenericsJson = () => {
      const payload = { exportedAt: new Date().toISOString(), ...inv };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `genericos_pendentes_pedreira_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    let html = `
      ${renderTabsHtml()}
      <div class="cat-toolbar">
        <input id="cat-gen-search" class="ed-input" type="search" placeholder="Buscar marco, escola, igreja ou rua genérica..." value="${esc(genQuery)}" />
        <div class="cat-filters">
          <select id="cat-gen-filter" class="ed-input" style="flex:1;">
            <option value="pendentes" ${genFilter === 'pendentes' ? 'selected' : ''}>Marcos genéricos pendentes (${s.landmarksGenerico})</option>
            <option value="fieis" ${genFilter === 'fieis' ? 'selected' : ''}>Marcos já fiéis (${s.landmarksFiel})</option>
            <option value="ruas" ${genFilter === 'ruas' ? 'selected' : ''}>Ruas com casas genéricas (${inv.streetBreakdown.length})</option>
            <option value="sistemas" ${genFilter === 'sistemas' ? 'selected' : ''}>Elementos urbanos genéricos (${s.systemsGenerico})</option>
            <option value="todos" ${genFilter === 'todos' ? 'selected' : ''}>Todos os marcos (${s.landmarksTotal})</option>
          </select>
          <button id="cat-gen-export" class="sv-mini-btn" type="button" title="Exportar lista de itens genéricos">JSON</button>
        </div>
        <div class="cat-summary-bar">
          <span><strong>${s.landmarksFiel}/${s.landmarksTotal}</strong> marcos fiéis</span>
          <span>·</span>
          <span><strong>${fmtNum(s.housesFiel)}/${fmtNum(s.housesTotal)}</strong> casas fiéis</span>
          <span>·</span>
          <span><strong>${fmtNum(s.housesGenerico)}</strong> p/ atualizar</span>
        </div>
      </div>
      <div class="cat-audit-list">
    `;

    if (genFilter === 'ruas') {
      const sts = inv.streetBreakdown.filter((st) => !q || String(st.rua || '').toLowerCase().includes(q));
      if (!sts.length) {
        html += `<div class="cat-empty">Nenhuma rua encontrada para a busca atual.</div>`;
      } else {
        for (const st of sts) {
          const pct = st.total ? Math.round((st.fiel / st.total) * 100) : 0;
          html += `
            <div class="cat-audit-card">
              <div class="cat-audit-head">
                <div class="cat-audit-title">${esc(st.rua)}</div>
                <span class="cat-audit-status ${st.fiel > 0 ? 'audit-status-ok' : 'audit-status-review'}">${fmtNum(st.generico)} genéricas</span>
              </div>
              <div class="cat-audit-meta">${st.fiel}/${st.total} fiéis (${pct}%)${st.withPhotos ? ` · ${st.withPhotos} com foto` : ''}${st.revisao ? ` · ${st.revisao} em revisão` : ''}</div>
              <div class="cat-audit-action-row">
                <span class="cat-audit-fix">Substituir fachadas procedurais por fotos reais ou vídeo da rua.</span>
                <button class="sv-mini-btn cat-gen-street-btn" type="button" data-street-name="${esc(st.rua)}">Abrir rua</button>
              </div>
            </div>
          `;
        }
      }
    } else if (genFilter === 'sistemas') {
      for (const sys of inv.systems) {
        if (q && !sys.name.toLowerCase().includes(q) && !sys.detail.toLowerCase().includes(q)) continue;
        html += `
          <div class="cat-audit-card">
            <div class="cat-audit-head">
              <div class="cat-audit-title">${esc(sys.name)}</div>
              <span class="cat-audit-status audit-status-review">Genérico</span>
            </div>
            <div class="cat-audit-meta">Prioridade ${sys.priority === 'alta' ? 'Alta' : 'Média'} · Bairro inteiro</div>
            <div class="cat-audit-text">${esc(sys.detail)}</div>
          </div>
        `;
      }
    } else {
      const list = inv.landmarks.filter((lm) => {
        if (genFilter === 'pendentes' && lm.status !== 'generico') return false;
        if (genFilter === 'fieis' && lm.status !== 'fiel') return false;
        if (!q) return true;
        return (
          lm.name.toLowerCase().includes(q) ||
          lm.categoryLabel.toLowerCase().includes(q) ||
          lm.street.toLowerCase().includes(q) ||
          lm.reason.toLowerCase().includes(q)
        );
      });
      if (!list.length) {
        html += `<div class="cat-empty">Nenhum ponto-chave encontrado para os filtros atuais.</div>`;
      } else {
        for (const lm of list) {
          const isSel = lm.id === selectedGenId;
          const isOk = lm.status === 'fiel';
          html += `
            <div class="cat-audit-card ${isSel ? 'selected' : ''}">
              <div class="cat-audit-head">
                <div class="cat-audit-title">${esc(lm.name)}</div>
                <span class="cat-audit-status ${isOk ? 'audit-status-ok' : 'audit-status-review'}">${isOk ? 'Fiel' : 'Genérico'}</span>
              </div>
              <div class="cat-audit-meta">${esc(lm.categoryLabel)} · ${esc(lm.street)}${!isOk ? ` · Prioridade ${lm.priority === 'alta' ? 'Alta' : 'Média'}` : ''}</div>
              <div class="cat-audit-text">${esc(lm.reason)}</div>
              <div class="cat-audit-action-row">
                <span class="cat-audit-fix">${isOk ? 'Baseado em fotos reais do Street View.' : 'Aguardando foto/vídeo frontal para reconstrução real.'}</span>
                <button class="sv-mini-btn cat-gen-go" type="button" data-gen-id="${esc(lm.id)}">Ver no mapa</button>
              </div>
            </div>
          `;
        }
      }
    }

    html += `</div>`;

    const activeEl = document.activeElement;
    const keepFocusSearch = activeEl?.id === 'cat-gen-search';
    const selStart = keepFocusSearch ? activeEl.selectionStart : null;

    bodyEl.innerHTML = html;
    bindTabClicks();

    const searchInput = bodyEl.querySelector('#cat-gen-search');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        genQuery = e.target.value;
        render();
      });
      if (keepFocusSearch) {
        searchInput.focus();
        if (selStart != null) searchInput.setSelectionRange(selStart, selStart);
      }
    }
    bodyEl.querySelector('#cat-gen-filter')?.addEventListener('change', (e) => {
      genFilter = e.target.value;
      render();
    });
    bodyEl.querySelector('#cat-gen-export')?.addEventListener('click', exportGenericsJson);
    bodyEl.querySelectorAll('.cat-gen-go').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-gen-id');
        const lm = inv.landmarks.find((x) => x.id === id);
        if (!lm) return;
        selectedGenId = id;
        if (onTeleportLandmark) onTeleportLandmark(lm);
        render();
      });
    });
    bodyEl.querySelectorAll('.cat-gen-street-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ruaName = btn.getAttribute('data-street-name') || '';
        activeTab = 'casas';
        query = ruaName;
        render();
      });
    });
  };

  const QUADRANT_NOTES = {
    Q1: [
      { ok: true, text: 'Largura da Rua Periquito alinhada à ortofoto municipal (z20/z21).' },
      { ok: true, text: 'Árvores de quintal adicionadas nas áreas verdes reais (oeste e leste).' },
      { ok: false, text: 'Faixa leste do voo municipal z20 termina perto de x=-211 (fundo Esri z18).' },
    ],
    Q2: [
      { ok: true, text: 'Declive e casas oficiais casando sobre as coberturas da ortofoto.' },
      { ok: true, text: 'Asfalto suavizado sem bordas quadradas de remendo.' },
    ],
    Q3: [
      { ok: true, text: 'Vão esquerdo da Travessa Pardal fechado com calçada contínua e contenção.' },
      { ok: true, text: 'Haste da placa Rua Periquito ancorada com base de concreto (-1,9 m).' },
      { ok: true, text: 'Remendos quadrados do asfalto substituídos por desgaste suave.' },
      { ok: true, text: 'Palmeiras de quintal inseridas na mancha verde oeste confirmada na ortofoto.' },
    ],
    Q4: [
      { ok: true, text: 'Acesso leste da Travessa Pardal alinhado com a BR-120.' },
      { ok: false, text: 'Ortofoto municipal local encerra no limite oeste deste quadrante.' },
    ],
    Q5: [
      { ok: true, text: 'Casas em reboco e tijolo aparente alinhadas com o eixo da Rua Periquito.' },
      { ok: true, text: 'Vegetação de quintal adicionada no lado oeste conforme ortofoto.' },
    ],
    Q6: [
      { ok: true, text: 'Entroncamento Rua Periquito × Rua Tucano alinhado sobre a foto aérea.' },
      { ok: true, text: 'Calçadas e bueiros conferidos na curva sul.' },
    ],
  };

  const renderAerialTab = () => {
    if (countEl) {
      countEl.textContent = `${PERIQUITO_PARDAL_QUADRANTS.length} quadrantes · 64×64 m`;
    }
    const q = PERIQUITO_PARDAL_QUADRANTS.find((it) => it.id === aerialQuadId) || PERIQUITO_PARDAL_QUADRANTS[2];
    const base = `/diagnosticos/quadrantes_verticais/${aerialVersion}`;
    const notes = QUADRANT_NOTES[q.id] || [];
    const viewerHtml =
      aerialMode === 'lado'
        ? `<img src="${base}/${q.id}_lado_a_lado.png" alt="${esc(q.label)}" style="width:100%;border-radius:8px;border:1px solid rgba(255,255,255,0.12);display:block;" />`
        : `
          <div style="position:relative;width:100%;aspect-ratio:1/1;border-radius:8px;overflow:hidden;border:1px solid rgba(255,255,255,0.12);background:#0f172a;">
            <img src="${base}/${q.id}_ortofoto.png" alt="Ortofoto ${esc(q.label)}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
            <img id="cat-aerial-3d-layer" src="${base}/${q.id}_3d_vertical.png" alt="3D ${esc(q.label)}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:${aerialOpacity / 100};" />
            <span id="cat-aerial-badge" style="position:absolute;top:6px;left:6px;background:rgba(15,23,42,0.82);color:#f8fafc;font-size:10px;padding:2px 6px;border-radius:4px;">Ortofoto ↔ 3D (${aerialOpacity}%)</span>
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-size:11px;color:#cbd5e1;margin-top:6px;">
            <span>Ortofoto</span>
            <input id="cat-aerial-opacity" type="range" min="0" max="100" value="${aerialOpacity}" style="flex:1;accent-color:#38bdf8;" />
            <span>3D</span>
          </label>
        `;

    let html = renderTabsHtml();
    html += `
      <div class="cat-toolbar" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
        <select id="cat-aerial-quad" class="ed-select" style="flex:1;min-width:150px;">
          ${PERIQUITO_PARDAL_QUADRANTS.map((it) => `<option value="${it.id}" ${it.id === q.id ? 'selected' : ''}>${esc(it.label)}</option>`).join('')}
        </select>
        <div style="display:flex;gap:6px;">
          <button type="button" id="cat-aerial-mode" class="sv-mini-btn" style="flex:1;">${aerialMode === 'lado' ? 'Ver sobreposto' : 'Ver lado a lado'}</button>
          <button type="button" id="cat-aerial-ver" class="sv-mini-btn">${aerialVersion === 'depois' ? 'Depois' : 'Antes'}</button>
        </div>
      </div>
      <div class="cat-audit-card selected" style="margin-bottom:8px;">
        <div class="cat-audit-head">
          <div class="cat-audit-title">${esc(q.label)}</div>
          <span class="cat-audit-status audit-status-ok">${q.spanM}×${q.spanM} m</span>
        </div>
        <div class="cat-audit-meta">${esc(q.subtitle)} · Norte ↑</div>
        <div style="margin-top:6px;">${viewerHtml}</div>
        <div class="cat-audit-action-row" style="margin-top:8px;">
          <span class="cat-audit-fix">${aerialVersion === 'depois' ? 'Versão após correções' : 'Versão antes das correções'}</span>
          <button type="button" id="cat-aerial-go" class="sv-mini-btn cat-audit-go">Ir para local</button>
        </div>
      </div>
      <div class="cat-audit-list">
        ${notes
          .map(
            (n) => `
          <div class="cat-audit-card">
            <div class="cat-audit-head">
              <div class="cat-audit-text">${esc(n.text)}</div>
              <span class="cat-audit-status ${n.ok ? 'audit-status-ok' : 'audit-status-review'}">${n.ok ? 'OK' : 'Nota'}</span>
            </div>
          </div>`
          )
          .join('')}
      </div>
    `;

    bodyEl.innerHTML = html;
    bindTabClicks();
    bodyEl.querySelector('#cat-aerial-quad')?.addEventListener('change', (e) => {
      aerialQuadId = e.target.value;
      render();
    });
    bodyEl.querySelector('#cat-aerial-mode')?.addEventListener('click', () => {
      aerialMode = aerialMode === 'lado' ? 'sobreposto' : 'lado';
      render();
    });
    bodyEl.querySelector('#cat-aerial-ver')?.addEventListener('click', () => {
      aerialVersion = aerialVersion === 'depois' ? 'antes' : 'depois';
      render();
    });
    bodyEl.querySelector('#cat-aerial-opacity')?.addEventListener('input', (e) => {
      aerialOpacity = Number(e.target.value);
      const layer = bodyEl.querySelector('#cat-aerial-3d-layer');
      if (layer) layer.style.opacity = String(aerialOpacity / 100);
      const badge = bodyEl.querySelector('#cat-aerial-badge');
      if (badge) badge.textContent = `Ortofoto ↔ 3D (${aerialOpacity}%)`;
    });
    bodyEl.querySelector('#cat-aerial-go')?.addEventListener('click', () => {
      const dbg = window.__pedreiraDebug;
      const sc = q.streetCam;
      if (dbg && sc) {
        const cwx = sc.camLx, cwz = -sc.camLy;
        const cwy = (dbg.getGroundY ? dbg.getGroundY(cwx, cwz) : 0) + sc.camDy;
        const lwx = sc.lookLx, lwz = -sc.lookLy;
        const lwy = (dbg.getGroundY ? dbg.getGroundY(lwx, lwz) : 0) + sc.lookDy;
        dbg.setCamera(cwx, cwy, cwz, lwx, lwy, lwz);
      }
    });
  };

  const render = () => {
    if (activeTab === 'auditoria') {
      renderAuditTab();
      return;
    }
    if (activeTab === 'genericos') {
      renderGenericsTab();
      return;
    }
    if (activeTab === 'aereo') {
      renderAerialTab();
      return;
    }
    const q = query.trim().toLowerCase();
    const totalDone = countDone(allItems);
    if (countEl) {
      countEl.textContent = `${totalDone}/${allItems.length} · ${streets.length} ruas`;
    }

    const selectedItem = selectedId ? findItemById(selectedId) : null;
    const selectedPhotos = selectedItem && getPhotosForHouse ? getPhotosForHouse(selectedItem.id) || [] : [];

    const filteredStreets = [];
    for (const s of streets) {
      const streetMatch = !q || s.rua.toLowerCase().includes(q);
      const matchedItems = s.items.filter((it) => {
        const st = getStatus(it);
        if (statusFilter !== 'todos' && st !== statusFilter) return false;
        const hasPhoto = it.fotosCount > 0 || (getPhotosForHouse && (getPhotosForHouse(it.id) || []).length > 0);
        if (onlyWithPhotos && !hasPhoto) return false;
        if (!q) return true;
        if (streetMatch) return true;
        return (
          String(it.numeroOficial || '').toLowerCase().includes(q) ||
          String(it.inscricao || '').toLowerCase().includes(q) ||
          String(it.id || '').toLowerCase().includes(q) ||
          String(it.quadra || '').toLowerCase().includes(q) ||
          String(it.tipologia || '').toLowerCase().includes(q)
        );
      });
      if (matchedItems.length) {
        filteredStreets.push({ ...s, matchedItems });
      }
    }

    const totalMatches = filteredStreets.reduce((acc, s) => acc + s.matchedItems.length, 0);
    const syncLabel = syncState === 'synced' ? 'Salvo no servidor' : syncState === 'saving' ? 'Salvando...' : 'Salvo localmente';

    let html = `
      ${renderTabsHtml()}
      <div class="cat-toolbar">
        <input id="cat-search-input" class="ed-input" type="search" placeholder="Buscar rua, nº oficial, inscrição ou tipologia..." value="${esc(query)}" />
        <div class="cat-filters">
          <select id="cat-status-filter" class="ed-input" style="flex:1;">
            <option value="todos" ${statusFilter === 'todos' ? 'selected' : ''}>Todos os status</option>
            <option value="pendente" ${statusFilter === 'pendente' ? 'selected' : ''}>Pendente</option>
            <option value="revisao" ${statusFilter === 'revisao' ? 'selected' : ''}>Em Revisão</option>
            <option value="fiel" ${statusFilter === 'fiel' ? 'selected' : ''}>Fiel</option>
            <option value="restaurada" ${statusFilter === 'restaurada' ? 'selected' : ''}>Restaurada</option>
          </select>
          <label class="cat-chk">
            <input id="cat-photo-only" type="checkbox" ${onlyWithPhotos ? 'checked' : ''} />
            Com fotos
          </label>
          <button id="cat-export-btn" class="sv-mini-btn" type="button" title="Exportar status de revisão">JSON</button>
        </div>
        <div class="cat-summary-bar">
          <span><strong>${catalog?.withOfficialNumber ?? 0}</strong> c/ nº</span>
          <span><strong>${catalog?.totalQuadras ?? 0}</strong> quadras</span>
          <span><strong>${catalog?.highConfidence ?? 0}</strong> oficiais</span>
          <span><strong>${totalMatches}</strong> exibidas</span>
          <span id="cat-sync-label" class="cat-sync-label" data-state="${syncState}">${syncLabel}</span>
        </div>
      </div>
    `;

    if (selectedItem) {
      const curSt = getStatus(selectedItem);
      const stMeta = STATUS_META[curSt] || STATUS_META.pendente;
      const confStyle = CONF_META[selectedItem.confiancaTone] || CONF_META.slate;
      const mfTxt = selectedItem.temMeioFioReal === true ? 'Sim' : selectedItem.temMeioFioReal === false ? 'Não' : '—';
      const psTxt = selectedItem.temCalcadaReal === true ? `Sim${selectedItem.tipoCalcada ? ` (${selectedItem.tipoCalcada})` : ''}` : selectedItem.temCalcadaReal === false ? 'Não' : '—';
      const frentesTxt = selectedItem.frentesCount ? `${selectedItem.frentesCount} ${selectedItem.frentesCount > 1 ? 'frentes' : 'frente'}` : '—';
      const qlTxt = [selectedItem.quadra ? `Q${selectedItem.quadra}` : '', selectedItem.lote ? `L${selectedItem.lote}` : ''].filter(Boolean).join(' · ') || '—';
      const viaTxt = [selectedItem.arruamentoTipo, selectedItem.pavimentoVia].filter(Boolean).join(' · ') || '—';
      html += `
        <div class="cat-detail">
          <div class="cat-detail-head">
            <div>
              <div class="cat-detail-title">${esc(selectedItem.rua)}, <span class="cat-mono">${esc(selectedItem.numeroOficial)}</span></div>
              <div class="cat-detail-sub">
                ${esc(selectedItem.id)}${selectedItem.inscricao ? ` · Inscr. ${esc(selectedItem.inscricao)}` : ''}
                ${selectedItem.confiancaBadge ? ` <span class="cat-conf-badge" style="color:${confStyle.color}; background:${confStyle.bg};">${esc(selectedItem.confiancaBadge)} (${selectedItem.confiancaScore ?? 0})</span>` : ''}
              </div>
            </div>
            <button id="cat-detail-close" class="sv-mini-btn" type="button">×</button>
          </div>
          <div class="cat-meta-grid">
            <div><span>Tipologia</span><strong>${esc(selectedItem.tipologia || selectedItem.uso || '—')}</strong></div>
            <div><span>Pavimentos</span><strong>${selectedItem.pavimentos ?? '—'}</strong></div>
            <div><span>Quadra / Lote</span><strong>${esc(qlTxt)}</strong></div>
            <div><span>Zoneamento</span><strong>${esc(selectedItem.zona || '—')}</strong></div>
            <div><span>Meio-fio</span><strong>${esc(mfTxt)}</strong></div>
            <div><span>Calçada</span><strong>${esc(psTxt)}</strong></div>
            <div><span>Arruamento</span><strong>${esc(viaTxt)}</strong></div>
            <div><span>Testadas</span><strong>${esc(frentesTxt)}</strong></div>
            <div><span>Frente</span><strong>${esc(selectedItem.demarcFrente || '—')}</strong></div>
            <div><span>Padrão / Cons.</span><strong>${esc([selectedItem.padrao, selectedItem.conservacao].filter(Boolean).join(' · ') || '—')}</strong></div>
          </div>
          <div class="cat-detail-actions">
            <select id="cat-detail-status" class="ed-input" style="color:${stMeta.color};">
              ${Object.entries(STATUS_META)
                .map(([k, v]) => `<option value="${k}" ${curSt === k ? 'selected' : ''}>${v.label}</option>`)
                .join('')}
            </select>
            <button id="cat-detail-go" class="sv-mini-btn" type="button">Ir para casa</button>
          </div>
          <input id="cat-detail-note" class="ed-input" type="text" placeholder="Observação de avaliação (portão, cor, telhado, ano...)" value="${esc(getNote(selectedItem))}" />
          ${
            selectedPhotos.length
              ? `<div class="cat-thumbs">${selectedPhotos
                  .slice(0, 4)
                  .map(
                    (ph) =>
                      `<img src="${esc(ph.url)}" alt="${esc(ph.source || '')}" title="${esc(ph.dateLabel || '')} · ${esc(ph.source || '')}" />`,
                  )
                  .join('')}</div>`
              : ''
          }
        </div>
      `;
    }

    if (!filteredStreets.length) {
      html += `<div class="cat-empty">Nenhuma casa encontrada para os filtros atuais.</div>`;
    } else {
      html += `<div class="cat-list">`;
      for (const st of filteredStreets) {
        const isOpen = Boolean(q) || expandedStreets.has(st.key);
        const doneN = countDone(st.items);
        const officialN = st.items.filter((it) => (it.confiancaScore || 0) >= 65).length;
        const photoN = st.items.filter((it) => (it.fotosCount || 0) > 0 || (getPhotosForHouse && (getPhotosForHouse(it.id) || []).length > 0)).length;
        const pct = st.total ? Math.round((doneN / st.total) * 100) : 0;
        html += `
          <div class="cat-street">
            <button class="cat-street-head" type="button" data-street-key="${esc(st.key)}">
              <span class="cat-street-name">${isOpen ? '▾' : '▸'} ${esc(st.rua)}</span>
              <span class="cat-street-stats">${doneN}/${st.total}${officialN ? ` · ${officialN} of.` : ''}${photoN ? ` · ${photoN} foto` : ''}</span>
            </button>
            <div class="cat-street-prog"><div style="width:${pct}%;"></div></div>
        `;
        if (isOpen) {
          const cap = q ? st.matchedItems.length : Math.min(80, st.matchedItems.length);
          html += `<div class="cat-items">`;
          for (let i = 0; i < cap; i++) {
            const it = st.matchedItems[i];
            const sm = STATUS_META[getStatus(it)] || STATUS_META.pendente;
            const cs = CONF_META[it.confiancaTone] || CONF_META.slate;
            const isSel = it.id === selectedId;
            const pCount = it.fotosCount || (getPhotosForHouse ? (getPhotosForHouse(it.id) || []).length : 0);
            const subtitle = [
              it.pavimentos ? `${it.pavimentos} pav` : '',
              it.frentesCount >= 2 ? `${it.frentesCount} frentes` : '',
              it.temMeioFioReal === false ? 'sem guia' : '',
              pCount ? `${pCount} fotos` : '',
            ].filter(Boolean).join(' · ');
            html += `
              <button class="cat-row ${isSel ? 'selected' : ''}" type="button" data-house-id="${esc(it.id)}">
                <span class="cat-num">${esc(it.numeroOficial)}</span>
                <span class="cat-row-main">
                  <span>${it.isRefHouse ? 'Casa de Referência' : esc(it.tipologia || it.uso || it.fonteCadastro)}</span>
                  <small>${esc(subtitle)}${it.confiancaBadge ? ` <span class="cat-conf-dot" style="color:${cs.color};">● ${esc(it.confiancaBadge)}</span>` : ''}</small>
                </span>
                <span class="cat-badge" style="color:${sm.color}; background:${sm.bg};">${esc(sm.label)}</span>
              </button>
            `;
          }
          if (st.matchedItems.length > cap) {
            html += `<div class="cat-more">+${st.matchedItems.length - cap} casas (use a busca para filtrar por nº)</div>`;
          }
          html += `</div>`;
        }
        html += `</div>`;
      }
      html += `</div>`;
    }

    const activeEl = document.activeElement;
    const keepFocusSearch = activeEl?.id === 'cat-search-input';
    const selStart = keepFocusSearch ? activeEl.selectionStart : null;

    bodyEl.innerHTML = html;
    bindTabClicks();

    const searchInput = bodyEl.querySelector('#cat-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        query = e.target.value;
        render();
      });
      if (keepFocusSearch) {
        searchInput.focus();
        if (selStart != null) searchInput.setSelectionRange(selStart, selStart);
      }
    }
    bodyEl.querySelector('#cat-status-filter')?.addEventListener('change', (e) => {
      statusFilter = e.target.value;
      render();
    });
    bodyEl.querySelector('#cat-photo-only')?.addEventListener('change', (e) => {
      onlyWithPhotos = Boolean(e.target.checked);
      render();
    });
    bodyEl.querySelector('#cat-export-btn')?.addEventListener('click', exportAuditJson);

    bodyEl.querySelector('#cat-detail-close')?.addEventListener('click', () => {
      selectedId = null;
      if (onHighlightHouse) onHighlightHouse(null);
      render();
    });
    bodyEl.querySelector('#cat-detail-go')?.addEventListener('click', () => {
      if (selectedItem && onTeleportHouse) onTeleportHouse(selectedItem);
    });
    bodyEl.querySelector('#cat-detail-status')?.addEventListener('change', (e) => {
      if (selectedItem) setReview(selectedItem.id, { status: e.target.value });
    });
    bodyEl.querySelector('#cat-detail-note')?.addEventListener('change', (e) => {
      if (selectedItem) setReview(selectedItem.id, { note: e.target.value.trim() });
    });

    bodyEl.querySelectorAll('.cat-street-head').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.getAttribute('data-street-key');
        if (expandedStreets.has(k)) expandedStreets.delete(k);
        else expandedStreets.add(k);
        render();
      });
    });
    bodyEl.querySelectorAll('.cat-row').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-house-id');
        const it = findItemById(id);
        if (!it) return;
        selectedId = id;
        if (onHighlightHouse) onHighlightHouse(it);
        if (onTeleportHouse) onTeleportHouse(it);
        render();
      });
    });
  };

  render();
  hydrateFromServer();
  return {
    render,
    open: () => {
      drawerEl.classList.add('open');
      render();
    },
    close: () => {
      drawerEl.classList.remove('open');
    },
    selectHouse: (id) => {
      activeTab = 'casas';
      selectedId = id;
      render();
    },
    openTab: (tab) => {
      activeTab = tab === 'auditoria' ? 'auditoria' : tab === 'genericos' ? 'genericos' : tab === 'aereo' ? 'aereo' : 'casas';
      drawerEl.classList.add('open');
      render();
    },
    getStats: () => {
      const inv = buildRealityInventory({ catalog, reviewStore: store });
      return {
        totalHouses: allItems.length,
        totalStreets: streets.length,
        withOfficialNumber: catalog?.withOfficialNumber ?? 0,
        highConfidence: catalog?.highConfidence ?? 0,
        syncState,
        done: countDone(allItems),
        auditTotal: auditSummary.total,
        auditCorrigidos: auditSummary.corrigidos,
        auditRevisao: auditSummary.revisao,
        landmarksFiel: inv.summary.landmarksFiel,
        landmarksGenerico: inv.summary.landmarksGenerico,
        housesGenerico: inv.summary.housesGenerico,
      };
    },
  };
}
