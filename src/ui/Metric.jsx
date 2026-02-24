import { useEffect, useState } from "react";

function toPct(label, value) {
  if (label.toLowerCase().includes("risk")) return Math.max(0, Math.min(100, 50 + value));
  if (label.toLowerCase().includes("progress")) return Math.max(0, Math.min(100, value));
  return Math.max(0, Math.min(100, value));
}

export default function Metric({ label, value }) {
  const [pct, setPct] = useState(0);

  useEffect(() => {
    const p = toPct(label, Number(value || 0));
    const t = setTimeout(() => setPct(p), 30);
    return () => clearTimeout(t);
  }, [label, value]);

  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="metricRow">
        <div className="metricLabel">{label}</div>
        <div className="metricValue">{value}</div>
      </div>
      <div className="bar">
        <div className="barFill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
