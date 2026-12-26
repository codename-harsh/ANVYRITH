// Counts requests per minute in this server instance's memory. It slows abuse
// down, but separate instances do not share their counts.
export function limiter(clock = Date.now) {
  const windows = new Map<string, { until: number; count: number }>();
  return function limited(id: string, max: number) {
    const now = clock();
    for (const [key, row] of windows) if (row.until <= now) windows.delete(key);
    const row = windows.get(id) ?? { until: now + 60000, count: 0 };
    windows.set(id, row);
    return ++row.count > max;
  };
}
