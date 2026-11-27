const request = require("supertest");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const { openDatabase, seedAdmin } = require("./database.cjs");
const { createApp, questions } = require("./app.cjs");
const legacyQuestions = require("./data/questions.v1.json");
const { scoreAnswers } = require("./scoring.cjs");

describe("assessment API", () => {
  let db;
  let app;
  beforeEach(() => {
    db = openDatabase(":memory:");
    seedAdmin(db, "admin@example.com", "correct-horse-battery", bcrypt);
    app = createApp({
      db,
      jwtSecret: "test-secret-that-is-long-enough-for-the-jwt",
      clientOrigin: "http://localhost:5173"
    });
  });
  afterEach(() => db.close());

  test("rejects an incorrect admin login", async () => {
    const response = await request(app).post("/api/admin/login")
      .send({ email: "admin@example.com", password: "wrong-password" });
    expect(response.status).toBe(401);
  });

  test("sets a secure-scope HTTP-only admin cookie after a valid login", async () => {
    const response = await request(app).post("/api/admin/login")
      .send({ email: "ADMIN@example.com", password: "correct-horse-battery" });
    expect(response.status).toBe(200);
    expect(response.headers["set-cookie"][0]).toMatch(/HttpOnly/i);
    expect(response.headers["set-cookie"][0]).toMatch(/SameSite=Strict/i);
  });

  test("returns 401 for protected routes without an admin cookie", async () => {
    const response = await request(app).get("/api/admin/results");
    expect(response.status).toBe(401);
  });

  test("allows an authenticated admin to delete a respondent record", async () => {
    const id = crypto.randomUUID();
    db.prepare("INSERT INTO respondents (id, name, created_at) VALUES (?, ?, ?)")
      .run(id, "Delete test", new Date().toISOString());
    db.prepare(`INSERT INTO results
      (respondent_id, scores_json, primary_role, complexity_level, scoring_version)
      VALUES (?, ?, ?, ?, ?)`).run(id, "{}", "Creator", "project", 1);
    const login = await request(app).post("/api/admin/login")
      .send({ email: "admin@example.com", password: "correct-horse-battery" }).expect(200);
    const cookie = login.headers["set-cookie"][0].split(";")[0];
    await request(app).delete(`/api/admin/results/${id}`).set("Cookie", cookie).expect(204);
    expect(db.prepare("SELECT COUNT(*) AS count FROM respondents WHERE id = ?").get(id).count).toBe(0);
  });

  test("records a respondent deletion request without exposing other records", async () => {
    const id = crypto.randomUUID();
    db.prepare("INSERT INTO respondents (id, name, created_at) VALUES (?, ?, ?)")
      .run(id, "Deletion request test", new Date().toISOString());
    const response = await request(app).post(`/api/respondents/${id}/deletion-request`);
    expect(response.status).toBe(202);
    expect(db.prepare("SELECT deletion_requested_at FROM respondents WHERE id = ?").get(id).deletion_requested_at)
      .toBeTruthy();
  });

  test("validates submit input and rejects incomplete answers", async () => {
    const response = await request(app).post("/api/submit")
      .send({ name: "Test respondent", answers: { "bf-o-1": 4 } });
    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/every assessment question/i);
  });

  test("saves a complete response and returns server-computed scores", async () => {
    const answers = Object.fromEntries(questions.map(question => [
      question.id, question.type === "teamRole" ? "Creator"
        : question.type === "complexity" ? 2 : question.options[2].value
    ]));
    const response = await request(app).post("/api/submit").send({ name: "Jordan Example", answers });
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      name: "Jordan Example",
      primaryRole: "Creator",
      complexityLevel: "project",
      scoringVersion: 2
    });
    expect(response.body.questionCount).toBe(questions.length);
    expect(response.body.scores.traits.Openness.questions).toBe(
      questions.filter(question => question.type === "likert" && question.trait === "Openness").length
    );
    expect(response.body.scores.primaryRole).toBe("Creator");
    expect(db.prepare("SELECT COUNT(*) AS count FROM responses").get().count).toBe(questions.length);
  });

  test("hides scoring keys and reverse flags from the public question payload", async () => {
    const response = await request(app).get("/api/questions");
    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(questions.length);
    expect(response.body.map(question => question.id)).toEqual(questions.map(question => question.id));
    const servedParts = response.body.map(question => question.part);
    expect(servedParts).toEqual([...servedParts].sort((first, second) => first - second));
    expect(response.body[0]).not.toHaveProperty("trait");
    expect(response.body[0]).not.toHaveProperty("reverse");
  });

  test("balances positive and reverse-scored Likert statements within each trait", () => {
    const likert = questions.filter(question => question.type === "likert");
    const traits = [...new Set(likert.map(question => question.trait))];
    expect(traits).toHaveLength(10);
    for (const trait of traits) {
      const items = likert.filter(question => question.trait === trait);
      expect(items.length).toBe(likert.length / traits.length);
      expect(items.filter(question => question.reverse)).toHaveLength(items.length / 2);
    }
  });

  test("rejects a submission from the previous question set", async () => {
    const answers = Object.fromEntries(legacyQuestions.map(question => [
      question.id, question.type === "teamRole" ? "Creator"
        : question.type === "complexity" ? 2 : question.options[2].value
    ]));
    const response = await request(app).post("/api/submit")
      .send({ name: "Legacy draft", answers });
    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/every assessment question/i);
  });

  test("rejects an answer for an unknown question ID", async () => {
    const answers = Object.fromEntries(questions.map(question => [
      question.id, question.type === "teamRole" ? "Creator"
        : question.type === "complexity" ? 2 : question.options[2].value
    ]));
    const [replacedId] = Object.keys(answers);
    delete answers[replacedId];
    answers["unknown-question"] = 3;
    const response = await request(app).post("/api/submit")
      .send({ name: "Unknown question", answers });
    expect(response.status).toBe(400);
  });

  test("preserves older saved scores in admin results and CSV", async () => {
    const id = crypto.randomUUID();
    const answers = Object.fromEntries(legacyQuestions.map(question => [
      question.id, question.type === "teamRole" ? "Creator"
        : question.type === "complexity" ? 2 : question.options[2].value
    ]));
    const scores = scoreAnswers(legacyQuestions, answers);
    db.prepare("INSERT INTO respondents (id, name, created_at) VALUES (?, ?, ?)")
      .run(id, "Legacy profile", new Date().toISOString());
    const insertResponse = db.prepare(
      "INSERT INTO responses (respondent_id, question_id, answer) VALUES (?, ?, ?)"
    );
    for (const [questionId, answer] of Object.entries(answers)) insertResponse.run(id, questionId, answer);
    db.prepare(`INSERT INTO results
      (respondent_id, scores_json, primary_role, complexity_level, scoring_version)
      VALUES (?, ?, ?, ?, ?)`).run(id, JSON.stringify(scores), scores.primaryRole, scores.complexity.label, 1);
    const login = await request(app).post("/api/admin/login")
      .send({ email: "admin@example.com", password: "correct-horse-battery" }).expect(200);
    const cookie = login.headers["set-cookie"][0].split(";")[0];

    const list = await request(app).get("/api/admin/results").set("Cookie", cookie).expect(200);
    expect(list.body).toContainEqual(expect.objectContaining({
      id,
      questionCount: legacyQuestions.length,
      scoringVersion: 1,
      scores
    }));

    const result = await request(app).get(`/api/admin/results/${id}`).set("Cookie", cookie).expect(200);
    expect(result.body).toMatchObject({
      id,
      questionCount: legacyQuestions.length,
      scoringVersion: 1,
      scores
    });

    const csv = await request(app).get("/api/admin/export.csv").set("Cookie", cookie).expect(200);
    const lines = csv.text.replace(/^\uFEFF/, "").split("\r\n");
    expect(lines[0]).toContain('"question_count"');
    expect(lines[0]).toContain('"scoring_version"');
    const legacyLine = lines.find(line => line.includes(id));
    expect(legacyLine).toContain(`"${legacyQuestions.length}"`);
    expect(legacyLine).toContain('"1"');
    expect(legacyLine).toContain(`"${scores.traits.Openness.percentage}"`);
  });

  test("rejects query parameters on the public question endpoint", async () => {
    const response = await request(app).get("/api/questions?admin=true");
    expect(response.status).toBe(400);
  });
});
