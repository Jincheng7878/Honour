const BASE = "http://localhost:8787";

async function j(url, opts) {
  const r = await fetch(`${BASE}${url}`, opts);
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new Error(data?.error || String(r.status));
  return data;
}

export async function createReview(payload) {
  const fd = new FormData();
  fd.set("runId", payload.runId);
  fd.set("stepKey", payload.stepKey);
  fd.set("stepTitle", payload.stepTitle);
  fd.set("prompt", payload.prompt || "");
  fd.set("inputText", payload.inputText || "");
  fd.set("state", JSON.stringify(payload.state || {}));
  fd.set("aiMode", payload.aiMode || "rule");
  if (payload.file) fd.set("file", payload.file);

  return j("/api/reviews", { method: "POST", body: fd });
}

export function listPendingReviews() {
  return j("/api/reviews/pending");
}

export function getReview(id) {
  return j(`/api/reviews/${encodeURIComponent(id)}`);
}

export function approveReview(id, payload) {
  return j(`/api/reviews/${encodeURIComponent(id)}/approve`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
}

export function downloadUrl(fileId) {
  return `${BASE}/api/files/${encodeURIComponent(fileId)}`;
}

export function clearAllReviews() {
  return j("/api/admin/clear-reviews", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({})
  });
}
