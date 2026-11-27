require("dotenv").config({ path: require("node:path").resolve(__dirname, "../../.env") });
const crypto = require("node:crypto");
const path = require("node:path");
const { openDatabase, seedAdmin } = require("../database.cjs");
const { questions, SCORING_VERSION } = require("../app.cjs");
const { scoreAnswers } = require("../scoring.cjs");
const legacyQuestions = require("../data/questions.v1.json");

const names = [
  "Avery Morgan", "Casey Rivera", "Devon Patel", "Emery Johnson", "Finley Chen",
  "Harper Williams", "Indigo Brooks", "Jamie Okafor", "Kai Thompson", "Logan Singh",
  "Micah Turner", "Noah Kim", "Oakley James", "Parker Diaz", "Quinn Ahmed",
  "Riley Bennett", "Sage Walker", "Taylor Nguyen", "Uma Cooper", "Val Ellis"
];

function createRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function buildAnswers(random, respondentIndex, questionSet) {
  return Object.fromEntries(questionSet.map((question, questionIndex) => {
    if (question.type === "likert") return [question.id, 1 + Math.floor(random() * 5)];
    if (question.type === "preference") return [question.id, 1 + Math.floor(random() * 4)];
    if (question.type === "teamRole") {
      const roleIndex = (respondentIndex + questionIndex + Math.floor(random() * 4)) % question.options.length;
      return [question.id, question.options[roleIndex].value];
    }
    return [question.id, 1 + Math.floor(random() * 4)];
  }));
}

if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
  throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD in the project .env file before seeding.");
}
const databasePath = process.env.DATABASE_PATH
  ? path.resolve(__dirname, "..", "..", process.env.DATABASE_PATH)
  : path.join(__dirname, "..", "data", "assessment.sqlite");
const db = openDatabase(databasePath);
seedAdmin(db, process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
const insertRespondent = db.prepare("INSERT INTO respondents (id, name, created_at) VALUES (?, ?, ?)");
const insertResponse = db.prepare(
  "INSERT INTO responses (respondent_id, question_id, answer) VALUES (?, ?, ?)"
);
const insertResult = db.prepare(
  "INSERT INTO results (respondent_id, scores_json, primary_role, complexity_level, scoring_version) VALUES (?, ?, ?, ?, ?)"
);
const random = createRandom(20261116);
const seed = db.transaction(() => {
  names.forEach((name, respondentIndex) => {
    const usesLegacySet = respondentIndex % 2 === 0;
    const questionSet = usesLegacySet ? legacyQuestions : questions;
    const scoringVersion = usesLegacySet ? SCORING_VERSION - 1 : SCORING_VERSION;
    const answers = buildAnswers(random, respondentIndex, questionSet);
    const scores = scoreAnswers(questionSet, answers);
    const id = crypto.randomUUID();
    const createdAt = new Date(Date.now() - respondentIndex * 86_400_000).toISOString();
    insertRespondent.run(id, name, createdAt);
    for (const [questionId, answer] of Object.entries(answers)) {
      insertResponse.run(id, questionId, answer);
    }
    insertResult.run(id, JSON.stringify(scores), scores.primaryRole, scores.complexity.label, scoringVersion);
  });
});
seed();
db.close();
console.log(`Created ${names.length} demo respondent profiles.`);
