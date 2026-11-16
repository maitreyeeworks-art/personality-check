const request = require("supertest");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const { openDatabase, seedAdmin } = require("./database.cjs");
const { createApp, questions } = require("./app.cjs");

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
      scoringVersion: 1
    });
    expect(response.body.scores.traits.Openness.questions).toBe(4);
    expect(response.body.scores.primaryRole).toBe("Creator");
    expect(db.prepare("SELECT COUNT(*) AS count FROM responses").get().count).toBe(questions.length);
  });

  test("hides scoring keys and reverse flags from the public question payload", async () => {
    const response = await request(app).get("/api/questions");
    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(66);
    expect(response.body[0]).not.toHaveProperty("trait");
    expect(response.body[0]).not.toHaveProperty("reverse");
  });

  test("contains four Likert items with two reverse-scored statements per trait", () => {
    const likert = questions.filter(question => question.type === "likert");
    const traits = [...new Set(likert.map(question => question.trait))];
    expect(questions).toHaveLength(66);
    expect(traits).toHaveLength(10);
    for (const trait of traits) {
      const items = likert.filter(question => question.trait === trait);
      expect(items).toHaveLength(4);
      expect(items.filter(question => question.reverse)).toHaveLength(2);
    }
  });

  test("rejects query parameters on the public question endpoint", async () => {
    const response = await request(app).get("/api/questions?admin=true");
    expect(response.status).toBe(400);
  });
});
