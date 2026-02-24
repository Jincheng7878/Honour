import express from "express";
import cors from "cors";
import OpenAI from "openai";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import multer from "multer";
import { fileURLToPath } from "url";
import { initDb, all, get, run } from "./db.js";

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));

initDb();

const PORT = process.env.PORT || 8787;

const openaiKey = process.env.OPENAI_API_KEY || "";
const openai = openaiKey ? new OpenAI({ apiKey: openaiKey }) : null;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const uploadDir = path.join(__dirname, "uploads");
try { fs.mkdirSync(uploadDir, { recursive: true }); } catch {}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const id = crypto.randomUUID();
    const safe = String(file.originalname || "file").replace(/[^\w.\- ]+/g, "_");
    cb(null, `${id}__${safe}`);
  }
});

const upload = multer({ storage, limits: { fileSize: 8 * 1024 * 1024 } });

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function stripCodeFences(s) {
  const t = String(s || "").trim();
  if (t.startsWith("```")) {
    return t.replace(/^```[a-zA-Z]*\s*/m, "").replace(/```$/m, "").trim();
  }
  return t;
}

function localHeuristicAI({ stepKey, inputText, debug = "" }) {
  const t = (inputText || "").toLowerCase();
  const d = { week: 1, spent: 0, morale: 0, quality: 0, risk: 0, scope: 0 };

  const strengths = [];
  const risks = [];

  if (t.includes("plan") || t.includes("schedule") || t.includes("milestone")) {
    strengths.push("Mentions structured planning and scheduling.");
    d.risk -= 6;
    d.quality += 3;
    d.spent += 1200;
  } else {
    risks.push("Planning detail is limited; delivery risk may remain high.");
    d.risk += 6;
  }

  if (t.includes("risk") || t.includes("mitig") || t.includes("conting")) {
    strengths.push("Includes explicit risk mitigation actions.");
    d.risk -= 10;
    d.spent += 1200;
  }

  if (t.includes("test") || t.includes("qa") || t.includes("code review") || t.includes("ci")) {
    strengths.push("Includes quality assurance and verification steps.");
    d.quality += 10;
    d.risk -= 6;
    d.spent += 2500;
  } else if (stepKey === "quality_risk") {
    risks.push("No concrete QA actions in a quality-focused round can worsen defect trend.");
    d.quality -= 6;
    d.risk += 6;
  }

  if (t.includes("overtime") || t.includes("weekend")) {
    risks.push("Overtime can reduce morale and increase mistakes.");
    d.morale -= 12;
    d.risk += 6;
    d.spent += 800;
  }

  if (t.includes("hire") || t.includes("contractor")) {
    strengths.push("Attempts to increase capacity via resourcing.");
    risks.push("Onboarding may add coordination overhead.");
    d.spent += 12000;
    d.risk += 4;
    d.morale += 3;
  }

  if (stepKey === "change_request" && !t.includes("defer") && !t.includes("mvp") && !t.includes("priorit")) {
    risks.push("Change request without prioritisation can cause scope creep.");
    d.risk += 8;
    d.scope += 10;
    d.week += 1;
  }

  const feedback =
    `Summary: ${strengths.length ? strengths.join(" ") : "Limited concrete strengths identified."} ` +
    `${risks.length ? "Risks: " + risks.join(" ") : ""}`.trim();

  const nextPrompt =
    stepKey === "change_request"
      ? "What will you deprioritise or defer to protect schedule and budget?"
      : "What measurable checks will you use to confirm progress next round?";

  return {
    provider: "local",
    debug,
    suggestedDelta: {
      week: clamp(d.week, -2, 3),
      spent: clamp(d.spent, -5000, 30000),
      morale: clamp(d.morale, -25, 25),
      quality: clamp(d.quality, -25, 25),
      risk: clamp(d.risk, -25, 25),
      scope: clamp(d.scope, -25, 25)
    },
    suggestedFeedback: feedback,
    strengths: strengths.slice(0, 5),
    risks: risks.slice(0, 5),
    nextPrompt
  };
}

function expertOnlyDraft() {
  return {
    provider: "none",
    debug: "expert_only",
    suggestedDelta: { week: 1, spent: 0, morale: 0, quality: 0, risk: 0, scope: 0 },
    suggestedFeedback: "Expert-only mode: no AI draft. Reviewer will decide impact and feedback.",
    strengths: [],
    risks: [],
    nextPrompt: ""
  };
}

