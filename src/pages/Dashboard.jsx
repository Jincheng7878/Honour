import { useMemo, useState } from "react";
import Card from "../ui/Card.jsx";
import Button from "../ui/Button.jsx";

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

function fmtMoney(n) {
  const x = Number(n || 0);
  return x.toLocaleString(undefined, { maximumFractionDigits: 0 });
}

function fmtDate(t) {
  try {
    return new Date(t).toLocaleString();
  } catch {
    return "";
  }
}

function percentDone(stepIndex, total) {
  const d = total > 0 ? stepIndex / total : 0;
  return clamp(Math.round(d * 100), 0, 100);
}

function safeArr(v) {
  return Array.isArray(v) ? v : [];
}

function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function Sparkline({ points, height = 90 }) {
  const data = safeArr(points).filter((p) => Number.isFinite(p?.y));
  if (data.length < 2) {
    return (
      <div
        style={{
          height,
          borderRadius: 16,
          border: "1px solid rgba(11,18,32,.08)",
          background: "rgba(255,255,255,.86)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center"
        }}
      >
        <div className="small">Not enough data yet</div>
      </div>
    );
  }

  const w = 520;
  const h = height;
  const pad = 12;

  const ys = data.map((p) => p.y);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const span = maxY - minY || 1;

  const xs = data.map((_, i) => i);
  const minX = 0;
  const maxX = Math.max(...xs) || 1;

  const X = (i) => pad + (i - minX) * ((w - pad * 2) / (maxX - minX || 1));
  const Y = (v) => pad + (maxY - v) * ((h - pad * 2) / span);

  const d = data
    .map((p, i) => `${i === 0 ? "M" : "L"} ${X(i).toFixed(2)} ${Y(p.y).toFixed(2)}`)
    .join(" ");

  const area = `${d} L ${X(data.length - 1).toFixed(2)} ${(h - pad).toFixed(2)} L ${X(0).toFixed(
    2
  )} ${(h - pad).toFixed(2)} Z`;

  const last = data[data.length - 1]?.y;

  return (
    <div
      style={{
        borderRadius: 16,
        border: "1px solid rgba(11,18,32,.08)",
        background: "rgba(255,255,255,.86)",
        overflow: "hidden"
      }}
    >
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} style={{ display: "block" }}>
        <defs>
          <linearGradient id="gArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(47,107,255,.18)" />
            <stop offset="100%" stopColor="rgba(47,107,255,0)" />
          </linearGradient>
        </defs>

        <path d={area} fill="url(#gArea)" />
        <path d={d} fill="none" stroke="rgba(47,107,255,.95)" strokeWidth="2.5" strokeLinecap="round" />

        {data.map((p, i) => (
          <circle key={i} cx={X(i)} cy={Y(p.y)} r={i === data.length - 1 ? 4.2 : 2.6} fill="rgba(47,107,255,.95)" />
        ))}
      </svg>

      <div style={{ padding: 12, display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div className="small">Score trend</div>
        <div className="badge">Latest {Math.round(Number(last || 0))}</div>
      </div>
    </div>
  );
}

function MetricCard({ label, value, hint }) {
  return (
    <div
      style={{
        borderRadius: 18,
        border: "1px solid rgba(11,18,32,.08)",
        background: "rgba(255,255,255,.9)",
        padding: 14
      }}
    >
      <div className="small" style={{ marginBottom: 6 }}>
        {label}
      </div>
      <div style={{ fontSize: 20, fontWeight: 820, letterSpacing: "-0.02em" }}>{value}</div>
      {hint ? <div className="small" style={{ marginTop: 6, opacity: 0.86 }}>{hint}</div> : null}
    </div>
  );
}

export default function Dashboard({ run, onBack, onToast }) {
  const [tab, setTab] = useState("overview");

  const decisions = useMemo(() => safeArr(run?.decisions).slice().reverse(), [run]);
  const snapshots = useMemo(() => safeArr(run?.snapshots).slice().sort((a, b) => (a.at || 0) - (b.at || 0)), [run]);

  const scorePoints = useMemo(() => {
    if (!snapshots.length) return [];
    return snapshots.map((s) => ({ x: s.at, y: Number(s.score ?? 0) }));
  }, [snapshots]);

  const totalRounds = useMemo(() => {
    const n = Number(run?.stepsTotal || 0);
    if (n) return n;
    return Number(run?.scenarioSteps || 0) || 0;
  }, [run]);

  const currentRound = Number(run?.stepIndex || 0);
  const donePct = useMemo(() => percentDone(currentRound, totalRounds || Math.max(currentRound, 1)), [currentRound, totalRounds]);

  const state = run?.state || {};
  const lastUpdated = run?.updatedAt || run?.createdAt || Date.now();

  function exportRun() {
    const name = `manageit_run_${String(run?.id || "export").slice(0, 8)}.json`;
    downloadJson(name, run);
    onToast?.("Exported", "Run JSON downloaded.");
  }

  const latestScore = useMemo(() => {
    if (!snapshots.length) return Number(run?.lastScore ?? 0);
    return Number(snapshots[snapshots.length - 1]?.score ?? run?.lastScore ?? 0);
  }, [snapshots, run]);

  return (
    <div className="stack">
      <div
        className="hero"
        style={{
          padding: 18,
          borderRadius: 22,
          background: "rgba(255,255,255,.92)",
          border: "1px solid rgba(11,18,32,.08)"
        }}
      >
        <div className="row" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div style={{ minWidth: 260 }}>
            <div className="small" style={{ marginBottom: 6 }}>
              Dashboard
            </div>
            <div style={{ fontSize: 26, fontWeight: 900, letterSpacing: "-0.03em" }}>{run?.scenarioTitle || "Run"}</div>
            <div className="small" style={{ marginTop: 6 }}>
              Updated {fmtDate(lastUpdated)}
            </div>
          </div>

          <div className="row" style={{ gap: 10, flexWrap: "wrap", justifyContent: "flex-end" }}>
            <Button className="btnGhost" onClick={onBack}>Back</Button>
            <Button className="btnGhost" onClick={exportRun}>Export JSON</Button>
          </div>
        </div>

        <div style={{ marginTop: 14 }}>
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
            <div className="small">Completion</div>
            <div className="badge">{donePct}%</div>
          </div>
          <div
            style={{
              height: 10,
              borderRadius: 999,
              background: "rgba(11,18,32,.08)",
              overflow: "hidden"
            }}
          >
            <div
              style={{
                height: "100%",
                width: `${donePct}%`,
                background: "rgba(47,107,255,.95)",
                borderRadius: 999,
                transition: "width .25s ease"
              }}
            />
          </div>

          <div className="row" style={{ marginTop: 10, gap: 10, flexWrap: "wrap" }}>
            <span className="badge">Round {currentRound + 1}</span>
            <span className="badge">Score {Math.round(latestScore)}</span>
            {run?.pendingReviewId ? <span className="badge">Pending review</span> : null}
            {run?.status === "completed" ? <span className="badge">Completed</span> : null}
          </div>
        </div>
      </div>

      <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
        {[
          { k: "overview", t: "Overview" },
          { k: "log", t: "Decision log" }
        ].map((x) => (
          <button key={x.k} className={`pill ${tab === x.k ? "pillActive" : ""}`} onClick={() => setTab(x.k)}>
            {x.t}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="grid">
          <div className="stack">
            <Card
              title="Score trend"
              subtitle="Snapshot score after each approved round."
              hover={false}
            >
              <Sparkline points={scorePoints} height={110} />
            </Card>

            <Card
              title="Current metrics"
              subtitle="Live state at the latest step."
              hover={false}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  gap: 12
                }}
              >
                <MetricCard label="Week" value={`${state.week ?? 1} / ${state.weeksTotal ?? "—"}`} hint="Schedule position" />
                <MetricCard label="Spent" value={`£${fmtMoney(state.spent)}`} hint={`Budget £${fmtMoney(state.budget)}`} />
                <MetricCard label="Morale" value={state.morale ?? "—"} hint="Team sentiment" />
                <MetricCard label="Quality" value={state.quality ?? "—"} hint="Defects & standards" />
                <MetricCard label="Risk" value={state.risk ?? "—"} hint="Delivery uncertainty" />
                <MetricCard label="Scope" value={state.scope ?? "—"} hint="Feature ambition" />
              </div>
            </Card>

            <Card title="Outcome summary" hover={false}>
              <div className="stack">
                <div className="note">
                  {run?.lastExplanation
                    ? run.lastExplanation
                    : "No approved feedback yet. Submit your plan and get it reviewed to generate outcomes."}
                </div>

                <div className="row" style={{ justifyContent: "flex-end" }}>
                  <Button
                    className="btnGhost"
                    onClick={() => {
                      const txt = JSON.stringify(
                        {
                          scenario: run?.scenarioTitle,
                          score: Math.round(latestScore),
                          week: state.week,
                          spent: state.spent,
                          morale: state.morale,
                          quality: state.quality,
                          risk: state.risk,
                          scope: state.scope
                        },
                        null,
                        2
                      );
                      navigator.clipboard?.writeText(txt);
                      onToast?.("Copied", "Summary copied to clipboard.");
                    }}
                  >
                    Copy summary
                  </Button>
                </div>
              </div>
            </Card>
          </div>

          <div className="stack">
            <Card title="Recent decisions" subtitle="Most recent first." hover={false}>
              <div className="stack">
                {decisions.length === 0 && <div className="note">No decisions recorded yet.</div>}

                {decisions.slice(0, 6).map((d, idx) => (
                  <div
                    key={idx}
                    style={{
                      borderRadius: 18,
                      border: "1px solid rgba(11,18,32,.08)",
                      background: "rgba(255,255,255,.9)",
                      padding: 14
                    }}
                  >
                    <div className="row" style={{ justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                      <div style={{ fontWeight: 820, letterSpacing: "-0.02em" }}>{d.stepKey || "Round"}</div>
                      <div className="small">{fmtDate(d.at)}</div>
                    </div>

                    {d.inputText ? (
                      <div className="small" style={{ marginTop: 10, whiteSpace: "pre-wrap" }}>
                        {d.inputText}
                      </div>
                    ) : null}

                    {d.explanation ? (
                      <div className="note" style={{ marginTop: 10 }}>
                        {d.explanation}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </Card>

            <Card title="Export options" hover={false}>
              <div className="stack">
                <div className="small">
                  Use JSON export as evidence for your interim/final report (appendix). It captures plan text, feedback, and metrics.
                </div>
                <div className="row" style={{ justifyContent: "flex-end", gap: 10, flexWrap: "wrap" }}>
                  <Button className="btnPrimary" onClick={exportRun}>Download JSON</Button>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === "log" && (
        <div className="stack">
          <Card title="Decision log" subtitle="Full history, newest first." hover={false}>
            <div className="stack">
              {decisions.length === 0 && <div className="note">No decisions recorded yet.</div>}

              {decisions.map((d, idx) => (
                <div
                  key={idx}
                  style={{
                    borderRadius: 20,
                    border: "1px solid rgba(11,18,32,.08)",
                    background: "rgba(255,255,255,.9)",
                    padding: 16
                  }}
                >
                  <div className="row" style={{ justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                    <div style={{ fontWeight: 900, letterSpacing: "-0.02em" }}>
                      {d.stepKey || `Round ${idx + 1}`}
                    </div>
                    <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
                      {d.optionKey ? <span className="badge">{d.optionKey}</span> : null}
                      <span className="badge">{fmtDate(d.at)}</span>
                    </div>
                  </div>

                  {d.inputText ? (
                    <div style={{ marginTop: 12 }}>
                      <div className="small" style={{ opacity: 0.9, marginBottom: 6 }}>Plan</div>
                      <div className="note" style={{ whiteSpace: "pre-wrap" }}>{d.inputText}</div>
                    </div>
                  ) : null}

                  {d.explanation ? (
                    <div style={{ marginTop: 12 }}>
                      <div className="small" style={{ opacity: 0.9, marginBottom: 6 }}>Reviewer feedback</div>
                      <div className="note" style={{ whiteSpace: "pre-wrap" }}>{d.explanation}</div>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
