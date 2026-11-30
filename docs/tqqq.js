(() => {
  const panel = document.getElementById('us-market');
  const api = 'https://vector-jpy-trend.kensuke5704.chatgpt.site/api/market/quote';
  const refreshMs = 30_000;
  const supported = new Set(['TQQQ', 'SOXL', 'VIX']);
  const snapshots = new Map();
  const pending = new Set();
  let active;

  const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  const sessionDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York', year: 'numeric', month: 'short', day: 'numeric',
  });
  const monthDate = new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit',
  });
  const quoteTime = new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  });
  const percent = value => Number.isFinite(value) ? value.toFixed(1) + '%' : '—';

  function draw(series, symbol) {
    const prices = series.map(point => point.price);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const interval = (max - min) / 4 || Math.max(max / 10, 0.1);
    const base = 10 ** Math.floor(Math.log10(interval));
    const step = [1, 2, 5, 10].find(unit => unit * base >= interval) * base;
    const lo = Math.floor(min / step) * step;
    const hi = Math.max(Math.ceil(max / step) * step, lo + step);
    const x = index => 155 + index * 745 / Math.max(series.length - 1, 1);
    const y = price => 420 - (price - lo) / (hi - lo) * 390;
    const path = series.map((point, index) => (index ? 'L' : 'M') + x(index) + ' ' + y(point.price)).join(' ');
    const priceLabel = new Intl.NumberFormat('en-US', {
      ...(symbol !== 'VIX' && { style: 'currency', currency: 'USD' }),
      minimumFractionDigits: 0, maximumFractionDigits: step < 1 ? 2 : 0,
    });
    const grid = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, index) => {
      const value = lo + index * step;
      return '<line class="tqqq-guide" x1="155" y1="' + y(value) + '" x2="900" y2="' + y(value) + '"/>'
        + '<text class="tqqq-axis-label" text-anchor="end" x="120" y="' + (y(value) + 6) + '">' + priceLabel.format(value) + '</text>';
    }).join('');
    const months = [];
    series.forEach((point, index) => {
      const label = monthDate.format(point.time);
      if (months.at(-1)?.label !== label) months.push({ label, index });
    });
    const labels = [];
    for (const month of months) {
      if (!labels.length || x(month.index) - x(labels.at(-1).index) >= 140) labels.push(month);
    }
    const ticks = labels.map(({ label, index }) =>
      '<text class="tqqq-axis-label" text-anchor="' + (index === 0 ? 'start' : 'middle') + '" x="' + x(index) + '" y="445">' + label + '</text>',
    ).join('');
    return '<svg class="tqqq-chart" viewBox="0 0 1000 460" role="img" aria-label="' + symbol + ' daily chart">'
      + grid + '<path class="tqqq-axis" d="M155 30V420H900"/><path class="tqqq-line" d="' + path + '"/>' + ticks + '</svg>';
  }

  function card(label, value, detail, tone = '') {
    return '<div class="tqqq-key ' + tone + '"><span class="label">' + label + '</span><strong>' + value
      + '</strong><small>' + detail + '</small></div>';
  }

  function render(symbol, snapshot) {
    const { quote, latest, ath, maximumDrawdown, currentDrawdown, changePercent, series } = snapshot;
    const isVix = symbol === 'VIX';
    const title = isVix ? 'VIX · 恐怖指数' : symbol;
    const reading = quote ?? latest;
    const readingTime = quote ? quoteTime.format(quote.time) + ' JST' : sessionDate.format(latest.time);
    const high = Math.max(...series.map(point => point.price));
    const cards = card(quote ? 'LATEST QUOTE' : isVix ? 'LATEST CLOSE' : 'LATEST ADJUSTED CLOSE',
      isVix ? reading.price.toFixed(2) : money.format(reading.price), readingTime)
      + (isVix
        ? card('CHANGE VS PRIOR CLOSE', (changePercent > 0 ? '+' : '') + percent(changePercent), 'Previous trading session')
          + card('HIGH · LAST 180 SESSIONS', high.toFixed(2), 'Daily closes')
        : card('CURRENT DRAWDOWN FROM ATH', percent(currentDrawdown * 100),
          'ATH ' + money.format(ath.price) + ' · ' + sessionDate.format(ath.time), currentDrawdown < 0 ? 'tqqq-negative' : '')
          + card('MAX DRAWDOWN SINCE INCEPTION', percent(maximumDrawdown.value * 100),
            sessionDate.format(maximumDrawdown.peak.time) + ' → ' + sessionDate.format(maximumDrawdown.trough.time), 'tqqq-negative'));

    panel.innerHTML = '<p class="label market-title">' + title + ' · MARKET OVERVIEW</p>'
      + '<section class="tqqq-hero">' + cards + '</section><section class="tqqq-panel">'
      + '<div class="label">' + symbol + ' · LAST 180 TRADING SESSIONS</div>' + draw(series, symbol)
      + '<div class="tqqq-note">Yahoo Finance · Provider delay may apply · Refreshes every 30 seconds'
      + (isVix ? ' · Daily index closes' : ' · Chart and drawdowns use daily adjusted prices')
      + '</div><div class="tqqq-note" role="status" hidden></div></section>';
  }

  async function load(symbol) {
    if (pending.has(symbol)) return;
    pending.add(symbol);
    try {
      const response = await fetch(api + '?symbol=' + symbol, {
        cache: 'no-store', signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw Error('Provider unavailable');
      const snapshot = await response.json();
      if (snapshot.symbol !== symbol || !snapshot.series?.length) throw Error('Invalid snapshot');
      if (symbol === active) render(symbol, snapshot);
      snapshots.set(symbol, snapshot);
    } catch {
      if (symbol !== active) return;
      const status = panel.querySelector('[role="status"]');
      status.hidden = false;
      status.textContent = snapshots.has(symbol)
        ? 'Refresh unavailable. Showing the last received data.'
        : symbol + ' data is temporarily unavailable. Retrying automatically.';
    } finally {
      pending.delete(symbol);
    }
  }

  addEventListener('market:view', event => {
    const symbol = event.detail.toUpperCase();
    active = supported.has(symbol) ? symbol : null;
    if (!active) return;
    if (snapshots.has(symbol)) render(symbol, snapshots.get(symbol));
    else panel.innerHTML = '<div class="tqqq-loading" role="status">Loading ' + symbol + ' market data…</div>';
    load(symbol);
  });
  setInterval(() => { if (active && !document.hidden) load(active); }, refreshMs);
  document.addEventListener('visibilitychange', () => { if (active && !document.hidden) load(active); });
})();