async function openaiSuggest({ stepKey, stepTitle, prompt, inputText, state }) {
  if (!openai) return null;

  const schema = {
    type: "object",
    additionalProperties: false,
    properties: {
      delta: {
        type: "object",
        additionalProperties: false,
        properties: {
          week: { type: "integer" },
          spent: { type: "integer" },
          morale: { type: "integer" },
          quality: { type: "integer" },
          risk: { type: "integer" },
          scope: { type: "integer" }
        },
        required: ["week", "spent", "morale", "quality", "risk", "scope"]
      },
      feedback: { type: "string" },
      strengths: { type: "array", items: { type: "string" } },
      risks: { type: "array", items: { type: "string" } },
      nextPrompt: { type: "string" }
    },
    required: ["delta", "feedback", "strengths", "risks", "nextPrompt"]
  };

  const instructions =
    "You assist a human reviewer assessing a student's project-management plan. " +
    "Use conservative, realistic integer impacts. Keep feedback actionable. " +
    "Return ONLY JSON that matches the schema (no markdown, no code fences).";

  const input = [
    { role: "system", content: instructions },
    {
      role: "user",
      content:
        `Step: ${stepTitle} (${stepKey})\n` +
        `Scenario prompt: ${prompt}\n\n` +
        `Current state:\n${JSON.stringify(state)}\n\n` +
        `Student plan:\n${inputText}\n`
    }
  ];

  const resp = await openai.responses.create({
    model: "gpt-4.1-mini",
    input,
    text: {
      format: { type: "json_schema", name: "review_suggestion", schema, strict: true }
    }
  });

  const raw = stripCodeFences(resp.output_text || "");
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return null; }

  const d = parsed.delta || {};
  const safeDelta = {
    week: clamp(Number(d.week ?? 1), -2, 3),
    spent: clamp(Number(d.spent ?? 0), -5000, 30000),
    morale: clamp(Number(d.morale ?? 0), -25, 25),
    quality: clamp(Number(d.quality ?? 0), -25, 25),
    risk: clamp(Number(d.risk ?? 0), -25, 25),
    scope: clamp(Number(d.scope ?? 0), -25, 25)
  };

  return {
    provider: "openai",
    debug: "openai_ok",
    suggestedDelta: safeDelta,
    suggestedFeedback: String(parsed.feedback || ""),
    strengths: Array.isArray(parsed.strengths) ? parsed.strengths.slice(0, 5) : [],
    risks: Array.isArray(parsed.risks) ? parsed.risks.slice(0, 5) : [],
    nextPrompt: String(parsed.nextPrompt || "")
  };
}

app.get("/api/health", (req, res) => {
  res.json({ ok: true, hasOpenAI: Boolean(openai), modes: ["rule", "openai", "expert"] });
});

function pickBody(req) {
  const b = req.body || {};
  const state =
    typeof b.state === "string" ? JSON.parse(b.state) :
    b.state && typeof b.state === "object" ? b.state :
    null;

  return {
    runId: b.runId,
    stepKey: b.stepKey,
    stepTitle: b.stepTitle,
    prompt: b.prompt || "",
    inputText: b.inputText,
    state,
    aiMode: b.aiMode
  };
}

app.post("/api/reviews", upload.single("file"), async (req, res) => {
  const { runId, stepKey, stepTitle, prompt, inputText, state, aiMode } = pickBody(req);
  if (!runId || !stepKey || !stepTitle || !inputText || !state) {
    return res.status(400).json({ error: "Missing fields" });
  }

  // ✅ prevent duplicates: same runId + stepKey with pending
  const existing = await get(
    `SELECT id FROM reviews WHERE runId = ? AND stepKey = ? AND status = 'pending' ORDER BY createdAt DESC LIMIT 1`,
    [String(runId), String(stepKey)]
  );
  if (existing?.id) {
    return res.json({ id: existing.id, status: "pending", aiMode: String(aiMode || "rule"), ai: null, reused: true });
  }

  const mode = String(aiMode || "rule");
  const id = crypto.randomUUID();
  const now = Date.now();

  let ai = null;
  let debug = "";

  if (mode === "expert") {
    ai = expertOnlyDraft();
  } else if (mode === "openai") {
    try {
      ai = await openaiSuggest({ stepKey, stepTitle, prompt, inputText, state });
    } catch (e) {
      debug = `openai_error:${String(e?.message || e)}`;
      ai = null;
    }
    if (!ai) ai = localHeuristicAI({ stepKey, inputText, debug });
  } else {
    ai = localHeuristicAI({ stepKey, inputText, debug: "rule_mode" });
  }

  await run(
    `INSERT INTO reviews (id, runId, stepKey, stepTitle, inputText, stateJson, aiMode, aiJson, status, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      String(runId),
      String(stepKey),
      String(stepTitle),
      String(inputText),
      JSON.stringify(state),
      mode,
      JSON.stringify(ai),
      "pending",
      now,
      now
    ]
  );

  if (req.file) {
    const fid = crypto.randomUUID();
    await run(
      `INSERT INTO review_files (id, reviewId, originalName, storedName, mime, size, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        fid,
        id,
        String(req.file.originalname || "file"),
        String(req.file.filename),
        String(req.file.mimetype || "application/octet-stream"),
        Number(req.file.size || 0),
        now
      ]
    );
  }

  res.json({ id, status: "pending", aiMode: mode, ai });
});

