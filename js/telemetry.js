/**
 * Keystroke telemetry & latency tracking persisted separately per input scheme
 * ('zhuyin' and 'pinyin') in localStorage.
 */

const STORAGE_KEYS = {
  zhuyin: 'torabo_zhuyin_telemetry_v1',
  pinyin: 'torabo_pinyin_telemetry_v1',
};

function keyForScheme(scheme = 'zhuyin') {
  return STORAGE_KEYS[scheme] || STORAGE_KEYS.zhuyin;
}

// Load persisted per-symbol stats for a scheme from localStorage safely.
export function loadTelemetry(scheme = 'zhuyin') {
  try {
    const raw = localStorage.getItem(keyForScheme(scheme));
    if (!raw) return createEmptyTelemetry();
    const parsed = JSON.parse(raw);
    return {
      symbols: parsed.symbols || {},
      sessions: parsed.sessions || [],
    };
  } catch {
    return createEmptyTelemetry();
  }
}

export function createEmptyTelemetry() {
  return {
    symbols: {},
    sessions: [],
  };
}

export function saveTelemetry(store, scheme = 'zhuyin') {
  try {
    localStorage.setItem(keyForScheme(scheme), JSON.stringify(store));
  } catch {
    // Ignore storage quota errors in private browsing.
  }
}

export function resetTelemetry(scheme = 'zhuyin') {
  const empty = createEmptyTelemetry();
  saveTelemetry(empty, scheme);
  return empty;
}

/**
 * Record one completed or missed stroke into the scheme's persistent store.
 */
export function recordStrokeTelemetry(store, { symbol, layer, latencyMs, hadError }) {
  if (!symbol) return;
  if (!store.symbols[symbol]) {
    store.symbols[symbol] = {
      symbol,
      layer,
      hits: 0,
      errors: 0,
      totalMs: 0,
      samples: 0,
    };
  }
  const entry = store.symbols[symbol];
  entry.layer = layer;
  if (hadError) {
    entry.errors += 1;
  } else {
    entry.hits += 1;
    // Clamp extreme pause outliers (> 4s) so idle thinking does not skew averages.
    if (latencyMs > 0 && latencyMs <= 4000) {
      entry.totalMs += latencyMs;
      entry.samples += 1;
    }
  }
}

/**
 * Compute aggregate metrics: L0/L1 avg ms, Layer-1 penalty, fastest/slowest symbol, and weak list.
 */
export function summarizeTelemetry(store) {
  let l0Ms = 0;
  let l0Samples = 0;
  let l1Ms = 0;
  let l1Samples = 0;
  const weakList = [];
  const speedList = [];

  for (const entry of Object.values(store.symbols)) {
    const avgMs = entry.samples > 0 ? Math.round(entry.totalMs / entry.samples) : 0;
    const totalAttempts = entry.hits + entry.errors;
    const errorRate = totalAttempts > 0 ? entry.errors / totalAttempts : 0;

    if (entry.layer === 0) {
      l0Ms += entry.totalMs;
      l0Samples += entry.samples;
    } else if (entry.layer >= 1) {
      l1Ms += entry.totalMs;
      l1Samples += entry.samples;
    }

    if (entry.samples >= 2) {
      speedList.push({ symbol: entry.symbol, avgMs });
    }

    if (totalAttempts >= 2) {
      // Combine normalized latency and error rate into a single weakness score.
      const weakness = errorRate * 1000 + avgMs;
      weakList.push({
        symbol: entry.symbol,
        layer: entry.layer,
        avgMs,
        errorRate,
        hits: entry.hits,
        errors: entry.errors,
        weakness,
      });
    }
  }

  weakList.sort((a, b) => b.weakness - a.weakness);
  speedList.sort((a, b) => a.avgMs - b.avgMs);

  const l0AvgMs = l0Samples > 0 ? Math.round(l0Ms / l0Samples) : null;
  const l1AvgMs = l1Samples > 0 ? Math.round(l1Ms / l1Samples) : null;
  const layerPenaltyMs = (l0AvgMs !== null && l1AvgMs !== null) ? l1AvgMs - l0AvgMs : null;

  return {
    l0AvgMs,
    l1AvgMs,
    layerPenaltyMs,
    fastestSymbol: speedList[0] || null,
    slowestSymbol: speedList.length > 1 ? speedList[speedList.length - 1] : null,
    weakSymbols: weakList,
    bySymbol: store.symbols,
  };
}
