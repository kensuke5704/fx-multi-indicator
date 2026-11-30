const symbols = {
  TQQQ: { yahoo: "TQQQ", adjusted: true },
  SOXL: { yahoo: "SOXL", adjusted: true },
  VIX: { yahoo: "^VIX", adjusted: false },
} as const;

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "no-store",
};
const sessionDate = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York" });
type Point = { time: number; price: number };

export async function OPTIONS() {
  return new Response(null, { headers });
}

export async function GET(request: Request) {
  const symbol = new URL(request.url).searchParams.get("symbol")?.toUpperCase() ?? "TQQQ";
  if (symbol !== "TQQQ" && symbol !== "SOXL" && symbol !== "VIX") {
    return Response.json({ error: "Unsupported market symbol" }, { status: 400, headers });
  }

  try {
    const { yahoo, adjusted } = symbols[symbol];
    const response = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahoo)}?range=max&interval=1d&events=div%2Csplits`,
      { headers: { "User-Agent": "Mozilla/5.0" }, next: { revalidate: 30 } },
    );
    if (!response.ok) throw Error("Provider unavailable");
    const { chart } = await response.json();
    const result = chart.result[0];
    const close = result.indicators.quote[0].close;
    const adjustedClose = adjusted ? result.indicators.adjclose?.[0]?.adjclose ?? close : close;
    const series: Point[] = result.timestamp
      .map((time: number, index: number) => ({
        time: time * 1000,
        price: adjustedClose[index] ?? close[index],
      }))
      .filter((point: Point) => Number.isFinite(point.price) && point.price > 0);
    const latest = series.at(-1);
    if (!latest) throw Error("Empty history");

    let ath = series[0];
    let maximumDrawdown = { value: 0, peak: ath, trough: ath };
    for (const point of series) {
      if (point.price > ath.price) ath = point;
      const value = point.price / ath.price - 1;
      if (value < maximumDrawdown.value) maximumDrawdown = { value, peak: ath, trough: point };
    }

    const { regularMarketPrice, regularMarketTime } = result.meta;
    const validQuote = Number.isFinite(regularMarketPrice) && regularMarketPrice > 0
      && Number.isFinite(regularMarketTime) && regularMarketTime * 1000 >= latest.time;
    const quote = validQuote
      ? { price: regularMarketPrice as number, time: regularMarketTime * 1000 }
      : null;
    const priorSession = quote && sessionDate.format(quote.time) !== sessionDate.format(latest.time)
      ? latest : series.at(-2);
    const changePercent = priorSession ? (latest.price / priorSession.price - 1) * 100 : null;
    const vixChange = priorSession && quote ? (quote.price / priorSession.price - 1) * 100 : changePercent;

    return Response.json({
      symbol, quote, latest, ath, currentDrawdown: latest.price / ath.price - 1,
      maximumDrawdown, series: series.slice(-180), changePercent: vixChange,
      updatedAt: new Date().toISOString(), source: "Yahoo Finance · provider delay may apply",
    }, { headers });
  } catch {
    return Response.json({ error: `${symbol} data temporarily unavailable` }, { status: 503, headers });
  }
}
