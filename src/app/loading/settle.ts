/**
 * Waits until the renderer has taken in what it asks for: every model answered, then a stretch with no
 * long frame, which puts the parse and the first compile behind. The renderer says neither itself.
 */
const QUIET_MS = 250;
const LONG_FRAME_MS = 60;
const CAP_MS = 8000;

/** Call before the renderer is made; call the result after. `report` gets 0..1. */
export function watchRenderer(urls: readonly string[]): (report: (share: number) => void) => Promise<void> {
  const waiting = new Set(urls.map((url) => new URL(url, document.baseURI).href));
  const seen = new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) waiting.delete(entry.name);
  });
  seen.observe({ type: 'resource' });
  return (report) =>
    new Promise((resolve) => {
      const started = performance.now();
      let last = started;
      let calmSince = started;
      const frame = () => {
        const now = performance.now();
        if (waiting.size > 0 || now - last > LONG_FRAME_MS) calmSince = now;
        last = now;
        report(Math.min(0.9, (now - started) / 2000));
        if (now - calmSince < QUIET_MS && now - started < CAP_MS) return void requestAnimationFrame(frame);
        seen.disconnect();
        resolve();
      };
      requestAnimationFrame(frame);
    });
}
