// Painel do Catálogo Oficial Numerado de Casas por Rua (Geoportal Itabira 230310 + CBGE + 1:1000)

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
  onTeleportHouse,
  onHighlightHouse,
  getPhotosForHouse,
}) {
  const store = loadReviewStore();
  let syncState = 'local'; // 'local' | 'synced' | 'saving'
  let syncTimer = null;
  let query = '';
  let statusFilter = 'todos';
  let onlyWithPhotos = false;
  let selectedId = null;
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

  const render = () => {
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
      selectedId = id;
      render();
    },
    getStats: () => ({
      totalHouses: allItems.length,
      totalStreets: streets.length,
      withOfficialNumber: catalog?.withOfficialNumber ?? 0,
      highConfidence: catalog?.highConfidence ?? 0,
      syncState,
      done: countDone(allItems),
    }),
  };
}
