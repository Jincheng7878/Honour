function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function normalize(text) {
  return (text || "")
    .toLowerCase()
    .replace(/[^\w\s%£$.-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hasAny(t, arr) {
  return arr.some((k) => t.includes(k));
}

function countHits(t, arr) {
  let c = 0;
  for (const k of arr) if (t.includes(k)) c += 1;
  return c;
}

export function applyDelta(state, delta) {
  const next = { ...state };
  for (const [k, v] of Object.entries(delta)) {
    next[k] = (next[k] ?? 0) + v;
  }

  next.morale = clamp(next.morale, 0, 100);
  next.quality = clamp(next.quality, 0, 100);
  next.risk = clamp(next.risk, 0, 100);
  next.scope = clamp(next.scope, 0, 100);
  next.spent = Math.max(0, next.spent);
  next.week = Math.max(1, next.week);

  if (next.spent > next.budget) next.risk = clamp(next.risk + 10, 0, 100);
  if (next.week > next.weeksTotal) next.quality = clamp(next.quality - 8, 0, 100);

  return next;
}

export function score(state) {
  const budgetLeft = Math.max(0, state.budget - state.spent);
  const budgetScore = clamp((budgetLeft / state.budget) * 100, 0, 100);
  const scheduleScore = clamp(
    (1 - (state.week - 1) / state.weeksTotal) * 100,
    0,
    100
  );
  const riskScore = 100 - state.risk;

  const total =
    0.25 * budgetScore +
    0.25 * scheduleScore +
    0.2 * state.morale +
    0.2 * state.quality +
    0.1 * riskScore;

  return Math.round(total * 10) / 10;
}

export function evaluateDecisionText({ stepKey, text, state }) {
  const t = normalize(text);

  const delta = {
    spent: 0,
    week: 1,
    morale: 0,
    quality: 0,
    risk: 0,
    scope: 0
  };

  const rationale = [];

  const planning = ["plan", "planning", "wbs", "schedule", "milestone", "gantt", "estimate"];
  const process = ["agile", "scrum", "kanban", "standup", "retro", "sprint"];
  const riskWords = ["risk", "mitigate", "mitigation", "contingency", "buffer", "register"];
  const qa = ["test", "testing", "qa", "code review", "review", "ci", "pipeline"];
  const overtime = ["overtime", "weekend", "late night"];
  const hire = ["hire", "contractor", "recruit", "freelancer"];
  const scope = ["scope", "feature", "extra", "add", "change request", "cr"];
  const negotiate = ["negotiate", "trade-off", "priorit", "mvp", "defer", "phase", "stakeholder"];
  const cut = ["cut", "reduce", "drop", "remove"];
  const docs = ["document", "documentation", "spec", "requirements"];

  const pHits = countHits(t, planning) + countHits(t, process) + countHits(t, docs);
  const rHits = countHits(t, riskWords);
  const qHits = countHits(t, qa);
  const sHits = countHits(t, scope);
  const nHits = countHits(t, negotiate);
  const oHits = countHits(t, overtime);
  const hHits = countHits(t, hire);
  const cutHits = countHits(t, cut);

  if (text.trim().length < 20) {
    delta.risk += 8;
    delta.quality -= 3;
    rationale.push("The plan is too brief; unclear execution increases risk.");
  }

  if (pHits > 0) {
    delta.risk -= clamp(3 * pHits, 0, 10);
    delta.quality += clamp(2 * pHits, 0, 6);
    delta.spent += 1000 * clamp(pHits, 1, 4);
    rationale.push("Structured planning improves quality and reduces uncertainty, with small overhead.");
  }

  if (rHits > 0) {
    delta.risk -= clamp(5 + 2 * rHits, 0, 14);
    delta.spent += 1200 * clamp(rHits, 1, 3);
    rationale.push("Explicit risk mitigation reduces risk but costs effort.");
  }

  if (qHits > 0) {
    delta.quality += clamp(6 + 2 * qHits, 0, 16);
    delta.risk -= clamp(2 * qHits, 0, 8);
    delta.spent += 2000 * clamp(qHits, 1, 3);
    rationale.push("QA activities improve quality and reduce defect-related risk.");
  }

  if (oHits > 0) {
    delta.week += 0;
    delta.spent += 800;
    delta.morale -= clamp(8 + 3 * oHits, 0, 18);
    delta.risk += clamp(3 + 2 * oHits, 0, 10);
    rationale.push("Overtime can protect schedule short-term but harms morale and increases risk.");
  }

  if (hHits > 0) {
    delta.spent += 12000;
    delta.morale += 3;
    delta.risk += 4;
    rationale.push("Adding staff increases cost and coordination risk, but can lift capacity.");
  }

  if (sHits > 0) {
    delta.scope += clamp(6 + 2 * sHits, 0, 14);
    delta.risk += clamp(5 + 2 * sHits, 0, 14);
    delta.week += 1;
    delta.spent += 3000 * clamp(sHits, 1, 3);
    rationale.push("Increasing scope raises value but adds time pressure and risk.");
  }

  if (nHits > 0) {
    delta.risk -= clamp(4 + 2 * nHits, 0, 12);
    delta.scope -= clamp(2 * nHits, 0, 8);
    delta.morale += 2;
    rationale.push("Prioritisation and negotiation stabilise scope and reduce delivery risk.");
  }

  if (cutHits > 0) {
    delta.scope -= clamp(6 + 2 * cutHits, 0, 16);
    delta.risk -= clamp(4 + 2 * cutHits, 0, 10);
    delta.morale += 2;
    rationale.push("Reducing scope can protect delivery and lower risk, but reduces scope value.");
  }

  if (stepKey === "change_request" && !hasAny(t, negotiate)) {
    delta.risk += 6;
    delta.morale -= 3;
    rationale.push("No clear negotiation approach for change request increases stakeholder and delivery risk.");
  }

  if (stepKey === "quality_risk" && !hasAny(t, qa)) {
    delta.quality -= 6;
    delta.risk += 6;
    rationale.push("Quality issues require concrete QA actions; otherwise defects accumulate.");
  }

  if (rationale.length === 0) {
    delta.risk += 6;
    delta.quality -= 2;
    rationale.push("The plan lacks concrete delivery actions; risk increases.");
  }

  const nextState = applyDelta(state, delta);
  const nextScore = score(nextState);

  return {
    delta,
    nextState,
    score: nextScore,
    feedback: rationale.join(" ")
  };
}
