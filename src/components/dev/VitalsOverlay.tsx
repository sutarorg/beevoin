"use client";

import { useEffect, useState } from "react";

/**
 * QA-only live Core Web Vitals readout (PerformanceObserver). Rendered only when
 * NEXT_PUBLIC_VITALS_DEBUG=1 at build time. CLS uses the standard 1s/5s session-window rule;
 * INP is approximated as the longest interaction (event timing) — fine for small interaction counts.
 */
export function VitalsOverlay() {
  const [m, setM] = useState({ ttfb: 0, fcp: 0, lcp: 0, cls: 0, inp: 0, n: 0 });
  useEffect(() => {
    const obs: PerformanceObserver[] = [];
    const on = (type: string, cb: (e: PerformanceEntry[]) => void, extra: Record<string, unknown> = {}) => {
      try {
        const o = new PerformanceObserver((l) => cb(l.getEntries()));
        o.observe({ type, buffered: true, ...extra } as PerformanceObserverInit);
        obs.push(o);
      } catch {}
    };
    on("navigation", (es) => {
      const nav = es[0] as PerformanceNavigationTiming | undefined;
      if (nav) setM((p) => ({ ...p, ttfb: nav.responseStart }));
    });
    on("paint", (es) => es.forEach((e) => e.name === "first-contentful-paint" && setM((p) => ({ ...p, fcp: e.startTime }))));
    on("largest-contentful-paint", (es) => setM((p) => ({ ...p, lcp: es[es.length - 1].startTime })));
    let win = 0, winStart = 0, last = 0, maxWin = 0;
    on("layout-shift", (es) => {
      for (const e of es as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
        if (e.hadRecentInput) continue;
        if (e.startTime - last > 1000 || e.startTime - winStart > 5000) { win = 0; winStart = e.startTime; }
        win += e.value; last = e.startTime; maxWin = Math.max(maxWin, win);
      }
      setM((p) => ({ ...p, cls: maxWin }));
    });
    on("event", (es) => {
      for (const e of es as (PerformanceEntry & { interactionId?: number })[]) {
        if (!e.interactionId) continue;
        setM((p) => ({ ...p, inp: Math.max(p.inp, e.duration), n: p.n + 1 }));
      }
    }, { durationThreshold: 16 });
    return () => obs.forEach((o) => o.disconnect());
  }, []);
  return (
    <div data-vitals style={{ position: "fixed", right: 8, bottom: 8, zIndex: 9999, background: "#0e0b2b", color: "#fff", font: "12px/1.5 monospace", padding: "8px 10px", borderRadius: 8, pointerEvents: "none" }}>
      <div>TTFB {Math.round(m.ttfb)}ms</div>
      <div>FCP {Math.round(m.fcp)}ms</div>
      <div>LCP {Math.round(m.lcp)}ms</div>
      <div>CLS {m.cls.toFixed(3)}</div>
      <div>INP~ {m.n ? `${Math.round(m.inp)}ms` : "<16ms or none"}</div>
    </div>
  );
}
