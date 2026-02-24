import { useMemo, useState } from "react";
import Card from "../ui/Card.jsx";
import Button from "../ui/Button.jsx";
import { scenarios } from "../core/scenarios.js";

function fmtDate(t) {
  try {
    return new Date(t).toLocaleString();
  } catch {
    return "";
  }
}

function fmtScore(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return (Math.round(n * 10) / 10).toFixed(1);
}

function statusBadge(run) {
  if (run?.status === "completed") return { text: "Completed", tone: "ok" };
  if (run?.pendingReviewId) return { text: "Pending review", tone: "warn" };
  return { text: "In progress", tone: "neutral" };
}

function Badge({ text, tone = "neutral" }) {
  const style =
    tone === "ok"
      ? { background: "rgba(16,185,129,.12)", border: "1px solid rgba(16,185,129,.25)", color: "rgba(6,95,70,.95)" }
      : tone === "warn"
      ? { background: "rgba(245,158,11,.12)", border: "1px solid rgba(245,158,11,.25)", color: "rgba(146,64,14,.95)" }
      : { background: "rgba(11,18,32,.06)", border: "1px solid rgba(11,18,32,.10)", color: "rgba(11,18,32,.72)" };

  return (
    <span
      style={{
        ...style,
        padding: "6px 10px",
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 760,
        letterSpacing: "-0.01em"
      }}
    >
      {text}
    </span>
  );
}

function Divider() {
  return <div style={{ height: 1, background: "rgba(11,18,32,.08)", margin: "12px 0" }} />;
}

