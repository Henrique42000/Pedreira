export function computeBearingDeg(lat1, lon1, lat2, lon2) {
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function wrapYawDeg(headingDeg, h0Deg) {
  const raw = ((headingDeg - h0Deg) % 360 + 540) % 360 - 180;
  return Object.is(raw, -0) ? 0 : raw;
}

export function formatSvDate(dateArr) {
  if (!Array.isArray(dateArr) || !dateArr.length) return '';
  const yr = Number(dateArr[0]);
  const mo = Number(dateArr[1]);
  if (!Number.isFinite(yr)) return '';
  if (!Number.isFinite(mo) || mo < 1 || mo > 12) return String(yr);
  return `${yr}-${String(mo).padStart(2, '0')}`;
}

export function parsePhotometaRoot(root) {
  if (!root || !Array.isArray(root)) return null;
  const panoId = root[1]?.[1] || '';
  const plat = Number(root[5]?.[0]?.[1]?.[0]?.[2]);
  const plon = Number(root[5]?.[0]?.[1]?.[0]?.[3]);
  const h0 = Number(root[5]?.[0]?.[1]?.[2]?.[0]);
  if (!panoId || !Number.isFinite(plat) || !Number.isFinite(plon)) return null;

  const date = formatSvDate(root[6]?.[7]);
  const addr = String(root[3]?.[2]?.[0]?.[0] || '');
  const neighbors = (root[5]?.[0]?.[3]?.[0] || [])
    .map((n) => ({
      pid: n?.[0]?.[1] || '',
      lat: Number(n?.[2]?.[0]?.[2]),
      lon: Number(n?.[2]?.[0]?.[3]),
      h0: Number(n?.[2]?.[2]?.[0]),
    }))
    .filter((n) => n.pid && Number.isFinite(n.lat) && Number.isFinite(n.lon));

  const hist = (root[5]?.[0]?.[8] || [])
    .map((h) => {
      const idx = h?.[0];
      const yr = Number(h?.[1]?.[0]);
      const mo = Number(h?.[1]?.[1]);
      const nb = Number.isInteger(idx) ? neighbors[idx] : null;
      if (!nb?.pid || !Number.isFinite(yr)) return null;
      return {
        panoId: nb.pid,
        year: yr,
        month: Number.isFinite(mo) ? mo : null,
        date: formatSvDate([yr, mo]),
        lat: nb.lat,
        lon: nb.lon,
      };
    })
    .filter(Boolean);

  return {
    panoId,
    plat,
    plon,
    h0: Number.isFinite(h0) ? h0 : 0,
    date,
    addr,
    neighbors,
    hist,
  };
}

export function distMetersApprox(lat1, lon1, lat2, lon2) {
  return Math.hypot((lat2 - lat1) * 111320, (lon2 - lon1) * 104800);
}

export function buildHistoryItems(primaryMeta, extraNeighborMetas = [], targetLat = null, targetLon = null, maxDistM = 48) {
  if (!primaryMeta?.panoId) return [];
  const tLat = Number.isFinite(targetLat) ? targetLat : primaryMeta.plat;
  const tLon = Number.isFinite(targetLon) ? targetLon : primaryMeta.plon;
  const seen = new Map();

  const addItem = (panoId, plat, plon, date, angleType) => {
    if (!panoId || seen.has(panoId)) return;
    const dist = distMetersApprox(tLat, tLon, plat, plon);
    if (dist > maxDistM) return;
    const heading = Math.round(dist > 1.8 ? computeBearingDeg(plat, plon, tLat, tLon) : primaryMeta.h0);
    const yrMatch = String(date || '').match(/(19|20)\d{2}/);
    seen.set(panoId, {
      panoId,
      date: date || '',
      year: yrMatch ? yrMatch[0] : 'Atual',
      lat: Number(plat.toFixed(6)),
      lon: Number(plon.toFixed(6)),
      distM: Math.round(dist * 10) / 10,
      heading,
      angleType,
      previewUrl: `/api/streetview-facade?pano=${encodeURIComponent(panoId)}&lat=${plat.toFixed(6)}&lon=${plon.toFixed(6)}&targetLat=${tLat.toFixed(6)}&targetLon=${tLon.toFixed(6)}&heading=${heading}`,
    });
  };

  addItem(primaryMeta.panoId, primaryMeta.plat, primaryMeta.plon, primaryMeta.date, 'frontal');
  for (const h of primaryMeta.hist || []) {
    addItem(h.panoId, h.lat, h.lon, h.date, 'historico');
  }
  for (const nm of extraNeighborMetas || []) {
    if (!nm?.panoId) continue;
    addItem(nm.panoId, nm.plat, nm.plon, nm.date, 'obliquo');
    for (const h of nm.hist || []) {
      addItem(h.panoId, h.lat, h.lon, h.date, 'obliquo_historico');
    }
  }

  return [...seen.values()].sort(
    (a, b) => String(b.date || b.year).localeCompare(String(a.date || a.year)) || a.distM - b.distM
  );
}
