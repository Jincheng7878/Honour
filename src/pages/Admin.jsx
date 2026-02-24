import { useEffect, useMemo, useState } from "react";
import Card from "../ui/Card.jsx";
import Button from "../ui/Button.jsx";
import { approveReview, listPendingReviews, getReview, downloadUrl, clearAllReviews } from "../core/api.js";

const emptyDelta = { week: 1, spent: 0, morale: 0, quality: 0, risk: 0, scope: 0 };

export default function Admin({ onToast }) {
  const [items, setItems] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState(null);

  const [q, setQ] = useState("");
  const [mode, setMode] = useState("all");

  const [delta, setDelta] = useState(emptyDelta);
  const [feedback, setFeedback] = useState("");

  async function refresh() {
    const list = await listPendingReviews();
    setItems(list);
    if (!selectedId && list.length) setSelectedId(list[0].id);
  }

  useEffect(() => {
    refresh().catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    (async () => {
      const d = await getReview(selectedId);
      setDetail(d);
      setDelta(d.ai?.suggestedDelta || emptyDelta);
      setFeedback(d.ai?.suggestedFeedback || "");
    })().catch(() => {});
  }, [selectedId]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (items || []).filter((it) => {
      if (mode !== "all" && (it.aiMode || "rule") !== mode) return false;
      if (!term) return true;
      const hay = `${it.stepTitle} ${it.stepKey} ${it.runId} ${it.aiMode}`.toLowerCase();
      return hay.includes(term);
    });
  }, [items, q, mode]);

  async function approve() {
    if (!selectedId) return;
    await approveReview(selectedId, { delta, feedback });
    onToast?.("Approved", "Saved. Learner will auto-continue.");
    setSelectedId("");
    setDetail(null);
    await refresh();
  }

  function applyDraft() {
    if (!detail?.ai) return;
    setDelta(detail.ai.suggestedDelta || emptyDelta);
    setFeedback(detail.ai.suggestedFeedback || "");
  }

  async function clearServer() {
    const ok = window.confirm("Clear ALL server review records? This cannot be undone.");
    if (!ok) return;
    try {
      const r = await clearAllReviews();
      setItems([]);
      setSelectedId("");
      setDetail(null);
      await refresh();
      onToast?.("Cleared", `Deleted reviews ${r.deletedReviews || 0}, files ${r.deletedFiles || 0}.`);
    } catch (e) {
      onToast?.("Error", String(e?.message || e));
    }
  }

  return (
    <div className="grid">
      <div className="stack">
        <div>
          <h1 className="h1">Admin Review</h1>
          <p className="p">Queue + approval. Attachments are available per submission.</p>
        </div>

        <Card
          title="Queue"
          right={<span className="badge">{filtered.length}</span>}
          footer={
            <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
              <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
                {["all", "rule", "openai", "expert"].map((m) => (
                  <button
                    key={m}
                    className={`pill ${mode === m ? "pillActive" : ""}`}
                    onClick={() => setMode(m)}
                  >
                    {m === "all" ? "All" : m}
                  </button>
                ))}
              </div>

              <div className="row" style={{ gap: 10 }}>
                <Button onClick={() => refresh()}>Refresh</Button>
                <Button className="btnGhost" onClick={clearServer}>Clear Reviews</Button>
              </div>
            </div>
          }
        >
          <div className="stack">
            <input
              className="input"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by step, run id, or mode…"
            />

            {filtered.length === 0 && <div className="note">No pending reviews found.</div>}

            {filtered.slice(0, 200).map((it) => (
              <div
                key={it.id}
                className="row"
                style={{
                  justifyContent: "space-between",
                  gap: 12,
                  padding: 12,
                  borderRadius: 16,
                  border: it.id === selectedId ? "1px solid rgba(47,107,255,.22)" : "1px solid rgba(11,18,32,.08)",
                  background: "rgba(255,255,255,.86)"
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 760, letterSpacing: "-0.01em" }}>{it.stepTitle}</div>
                  <div className="small">mode: {it.aiMode || "rule"} · run {it.runId}</div>
                  <div className="small">{new Date(it.createdAt).toLocaleString()}</div>
                </div>
                <Button className="btnPrimary" onClick={() => setSelectedId(it.id)}>Open</Button>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="stack">
        <Card
          title={detail ? detail.stepTitle : "Select a review"}
          right={detail ? <span className="badge">{detail.aiMode || "rule"}</span> : null}
          hover={false}
        >
          {!detail ? (
            <div className="note">Pick a pending item from the queue.</div>
          ) : (
            <div className="stack">
              <div className="small">
                provider: <b>{detail.ai?.provider || "none"}</b>
                {detail.ai?.debug ? ` · ${detail.ai.debug}` : ""}
              </div>

              {Array.isArray(detail.files) && detail.files.length > 0 && (
                <div className="note">
                  <b>Attachments</b>
                  <hr className="hr" />
                  <div className="stack" style={{ gap: 10 }}>
                    {detail.files.map((f) => (
                      <div key={f.id} className="row" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                        <div className="small">
                          {f.originalName} · {(Number(f.size || 0) / 1024).toFixed(1)} KB
                        </div>
                        <a className="btn btnPrimary" href={downloadUrl(f.id)} target="_blank" rel="noreferrer">
                          Download
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="note">
                <b>Student plan</b>
                <hr className="hr" />
                {detail.inputText}
              </div>

              <div className="row" style={{ justifyContent: "flex-end" }}>
                <Button onClick={applyDraft} disabled={!detail.ai || detail.ai.provider === "none"}>
                  Use Draft
                </Button>
              </div>

              <Card title="Approve" subtitle="Edit delta and final feedback." hover={false}>
                <div className="stack">
                  {["week", "spent", "morale", "quality", "risk", "scope"].map((k) => (
                    <div className="row" key={k}>
                      <label className="small" style={{ width: 90 }}>{k}</label>
                      <input
                        className="input"
                        value={delta[k]}
                        onChange={(e) => setDelta({ ...delta, [k]: Number(e.target.value) })}
                      />
                    </div>
                  ))}

                  <textarea
                    className="input"
                    style={{ minHeight: 120, resize: "vertical" }}
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="Final reviewer feedback."
                  />

                  <div className="row" style={{ justifyContent: "flex-end" }}>
                    <Button className="btnPrimary" onClick={approve}>Approve</Button>
                  </div>
                </div>
              </Card>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