export default function Home({ runs, onStart, onOpen, onDelete, onClone }) {
  const [panel, setPanel] = useState(false);
  const [help, setHelp] = useState(false);

  const list = useMemo(() => (Array.isArray(runs) ? runs : []), [runs]);

  return (
    <div className="stack">
      <div
        style={{
          borderRadius: 22,
          border: "1px solid rgba(11,18,32,.08)",
          background: "rgba(255,255,255,.92)",
          padding: 18
        }}
      >
        <div className="row" style={{ justifyContent: "space-between", gap: 14, flexWrap: "wrap" }}>
          <div style={{ minWidth: 260 }}>
            <div className="small" style={{ marginBottom: 6, opacity: 0.7 }}>
              Manage-IT
            </div>
            <div style={{ fontSize: 30, fontWeight: 920, letterSpacing: "-0.04em" }}>
              Project decision simulator
            </div>
            <div className="p" style={{ marginTop: 8, maxWidth: 680 }}>
              Draft a plan, submit for review, and track impact across schedule, budget, quality, risk, and team morale.
            </div>
          </div>

          <div className="row" style={{ gap: 10, flexWrap: "wrap", justifyContent: "flex-end" }}>
            <Button className="btnPrimary" onClick={() => setPanel(true)}>
              New run
            </Button>
            <Button className="btnGhost" onClick={() => setHelp((v) => !v)}>
              {help ? "Hide help" : "Help"}
            </Button>
          </div>
        </div>

        {help && (
          <div style={{ marginTop: 14 }}>
            <Divider />
            <div className="small" style={{ lineHeight: 1.65 }}>
              Workflow: write → submit → reviewer approves → metrics update → next step.
              <br />
              Admin review is protected by an access code. Attachments are supported per submission.
            </div>
          </div>
        )}
      </div>

      <div className="grid">
        <div className="stack">
          <Card
            title="Runs"
            subtitle="Continue where you left off."
            right={<span className="badge">{list.length}</span>}
            hover={false}
          >
            <div className="stack">
              {list.length === 0 && (
                <div className="note">
                  No runs yet. Create one to begin.
                </div>
              )}

              {list.map((r) => {
                const b = statusBadge(r);
                return (
                  <div
                    key={r.id}
                    style={{
                      borderRadius: 18,
                      border: "1px solid rgba(11,18,32,.08)",
                      background: "rgba(255,255,255,.9)",
                      padding: 14
                    }}
                  >
                    <div className="row" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                      <div style={{ minWidth: 240 }}>
                        <div style={{ fontWeight: 900, letterSpacing: "-0.02em" }}>
                          {r.scenarioTitle || "Run"}
                        </div>
                        <div className="small" style={{ marginTop: 6, opacity: 0.85 }}>
                          Step {Number(r.stepIndex || 0) + 1}
                          {" · "}
                          Updated {fmtDate(r.updatedAt || r.createdAt)}
                          {" · "}
                          Score {fmtScore(r.lastScore)}
                        </div>
                      </div>

                      <div className="row" style={{ gap: 10, flexWrap: "wrap", justifyContent: "flex-end" }}>
                        <Badge text={b.text} tone={b.tone} />
                        <Button className="btnPrimary" onClick={() => onOpen?.(r.id)}>
                          Open
                        </Button>
                        <Button className="btnGhost" onClick={() => onClone?.(r.id)}>
                          Duplicate
                        </Button>
                        <Button className="btnGhost" onClick={() => onDelete?.(r.id)}>
                          Delete
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        <div className="stack">
          <Card
            title="Scenarios"
            subtitle="Start a new run."
            hover={false}
          >
            <div className="stack">
              {scenarios.map((s) => (
                <div
                  key={s.id}
                  style={{
                    borderRadius: 18,
                    border: "1px solid rgba(11,18,32,.08)",
                    background: "rgba(255,255,255,.9)",
                    padding: 14
                  }}
                >
                  <div style={{ fontWeight: 920, letterSpacing: "-0.02em" }}>{s.title}</div>
                  <div className="small" style={{ marginTop: 8, opacity: 0.85, lineHeight: 1.55 }}>
                    {s.description}
                  </div>
                  <div className="row" style={{ justifyContent: "flex-end", marginTop: 10 }}>
                    <Button className="btnPrimary" onClick={() => onStart?.(s.id)}>
                      Start
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {panel && (
            <div
              style={{
                position: "fixed",
                inset: 0,
                background: "rgba(0,0,0,.35)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: 18,
                zIndex: 60
              }}
              onMouseDown={() => setPanel(false)}
            >
              <div
                style={{
                  width: "min(760px, 100%)",
                  borderRadius: 22,
                  background: "white",
                  border: "1px solid rgba(11,18,32,.10)",
                  boxShadow: "0 18px 60px rgba(11,18,32,.16)",
                  overflow: "hidden"
                }}
                onMouseDown={(e) => e.stopPropagation()}
              >
                <div style={{ padding: 16, display: "flex", justifyContent: "space-between", gap: 12 }}>
                  <div>
                    <div style={{ fontWeight: 920, letterSpacing: "-0.02em" }}>New run</div>
                    <div className="small" style={{ marginTop: 4, opacity: 0.75 }}>
                      Choose a scenario to begin.
                    </div>
                  </div>
                  <Button className="btnGhost" onClick={() => setPanel(false)}>
                    Close
                  </Button>
                </div>

                <div style={{ padding: 16, paddingTop: 0 }} className="stack">
                  {scenarios.map((s) => (
                    <div
                      key={s.id}
                      style={{
                        borderRadius: 18,
                        border: "1px solid rgba(11,18,32,.08)",
                        background: "rgba(255,255,255,.98)",
                        padding: 14
                      }}
                    >
                      <div className="row" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                        <div style={{ minWidth: 240 }}>
                          <div style={{ fontWeight: 920, letterSpacing: "-0.02em" }}>{s.title}</div>
                          <div className="small" style={{ marginTop: 6, opacity: 0.85, lineHeight: 1.55 }}>
                            {s.description}
                          </div>
                        </div>
                        <Button
                          className="btnPrimary"
                          onClick={() => {
                            setPanel(false);
                            onStart?.(s.id);
                          }}
                        >
                          Start
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ padding: 16, borderTop: "1px solid rgba(11,18,32,.08)" }}>
                  <div className="small" style={{ opacity: 0.75 }}>
                    Runs are stored locally in your browser. Use “Reset Data” to clear local runs.
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}