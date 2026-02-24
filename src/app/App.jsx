import { useEffect, useMemo, useState } from "react";
import "../styles.css";

import TopBar from "../ui/TopBar.jsx";
import Toast from "../ui/Toast.jsx";

import Home from "../pages/Home.jsx";
import Play from "../pages/Play.jsx";
import Dashboard from "../pages/Dashboard.jsx";
import Admin from "../pages/Admin.jsx";

import usePersistedState from "../hooks/usePersistedState.js";
import { ROUTES } from "./routes.js";

import { getScenario } from "../core/scenarios.js";
import { createRun } from "../core/storage.js";
import { score } from "../core/engine.js";

import { clearAdminAuth, getAdminCode, isAdminAuthed, setAdminAuthed } from "../core/adminAuth.js";

function AdminLogin({ onOk, onCancel, onToast }) {
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");

  function submit() {
    const need = getAdminCode();
    if (code.trim() === need) {
      setAdminAuthed(true);
      onToast?.("Access granted", "Admin session enabled.");
      onOk?.();
      return;
    }
    setErr("Invalid access code.");
    onToast?.("Denied", "Wrong admin code.");
  }

  return (
    <div className="grid">
      <div className="stack">
        <div>
          <h1 className="h1">Admin Access</h1>
          <p className="p">Enter the access code to open the review console.</p>
        </div>

        <div className="card">
          <div className="cardInner">
            <div className="stack">
              <div className="note">
                This is a lightweight guard for demo use. It avoids casual access during presentations.
              </div>

              <div className="stack">
                <div className="small">Access code</div>
                <input
                  className="input"
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value);
                    setErr("");
                  }}
                  placeholder="Enter code"
                  type="password"
                />
                {err && <div className="small" style={{ color: "rgba(239,68,68,.92)" }}>{err}</div>}
              </div>

              <div className="row" style={{ justifyContent: "flex-end", flexWrap: "wrap" }}>
                <button className="btn btnGhost" onClick={onCancel}>Cancel</button>
                <button className="btn btnPrimary" onClick={submit}>Unlock</button>
              </div>

              <div className="small">
                Tip: set <b>VITE_ADMIN_CODE</b> in <b>.env</b> to customize the code.
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="stack">
        <div className="card" style={{ opacity: 0.92 }}>
          <div className="cardInner">
            <div className="cardTitle">Why this helps</div>
            <div className="cardSub">Looks more like a real system.</div>
            <div style={{ marginTop: 10 }} className="small">
              Learners can’t enter Admin by accident. Reviewers can unlock when marking.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [route, setRoute] = useState("home");
  const [runs, setRuns] = usePersistedState("manageit.runs.v1", []);
  const [activeRunId, setActiveRunId] = useState(null);
  const [toasts, setToasts] = useState([]);

  const activeRun = useMemo(
    () => runs.find((r) => r.id === activeRunId) || null,
    [runs, activeRunId]
  );

  function pushToast(title, text) {
    const id = crypto.randomUUID();
    setToasts((t) => [...t, { id, title, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2400);
  }

  function resetData() {
    localStorage.removeItem("manageit.runs.v1");
    setRuns([]);
    setActiveRunId(null);
    setRoute("home");
    pushToast("Reset", "All local data has been cleared.");
  }

  function updateRun(runId, patch) {
    setRuns((prev) =>
      prev.map((r) => (r.id === runId ? { ...r, ...patch, updatedAt: Date.now() } : r))
    );
  }

  function startScenario(scenarioId) {
    const scenario = getScenario(scenarioId);
    if (!scenario) return;

    const run = {
      ...createRun({
        scenarioId: scenario.id,
        scenarioTitle: scenario.title,
        initialState: scenario.initial
      }),
      pendingReviewId: null
    };

    setRuns((prev) => [run, ...prev]);
    setActiveRunId(run.id);
    setRoute("play");
    pushToast("Started", `Run created for "${scenario.title}".`);
  }

  function openRun(runId) {
    setActiveRunId(runId);
    setRoute("play");
  }

  function deleteRun(runId) {
    setRuns((prev) => prev.filter((r) => r.id !== runId));
    if (activeRunId === runId) {
      setActiveRunId(null);
      setRoute("home");
    }
  }

  function deleteRunSafe(runId) {
    const ok = window.confirm("Delete this run? This cannot be undone.");
    if (!ok) return;
    deleteRun(runId);
    pushToast("Deleted", "Run removed.");
  }

  function cloneRun(runId) {
    const src = runs.find((r) => r.id === runId);
    if (!src) return;

    const copy = {
      ...src,
      id: crypto.randomUUID(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      status: "in_progress",
      pendingReviewId: null
    };

    setRuns((prev) => [copy, ...prev]);
    pushToast("Copied", "A new run has been created from the selected run.");
  }

  function setPendingReviewId(runId, reviewId) {
    updateRun(runId, { pendingReviewId: reviewId });
  }

  function chooseDecision(payload) {
    const current = runs.find((r) => r.id === activeRunId);
    if (!current) return;

    const scenario = getScenario(current.scenarioId);
    if (!scenario) return;

    const nextIndex = current.stepIndex + 1;
    const status = nextIndex >= scenario.steps.length ? "completed" : "in_progress";
    const nextScore = score(payload.nextState);

    updateRun(current.id, {
      status,
      stepIndex: nextIndex,
      state: payload.nextState,
      lastScore: nextScore,
      lastExplanation: payload.explanation,
      pendingReviewId: null,
      snapshots: [...(current.snapshots || []), { at: Date.now(), score: nextScore }],
      decisions: [
        ...(current.decisions || []),
        {
          at: Date.now(),
          stepKey: payload.stepKey,
          optionKey: payload.optionKey,
          explanation: payload.explanation,
          inputText: payload.inputText || ""
        }
      ]
    });

    if (status === "completed") setRoute("dashboard");
  }

  function goAdmin() {
    if (isAdminAuthed()) {
      setRoute("admin");
      return;
    }
    setRoute("admin_login");
  }

  function adminLogout() {
    clearAdminAuth();
    pushToast("Signed out", "Admin session cleared.");
    setRoute("home");
  }

  useEffect(() => {
    setRoute("home");
  }, []);

  useEffect(() => {
    if (activeRunId && !activeRun) {
      setActiveRunId(null);
      setRoute("home");
    }
  }, [activeRunId, activeRun]);

  return (
    <div className="container">
      <TopBar
        route={ROUTES[route] || route}
        onNavigate={(r) => setRoute(r)}
        onReset={resetData}
      />

      <div className="row" style={{ marginBottom: 14, justifyContent: "flex-end", gap: 10, flexWrap: "wrap" }}>
        {route === "admin" && isAdminAuthed() ? (
          <>
            <button className="btn btnGhost" onClick={adminLogout}>Exit Admin</button>
            <button className="btn" onClick={() => setRoute("home")}>Home</button>
          </>
        ) : (
          <button className="btn" onClick={goAdmin}>Admin</button>
        )}
      </div>

      {route === "home" && (
        <Home runs={runs} onStart={startScenario} onOpen={openRun} onDelete={deleteRunSafe} onClone={cloneRun} />
      )}

      {route === "play" && activeRun && (
        <Play
          run={activeRun}
          onSetPending={(reviewId) => setPendingReviewId(activeRun.id, reviewId)}
          onChoose={chooseDecision}
          onFinish={() => setRoute("dashboard")}
          onToast={(t, x) => pushToast(t, x)}
        />
      )}

      {route === "dashboard" && activeRun && (
        <Dashboard run={activeRun} onBack={() => setRoute("home")} onToast={(t, x) => pushToast(t, x)} />
      )}

      {route === "admin_login" && (
        <AdminLogin
          onOk={() => setRoute("admin")}
          onCancel={() => setRoute("home")}
          onToast={(t, x) => pushToast(t, x)}
        />
      )}

      {route === "admin" && (
        isAdminAuthed() ? (
          <Admin onToast={(t, x) => pushToast(t, x)} />
        ) : (
          <AdminLogin
            onOk={() => setRoute("admin")}
            onCancel={() => setRoute("home")}
            onToast={(t, x) => pushToast(t, x)}
          />
        )
      )}

      <Toast items={toasts} />
    </div>
  );
}
