const ROLE_ORDER = ["Creator", "Advancer", "Refiner", "Executor"];
const TRAIT_ORDER = [
  "Openness", "Conscientiousness", "Extraversion", "Agreeableness",
  "Emotional stability", "Drive", "Attention to detail", "Stress tolerance",
  "Cooperation", "Initiative"
];
const BIG_FIVE = TRAIT_ORDER.slice(0, 5);
const PREFERENCE_ORDER = [
  "Extraverted / Introverted", "Sensing / Intuitive",
  "Thinking / Feeling", "Structured / Flexible"
];
const COMPLEXITY_LABELS = ["task", "project", "strategic", "long-horizon"];
const round = value => Math.round(value);
const band = percentage => percentage >= 65 ? "high" : percentage <= 35 ? "low" : "moderate";

function scoreAnswers(questions, answers) {
  const scoreById = new Map(questions.map(question => [question.id, question]));
  const traitValues = Object.fromEntries(TRAIT_ORDER.map(name => [name, []]));
  const preferences = Object.fromEntries(PREFERENCE_ORDER.map(name => [name, []]));
  const roles = Object.fromEntries(ROLE_ORDER.map(name => [name, 0]));
  const complexity = [];

  for (const [questionId, answer] of Object.entries(answers)) {
    const question = scoreById.get(questionId);
    if (!question) throw new Error(`Unknown question: ${questionId}`);
    if (question.type === "likert") {
      traitValues[question.trait].push(question.reverse ? 6 - answer : answer);
    } else if (question.type === "preference") {
      preferences[question.key].push(answer);
    } else if (question.type === "teamRole") {
      roles[answer] += 1;
    } else if (question.type === "complexity") {
      complexity.push(answer);
    }
  }

  const traits = Object.fromEntries(TRAIT_ORDER.map(name => {
    const values = traitValues[name];
    if (!values.length) throw new Error(`Missing answers for ${name}`);
    const percentage = round(((values.reduce((sum, value) => sum + value, 0) / values.length) - 1) / 4 * 100);
    return [name, { percentage, band: band(percentage), questions: values.length }];
  }));
  const preferenceScores = Object.fromEntries(PREFERENCE_ORDER.map(name => {
    const values = preferences[name];
    if (!values.length) throw new Error(`Missing answers for ${name}`);
    const percentage = round(((values.reduce((sum, value) => sum + value, 0) / values.length) - 1) / 3 * 100);
    return [name, { towardB: percentage, questions: values.length }];
  }));

  const teamQuestionCount = questions.filter(question => question.type === "teamRole").length;
  if (!teamQuestionCount || !Object.values(roles).some(count => count > 0)) {
    throw new Error("Missing team role answers");
  }
  const roleShares = Object.fromEntries(ROLE_ORDER.map(role => [
    role, round(roles[role] / teamQuestionCount * 100)
  ]));
  const primaryRole = ROLE_ORDER.reduce((best, role) =>
    roles[role] > roles[best] ? role : best, ROLE_ORDER[0]);
  if (!complexity.length) throw new Error("Missing complexity answers");
  const complexityMean = complexity.reduce((sum, value) => sum + value, 0) / complexity.length;
  const complexityIndex = complexityMean < 1.75 ? 0
    : complexityMean < 2.5 ? 1
      : complexityMean < 3.25 ? 2 : 3;

  return {
    traits,
    preferences: preferenceScores,
    teamRoles: roleShares,
    complexity: {
      meanLevel: Number(complexityMean.toFixed(2)),
      percentage: round((complexityMean - 1) / 3 * 100),
      label: COMPLEXITY_LABELS[complexityIndex],
      questions: complexity.length,
      note: "Self-reported planning horizon, not an ability measure."
    },
    primaryRole,
    bigFive: BIG_FIVE
  };
}

module.exports = {
  scoreAnswers,
  band,
  ROLE_ORDER,
  TRAIT_ORDER,
  BIG_FIVE,
  PREFERENCE_ORDER,
  COMPLEXITY_LABELS
};
