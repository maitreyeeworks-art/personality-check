const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const bcrypt = require("bcryptjs");
const cors = require("cors");
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const helmet = require("helmet");
const jwt = require("jsonwebtoken");
const { z } = require("zod");
const { scoreAnswers } = require("./scoring.cjs");

const questions = JSON.parse(fs.readFileSync(path.join(__dirname, "data", "questions.json"), "utf8"));
const questionById = new Map(questions.map(question => [question.id, question]));
const SCORING_VERSION = 2;
const COOKIE_NAME = "assessment_admin";
const UUID_SCHEMA = z.string().uuid();
const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(200)
}).strict();
const submitSchema = z.object({
  name: z.string().trim().min(1).max(80),
  answers: z.record(z.string(), z.union([z.number().int(), z.string().max(100)]))
}).strict();
const passwordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(12).max(200)
}).strict();
const emptyObjectSchema = z.object({}).strict();
const emptyBodySchema = z.union([z.undefined(), emptyObjectSchema]);
const resultsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  sort: z.enum(["created_at", "name", "primary_role", "complexity_level"]).default("created_at"),
  order: z.enum(["asc", "desc"]).default("desc")
}).strict();

function validated(schema, value, res) {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request", details: parsed.error.issues.map(issue => ({
      path: issue.path.join("."), message: issue.message
    })) });
    return null;
  }
  return parsed.data;
}

function validateEmptyRequest(req, res, includeBody = false) {
  if (!validated(emptyObjectSchema, req.query, res)) return false;
  if (!includeBody) return true;
  return validated(emptyBodySchema, req.body, res) !== null;
}

