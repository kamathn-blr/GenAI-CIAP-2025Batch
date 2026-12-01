"use client";

import { Trash2, TrendingDown, TrendingUp, Minus } from "lucide-react";

export type Measurement = {
  id: string;
  metric_key: string;
  metric_label: string;
  value: number;
  unit: string;
  measured_at: string | null;
  reference_range: string | null;
  source: "report" | "manual" | "profile";
  created_at: string;
};

function fmtDate(d: string | null, fallback: string) {
  const date = new Date(d ?? fallback);
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function fmtNum(n: number) {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const w = 140, h = 40, pad = 4;
  const min = Math.min(...values), max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${pad + (i * (w - pad * 2)) / (values.length - 1)},${h - pad - ((v - min) / span) * (h - pad * 2)}`);
  const last = pts[pts.length - 1].split(",");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Trend line">
      <polyline points={pts.join(" ")} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="3.5" fill="var(--accent)" />
    </svg>
  );
}

export function Trends({ measurements, onDelete }: { measurements: Measurement[]; onDelete?: (id: string) => void }) {
  if (!measurements.length) return <p>No measurements yet. Add a vital or confirm values from a report and your trends will appear here.</p>;

  const groups = new Map<string, Measurement[]>();
  for (const m of measurements) {
    const list = groups.get(m.metric_key) ?? [];
    list.push(m);
    groups.set(m.metric_key, list);
  }
  const key = (m: Measurement) => (m.measured_at ?? m.created_at.slice(0, 10)) + m.created_at;

  return (
    <div className="hm-trend-grid">
      {[...groups.entries()].map(([metric, list]) => {
        const sorted = [...list].sort((a, b) => key(a).localeCompare(key(b)));
        const latest = sorted[sorted.length - 1];
        const prev = sorted.length > 1 ? sorted[sorted.length - 2] : null;
        const delta = prev ? latest.value - prev.value : null;
        const Icon = delta === null || delta === 0 ? Minus : delta > 0 ? TrendingUp : TrendingDown;
        return (
          <article className="hm-trend-card" key={metric}>
            <div className="hm-trend-head">
              <strong>{latest.metric_label}</strong>
              <span className="hm-trend-unit">{latest.unit}</span>
            </div>
            <div className="hm-trend-values">
              <div>
                <small>Now · {fmtDate(latest.measured_at, latest.created_at)}</small>
                <div className="hm-trend-big">{fmtNum(latest.value)}</div>
              </div>
              <div>
                <small>{prev ? `Previous · ${fmtDate(prev.measured_at, prev.created_at)}` : "Previous"}</small>
                <div className="hm-trend-prev">{prev ? fmtNum(prev.value) : "—"}</div>
              </div>
              {delta !== null && (
                <div className="hm-trend-delta" title="Change since previous">
                  <Icon size={16} /> {delta > 0 ? "+" : ""}
                  {fmtNum(delta)}
                </div>
              )}
            </div>
            <Sparkline values={sorted.map((s) => s.value)} />
            {latest.reference_range && <small>Reference range: {latest.reference_range}</small>}
            <details>
              <summary>History ({sorted.length})</summary>
              <ul className="hm-history">
                {[...sorted].reverse().map((s) => (
                  <li key={s.id}>
                    <span>{fmtDate(s.measured_at, s.created_at)}</span>
                    <b>
                      {fmtNum(s.value)} {s.unit}
                    </b>
                    <em>{s.source === "report" ? "report" : s.source === "profile" ? "profile" : "manual"}</em>
                    {onDelete && (
                      <button className="hm-icon-btn" onClick={() => onDelete(s.id)} aria-label="Delete reading" title="Delete reading">
                        <Trash2 size={14} />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          </article>
        );
      })}
    </div>
  );
}