app.get("/api/reviews/pending", async (req, res) => {
  const rows = await all(
    `SELECT id, runId, stepKey, stepTitle, inputText, aiMode, aiJson, status, createdAt, updatedAt
     FROM reviews
     WHERE status = 'pending'
     ORDER BY createdAt DESC
     LIMIT 200`
  );
  res.json(rows.map((r) => ({ ...r, ai: r.aiJson ? JSON.parse(r.aiJson) : null })));
});

app.get("/api/reviews/:id", async (req, res) => {
  const row = await get(`SELECT * FROM reviews WHERE id = ?`, [req.params.id]);
  if (!row) return res.status(404).json({ error: "Not found" });

  const files = await all(
    `SELECT id, originalName, mime, size, createdAt
     FROM review_files
     WHERE reviewId = ?
     ORDER BY createdAt DESC`,
    [row.id]
  );

  res.json({
    id: row.id,
    runId: row.runId,
    stepKey: row.stepKey,
    stepTitle: row.stepTitle,
    inputText: row.inputText,
    state: JSON.parse(row.stateJson),
    aiMode: row.aiMode || "rule",
    ai: row.aiJson ? JSON.parse(row.aiJson) : null,
    files,
    status: row.status,
    approvedDelta: row.approvedDeltaJson ? JSON.parse(row.approvedDeltaJson) : null,
    approvedFeedback: row.approvedFeedback || null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  });
});

app.get("/api/files/:id", async (req, res) => {
  const row = await get(`SELECT * FROM review_files WHERE id = ?`, [req.params.id]);
  if (!row) return res.status(404).json({ error: "Not found" });

  const full = path.join(uploadDir, row.storedName);
  if (!fs.existsSync(full)) return res.status(404).json({ error: "Missing on disk" });

  res.setHeader("Content-Type", row.mime || "application/octet-stream");
  res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(row.originalName)}"`);
  fs.createReadStream(full).pipe(res);
});

app.post("/api/reviews/:id/approve", async (req, res) => {
  const { delta, feedback } = req.body || {};
  if (!delta || typeof feedback !== "string") {
    return res.status(400).json({ error: "Missing delta/feedback" });
  }

  const safe = {
    week: clamp(Number(delta.week ?? 1), -2, 3),
    spent: clamp(Number(delta.spent ?? 0), -5000, 30000),
    morale: clamp(Number(delta.morale ?? 0), -25, 25),
    quality: clamp(Number(delta.quality ?? 0), -25, 25),
    risk: clamp(Number(delta.risk ?? 0), -25, 25),
    scope: clamp(Number(delta.scope ?? 0), -25, 25)
  };

  const now = Date.now();
  await run(
    `UPDATE reviews
     SET status = 'approved',
         approvedDeltaJson = ?,
         approvedFeedback = ?,
         updatedAt = ?
     WHERE id = ?`,
    [JSON.stringify(safe), feedback, now, req.params.id]
  );

  res.json({ ok: true });
});

app.post("/api/admin/clear-reviews", async (req, res) => {
  const r1 = await run(`DELETE FROM review_files`);
  const r2 = await run(`DELETE FROM reviews`);
  res.json({ ok: true, deletedReviews: r2?.changes ?? 0, deletedFiles: r1?.changes ?? 0 });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
