const GOLD_CATALYST_REGEX = /(cpi|nfp|non-farm|fomc|powell|fed |ppi|pce|gdp|retail sales|unemployment|jobless|ism|jolts|interest rate|federal funds|treasury)/i;
module.exports = async function calendar(now) {
  const collected = [];
  let activeSource = 'TradingView Live US Economic Calendar';

  // Prefer the rolling US calendar.
  try {
    const fromIso = new Date(now - 24 * 60 * 60 * 1000).toISOString();
    const toIso = new Date(now + 7 * 24 * 60 * 60 * 1000).toISOString();
    const tvCalUrl = `https://economic-calendar.tradingview.com/events?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}&countries=US`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const r = await fetch(tvCalUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; GOLDXGoldQuant/2.0)',
        Origin: 'https://www.tradingview.com',
        Referer: 'https://www.tradingview.com/',
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (r.ok) {
      const payload = await r.json();
      const rawList = Array.isArray(payload?.result) ? payload.result : [];
      for (const item of rawList) {
        if (!item || item.country !== 'US') continue;
        const importance = Number(item.importance);
        const impact = importance >= 1 ? 'High' : importance === 0 ? 'Medium' : 'Low';
        if (impact !== 'High' && impact !== 'Medium') continue;
        const ts = Date.parse(item.date);
        if (!Number.isFinite(ts) || ts < now-86400000 || ts > now+7*86400000) continue;
        const title = String(item.title || item.indicator || 'USD Economic Release').slice(0, 120);
        const unit = typeof item.unit === 'string' ? item.unit : '';
        const formatVal = (v) =>
          v === null || v === undefined || v === '' ? '—' : `${v}${unit}`.slice(0, 32);

        collected.push({
          id: String(item.id || `${ts}_${title.replace(/[^a-zA-Z0-9]/g, '').slice(0, 24)}`).slice(0, 64),
          title,
          country: 'USD',
          impact,
          timestampMs: ts,
          dateIso: new Date(ts).toISOString(),
          forecast: formatVal(item.forecast),
          previous: formatVal(item.previous),
          isGoldCatalyst: GOLD_CATALYST_REGEX.test(title) || impact === 'High',
        });
      }
    }
  } catch {}

  // Secondary fallback: ForexFactory weekly feed
  if (!collected.some(e=>e.timestampMs>=now)) {
    collected.length=0;
    activeSource = 'ForexFactory Live USD Calendar';
    const ffUrls = ['https://nfs.faireconomy.media/ff_calendar_thisweek.json'];
    for (const url of ffUrls) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3000);
        const r = await fetch(url, {
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; GOLDXGoldQuant/2.0)' },
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (r.ok) {
          const rawList = await r.json();
          if (Array.isArray(rawList)) {
            for (const item of rawList) {
              if (!item || item.country !== 'USD') continue;
              const impact = item.impact === 'High' ? 'High' : item.impact === 'Medium' ? 'Medium' : 'Low';
              if (impact !== 'High' && impact !== 'Medium') continue;
              const ts = Date.parse(item.date);
              if (!Number.isFinite(ts) || ts < now-86400000 || ts > now+7*86400000) continue;
              const title = String(item.title || 'USD Economic Release').slice(0, 120);
              collected.push({
                id: `${ts}_${title.replace(/[^a-zA-Z0-9]/g, '').slice(0, 24)}`,
                title,
                country: 'USD',
                impact,
                timestampMs: ts,
                dateIso: new Date(ts).toISOString(),
                forecast: String(item.forecast || '—').slice(0, 32),
                previous: String(item.previous || '—').slice(0, 32),
                isGoldCatalyst: GOLD_CATALYST_REGEX.test(title) || impact === 'High',
              });
            }
          }
        }
      } catch {}
    }
  }

  if (collected.some(e=>e.timestampMs>=now)) {
    const uniqueMap = new Map();
    for (const ev of collected) {
      uniqueMap.set(ev.id, ev);
    }
    const sorted = Array.from(uniqueMap.values()).sort((a, b) => a.timestampMs - b.timestampMs);
    return {events:sorted, fetchedAt:now, source:activeSource};
  }
  return null;
};
