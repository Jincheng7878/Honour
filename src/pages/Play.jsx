import { useEffect, useMemo, useRef, useState } from "react";
import Card from "../ui/Card.jsx";
import Button from "../ui/Button.jsx";
import Metric from "../ui/Metric.jsx";
import { getScenario } from "../core/scenarios.js";
import { createReview, getReview } from "../core/api.js";

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function applyDelta(state, delta) {
  const s = { ...state };
  s.week = clamp((s.week || 1) + Number(delta.week || 0), 1, Number(s.weeksTotal || 999));
  s.spent = clamp((s.spent || 0) + Number(delta.spent || 0), 0, 10_000_000);
  s.morale = clamp((s.morale || 0) + Number(delta.morale || 0), 0, 100);
  s.quality = clamp((s.quality || 0) + Number(delta.quality || 0), 0, 100);
  s.risk = clamp((s.risk || 0) + Number(delta.risk || 0), 0, 100);
  s.scope = clamp((s.scope || 0) + Number(delta.scope || 0), 0, 100);
  return s;
}

export default function Play({ run, onSetPending, onChoose, onFinish, onToast }) {
  const scenario = useMemo(() => getScenario(run.scenarioId), [run.scenarioId]);
  const step = useMemo(() => scenario?.steps?.[run.stepIndex] || null, [scenario, run.stepIndex]);

  const [text, setText] = useState("");
  const [aiMode, setAiMode] = useState(run.aiMode || "rule");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);

  const pollingRef = useRef(null);

  const pending = Boolean(run.pendingReviewId);

  useEffect(() => {
    if (!pending) {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
      return;
    }

    if (pollingRef.current) return;

    pollingRef.current = setInterval(async () => {
      try {
        const r = await getReview(run.pendingReviewId);
        if (r?.status !== "approved") return;

        const delta = r.approvedDelta || r.ai?.suggestedDelta || { week: 1, spent: 0, morale: 0, quality: 0, risk: 0, scope: 0 };
        const feedback = String(r.approvedFeedback || r.ai?.suggestedFeedback || "Approved.");

        const nextState = applyDelta(run.state || {}, delta);

        onChoose?.({
          nextState,
          explanation: feedback,
          stepKey: r.stepKey,
          optionKey: "review",
          inputText: r.inputText || ""
        });

        onToast?.("Unlocked", "Approved. Moved to the next step.");
      } catch {
        // ignore transient failures
      }
    }, 2000);

    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
    };
  }, [pending, run.pendingReviewId, run.state, onChoose, onToast]);

  if (!scenario) return <div className="note">Scenario not found.</div>;

  if (!step) {
    return (
      <Card
        title="Run completed"
        subtitle="Open dashboard to review progress."
        hover={false}
        footer={<Button className="btnPrimary" onClick={onFinish}>Open Dashboard</Button>}
      >
        <div className="small">This scenario has no more steps.</div>
      </Card>
    );
  }

  async function submit() {
    if (busy || pending) return;

    const plan = text.trim();
    if (!plan) {
      onToast?.("Missing", "Write your plan before submitting.");
      return;
    }

    setBusy(true);
    try {
      const r = await createReview({
        runId: run.id,
        stepKey: step.key,
        stepTitle: step.title,
        prompt: step.prompt,
        inputText: plan,
        state: run.state,
        aiMode,
        file
      });

      onSetPending?.(r.id);
      setText("");
      setFile(null);

      onToast?.("Submitted", "Sent to reviewer queue.");
    } catch (e) {
      onToast?.("Error", String(e?.message || e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid">
      <div className="stack">
        <Card
          title={step.title}
          subtitle={`Round ${run.stepIndex + 1}/${scenario.steps.length}`}
          right={<span className="badge">{pending ? "Pending review" : "Draft"}</span>}
          footer={
            <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
              <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
                {["rule", "openai", "expert"].map((m) => (
                  <button
                    key={m}
                    className={`pill ${aiMode === m ? "pillActive" : ""}`}
                    onClick={() => setAiMode(m)}
                    disabled={busy || pending}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <Button className="btnPrimary" onClick={submit} disabled={busy || pending}>
                {busy ? "Submitting…" : pending ? "Waiting…" : "Submit"}
              </Button>
            </div>
          }
        >
          <div className="stack">
            <div className="note">{step.prompt}</div>

            <textarea
              className="input"
              style={{ minHeight: 160, resize: "vertical" }}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Write your plan. Be specific: actions, tools, checks, risks, trade-offs."
              disabled={busy || pending}
            />

            <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
              <div className="stack" style={{ gap: 6 }}>
                <div className="small">Attach a file (optional)</div>
                <input
                  className="input"
                  style={{ padding: 10 }}
                  type="file"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  disabled={busy || pending}
                />
                {file && <div className="small">{file.name} · {(file.size / 1024).toFixed(1)} KB</div>}
              </div>

              <div className="stack" style={{ alignItems: "flex-end" }}>
                <div className="small">Run</div>
                <div className="badge">{run.scenarioTitle}</div>
              </div>
            </div>

            {pending && (
              <div className="note">
                Submission is pending review. This page will auto-advance after approval.
              </div>
            )}
          </div>
        </Card>
      </div>

      <div className="stack">
        <Card title="Metrics" subtitle="Current state snapshot" hover={false}>
          <div className="stack">
            <Metric label="Week" value={`${run.state.week}/${run.state.weeksTotal}`} />
            <Metric label="Spent" value={`£${run.state.spent}`} />
            <Metric label="Morale" value={run.state.morale} />
            <Metric label="Quality" value={run.state.quality} />
            <Metric label="Risk" value={run.state.risk} />
            <Metric label="Scope" value={run.state.scope} />
          </div>
        </Card>

        <Card title="Last feedback" hover={false}>
          <div className="small">{run.lastExplanation || "No feedback yet."}</div>
        </Card>
      </div>
    </div>
  );
}