function csvCell(value) {
  const text = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

function createApp({ db, jwtSecret, clientOrigin, production = false, random = Math.random }) {
  if (!db) throw new Error("A database connection is required.");
  if (!jwtSecret || jwtSecret.length < 32) throw new Error("JWT_SECRET must be at least 32 characters.");
  if (!clientOrigin) throw new Error("CLIENT_ORIGIN must be configured.");

  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: clientOrigin, credentials: true }));
  app.use(express.json({ limit: "32kb" }));

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    skipSuccessfulRequests: true,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many sign-in attempts. Try again later." }
  });

  function requireAdmin(req, res, next) {
    const token = req.cookies?.[COOKIE_NAME] || req.get("Cookie")?.split(";")
      .map(value => value.trim()).find(value => value.startsWith(`${COOKIE_NAME}=`))
      ?.slice(COOKIE_NAME.length + 1);
    if (!token) return res.status(401).json({ error: "Authentication required." });
    try {
      req.admin = jwt.verify(decodeURIComponent(token), jwtSecret, { issuer: "personality-assessment" });
      return next();
    } catch {
      return res.status(401).json({ error: "Authentication required." });
    }
  }

  app.get("/api/questions", (req, res) => {
    if (!validateEmptyRequest(req, res)) return;
    const publicQuestions = questions.map(question => {
      const { trait: _trait, key: _key, reverse: _reverse, ...publicQuestion } = question;
      if (question.type === "teamRole" || question.type === "complexity") {
        const options = [...publicQuestion.options];
        for (let index = options.length - 1; index > 0; index -= 1) {
          const swapIndex = Math.floor(random() * (index + 1));
          [options[index], options[swapIndex]] = [options[swapIndex], options[index]];
        }
        return { ...publicQuestion, options };
      }
      return publicQuestion;
    });
    return res.json(publicQuestions);
  });

  app.post("/api/submit", (req, res) => {
    if (!validateEmptyRequest(req, res)) return;
    const body = validated(submitSchema, req.body, res);
    if (!body) return;
    const answerIds = Object.keys(body.answers);
    if (answerIds.length !== questions.length || answerIds.some(id => !questionById.has(id))) {
      return res.status(400).json({ error: "Please answer every assessment question exactly once." });
    }
    for (const [id, answer] of Object.entries(body.answers)) {
      if (!questionById.get(id).options.some(option => option.value === answer)) {
        return res.status(400).json({ error: `Invalid answer for question ${id}.` });
      }
    }

    const scores = scoreAnswers(questions, body.answers);
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const save = db.transaction(() => {
      db.prepare("INSERT INTO respondents (id, name, created_at) VALUES (?, ?, ?)")
        .run(id, body.name, createdAt);
      const insertResponse = db.prepare(
        "INSERT INTO responses (respondent_id, question_id, answer) VALUES (?, ?, ?)"
      );
      for (const [questionId, answer] of Object.entries(body.answers)) {
        insertResponse.run(id, questionId, answer);
      }
      db.prepare(
        "INSERT INTO results (respondent_id, scores_json, primary_role, complexity_level, scoring_version) VALUES (?, ?, ?, ?, ?)"
      ).run(id, JSON.stringify(scores), scores.primaryRole, scores.complexity.label, SCORING_VERSION);
    });
    save();
    return res.status(201).json({
      id,
      name: body.name,
      createdAt,
      deletionRequestedAt: null,
      questionCount: answerIds.length,
      scores,
      primaryRole: scores.primaryRole,
      complexityLevel: scores.complexity.label,
      scoringVersion: SCORING_VERSION
    });
  });

  app.post("/api/respondents/:id/deletion-request", (req, res) => {
    if (!validateEmptyRequest(req, res, true)) return;
    const params = validated(z.object({ id: UUID_SCHEMA }), req.params, res);
    if (!params) return;
    const update = db.prepare(
      "UPDATE respondents SET deletion_requested_at = ? WHERE id = ?"
    ).run(new Date().toISOString(), params.id);
    if (!update.changes) return res.status(404).json({ error: "Respondent not found." });
    return res.status(202).json({ message: "Deletion request received." });
  });

  app.post("/api/admin/login", loginLimiter, (req, res) => {
    if (!validateEmptyRequest(req, res)) return;
    const body = validated(loginSchema, req.body, res);
    if (!body) return;
    const admin = db.prepare("SELECT id, email, password_hash FROM admins WHERE email = ?")
      .get(body.email.toLowerCase());
    if (!admin || !bcrypt.compareSync(body.password, admin.password_hash)) {
      return res.status(401).json({ error: "Email or password is incorrect." });
    }
    const token = jwt.sign(
      { sub: admin.id, email: admin.email },
      jwtSecret,
      { expiresIn: "8h", issuer: "personality-assessment" }
    );
    res.cookie(COOKIE_NAME, token, {
      httpOnly: true, secure: production, sameSite: "strict", path: "/api/admin", maxAge: 8 * 60 * 60 * 1000
    });
    return res.json({ email: admin.email });
  });

  app.post("/api/admin/logout", requireAdmin, (req, res) => {
    if (!validateEmptyRequest(req, res, true)) return;
    res.clearCookie(COOKIE_NAME, {
      httpOnly: true, secure: production, sameSite: "strict", path: "/api/admin"
    });
    return res.status(204).end();
  });

  app.get("/api/admin/session", requireAdmin, (req, res) => {
    if (!validateEmptyRequest(req, res)) return;
    return res.json({ email: req.admin.email });
  });

  app.post("/api/admin/password", requireAdmin, (req, res) => {
    if (!validateEmptyRequest(req, res)) return;
    const body = validated(passwordSchema, req.body, res);
    if (!body) return;
    const admin = db.prepare("SELECT id, password_hash FROM admins WHERE id = ?").get(req.admin.sub);
    if (!admin || !bcrypt.compareSync(body.currentPassword, admin.password_hash)) {
      return res.status(401).json({ error: "Current password is incorrect." });
    }
    const passwordHash = bcrypt.hashSync(body.newPassword, 12);
    db.prepare("UPDATE admins SET password_hash = ? WHERE id = ?").run(passwordHash, admin.id);
    return res.json({ message: "Password updated." });
  });

  app.get("/api/admin/results", requireAdmin, (req, res) => {
    const query = validated(resultsQuerySchema, req.query, res);
    if (!query) return;
    const sortColumn = {
      created_at: "respondents.created_at",
      name: "respondents.name",
      primary_role: "results.primary_role",
      complexity_level: "results.complexity_level"
    }[query.sort];
    const direction = query.order === "asc" ? "ASC" : "DESC";
    const rows = query.search
      ? db.prepare(`SELECT respondents.id, respondents.name, respondents.created_at, respondents.deletion_requested_at,
          results.scores_json, results.primary_role, results.complexity_level, results.scoring_version,
          (SELECT COUNT(*) FROM responses WHERE responses.respondent_id = respondents.id) AS question_count
        FROM respondents JOIN results ON results.respondent_id = respondents.id
        WHERE respondents.name LIKE ? ORDER BY ${sortColumn} ${direction}`)
        .all(`%${query.search}%`)
      : db.prepare(`SELECT respondents.id, respondents.name, respondents.created_at, respondents.deletion_requested_at,
          results.scores_json, results.primary_role, results.complexity_level, results.scoring_version,
          (SELECT COUNT(*) FROM responses WHERE responses.respondent_id = respondents.id) AS question_count
        FROM respondents JOIN results ON results.respondent_id = respondents.id
        ORDER BY ${sortColumn} ${direction}`).all();
    return res.json(rows.map(mapResult));
  });

  app.get("/api/admin/results/:id", requireAdmin, (req, res) => {
    if (!validateEmptyRequest(req, res)) return;
    const params = validated(z.object({ id: UUID_SCHEMA }), req.params, res);
    if (!params) return;
    const row = db.prepare(`SELECT respondents.id, respondents.name, respondents.created_at, respondents.deletion_requested_at,
        results.scores_json, results.primary_role, results.complexity_level, results.scoring_version,
        (SELECT COUNT(*) FROM responses WHERE responses.respondent_id = respondents.id) AS question_count
      FROM respondents JOIN results ON results.respondent_id = respondents.id WHERE respondents.id = ?`)
      .get(params.id);
    if (!row) return res.status(404).json({ error: "Respondent not found." });
    return res.json(mapResult(row));
  });

  app.delete("/api/admin/results/:id", requireAdmin, (req, res) => {
    if (!validateEmptyRequest(req, res, true)) return;
    const params = validated(z.object({ id: UUID_SCHEMA }), req.params, res);
    if (!params) return;
    const removed = db.prepare("DELETE FROM respondents WHERE id = ?").run(params.id);
    if (!removed.changes) return res.status(404).json({ error: "Respondent not found." });
    return res.status(204).end();
  });

  app.get("/api/admin/export.csv", requireAdmin, (req, res) => {
    if (!validateEmptyRequest(req, res)) return;
    const rows = db.prepare(`SELECT respondents.id, respondents.name, respondents.created_at,
        results.scores_json, results.primary_role, results.complexity_level, results.scoring_version,
        (SELECT COUNT(*) FROM responses WHERE responses.respondent_id = respondents.id) AS question_count
      FROM respondents JOIN results ON results.respondent_id = respondents.id
      ORDER BY respondents.created_at DESC`).all();
    const headers = [
      "id", "name", "created_at", "question_count", "scoring_version", "primary_role", "complexity_level",
      "Openness_percent", "Conscientiousness_percent", "Extraversion_percent",
      "Agreeableness_percent", "Emotional stability_percent", "Drive_percent",
      "Attention to detail_percent", "Stress tolerance_percent", "Cooperation_percent",
      "Initiative_percent", "Extraverted / Introverted_toward_b_percent",
      "Sensing / Intuitive_toward_b_percent", "Thinking / Feeling_toward_b_percent",
      "Structured / Flexible_toward_b_percent"
    ];
    const lines = [headers.map(csvCell).join(",")];
    for (const row of rows) {
      const scores = JSON.parse(row.scores_json);
      lines.push([
        row.id, row.name, row.created_at, row.question_count, row.scoring_version,
        row.primary_role, row.complexity_level,
        ...Object.values(scores.traits).map(value => value.percentage),
        ...Object.values(scores.preferences).map(value => value.towardB)
      ].map(csvCell).join(","));
    }
    res.type("text/csv").attachment("personality-assessment-results.csv")
      .send(`\uFEFF${lines.join("\r\n")}`);
  });

  app.use((err, _req, res, _next) => {
    console.error("API request failed:", err);
    if (res.headersSent) return;
    return res.status(500).json({ error: "An unexpected server error occurred." });
  });
  return app;
}

function mapResult(row) {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    deletionRequestedAt: row.deletion_requested_at,
    scores: JSON.parse(row.scores_json),
    questionCount: row.question_count,
    primaryRole: row.primary_role,
    complexityLevel: row.complexity_level,
    scoringVersion: row.scoring_version
  };
}

module.exports = { createApp, questions, SCORING_VERSION, COOKIE_NAME };
