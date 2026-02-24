const KEY = "manageit.runs.v1";

export function loadRuns() {
  const raw = localStorage.getItem(KEY);
  if (!raw) return [];
  try {
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export function saveRuns(runs) {
  localStorage.setItem(KEY, JSON.stringify(runs));
}

export function createRun({ scenarioId, scenarioTitle, initialState }) {
  const id = crypto.randomUUID();
  const now = Date.now();
  return {
    id,
    scenarioId,
    scenarioTitle,
    createdAt: now,
    updatedAt: now,
    status: "in_progress",
    stepIndex: 0,
    state: initialState,
    decisions: []
  };
}
