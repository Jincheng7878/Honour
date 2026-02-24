import { useMemo, useState } from "react";
import "../styles.css";

import TopBar from "../ui/TopBar.jsx";
import Toast from "../ui/Toast.jsx";

import Home from "../pages/Home.jsx";
import Play from "../pages/Play.jsx";
import Dashboard from "../pages/Dashboard.jsx";

import usePersistedState from "../hooks/usePersistedState.js";
import { ROUTES } from "./routes.js";

import { getScenario } from "../core/scenarios.js";
import { createRun } from "../core/storage.js";
import { score } from "../core/engine.js";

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
    setTimeout(() => {
      setToasts((t) => t.filter((x) => x.id !== id));
    }, 2400);
  }

  function resetData() {
    localStorage.removeItem("manageit.runs.v1");
    setRuns([]);
    setActiveRunId(null);
    setRoute("home");
    pushToast("Reset", "All local data has been cleared.");
  }

  function updateRun(runId, patch) {
    const next = runs.map((r) =>
      r.id === runId ? { ...r, ...patch, updatedAt: Date.now() } : r
    );
    setRuns(next);
  }

  function startScenario(scenarioId) {
    const scenario = getScenario(scenarioId);
    if (!scenario) return;

    const run = createRun({
      scenarioId: scenario.id,
      scenarioTitle: scenario.title,
      initialState: scenario.initial
    });

    setRuns([run, ...runs]);
    setActiveRunId(run.id);
    setRoute("play");
    pushToast("Started", `Run created for "${scenario.title}".`);
  }

  function openRun(runId) {
    const exists = runs.some((r) => r.id === runId);
    if (!exists) return;
    setActiveRunId(runId);
    setRoute("play");
  }

  function deleteRun(runId) {
    const next = runs.filter((r) => r.id !== runId);
    setRuns(next);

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
      status: "in_progress"
    };

    setRuns([copy, ...runs]);
    pushToast("Copied", "A new run has been created from the selected run.");
  }

  function chooseDecision(payload) {
    if (!activeRun) return;

    const scenario = getScenario(activeRun.scenarioId);
    if (!scenario) return;

    const nextIndex = activeRun.stepIndex + 1;
    const status =
      nextIndex >= scenario.steps.length ? "completed" : "in_progress";

    const nextScore = score(payload.nextState);

    updateRun(activeRun.id, {
      status,
      stepIndex: nextIndex,
      state: payload.nextState,
      lastScore: nextScore,
      lastExplanation: payload.explanation,
      snapshots: [...(activeRun.snapshots || []), { at: Date.now(), score: nextScore }],
      decisions: [
        ...activeRun.decisions,
        {
          at: Date.now(),
          stepKey: payload.stepKey,
          optionKey: payload.optionKey,
          explanation: payload.explanation,
          inputText: payload.inputText || ""
        }
      ]
    });

    if (status === "completed") {
      setRoute("dashboard");
      pushToast("Completed", "Scenario finished. Review the dashboard.");
    } else {
      pushToast("Saved", "Decision saved. Continue to the next round.");
    }
  }

  return (
    <div className="container">
      <TopBar
        route={ROUTES[route] || route}
        onNavigate={(r) => setRoute(r)}
        onReset={resetData}
      />

      {route === "home" && (
        <Home
          runs={runs}
          onStart={startScenario}
          onOpen={openRun}
          onDelete={deleteRunSafe}
          onClone={cloneRun}
        />
      )}

      {route === "play" && activeRun && (
        <Play
          run={activeRun}
          onChoose={chooseDecision}
          onFinish={() => setRoute("dashboard")}
        />
      )}

      {route === "play" && !activeRun && (
        <div className="note">Select a run from Home.</div>
      )}

      {route === "dashboard" && activeRun && (
        <Dashboard
          run={activeRun}
          onBack={() => setRoute("home")}
          onToast={(title, text) => pushToast(title, text)}
        />
      )}

      <Toast items={toasts} />
    </div>
  );
}
