const { scoreAnswers, band } = require("./scoring.cjs");

const question = (id, type, options = {}) => ({ id, type, ...options });
const baseQuestions = [
  ...["Openness", "Conscientiousness", "Extraversion", "Agreeableness", "Emotional stability",
    "Drive", "Attention to detail", "Stress tolerance", "Cooperation", "Initiative"].flatMap((trait, index) => [
    question(`t${index}a`, "likert", { trait, reverse: false }),
    question(`t${index}b`, "likert", { trait, reverse: true })
  ]),
  ...["Extraverted / Introverted", "Sensing / Intuitive", "Thinking / Feeling", "Structured / Flexible"]
    .map((key, index) => question(`p${index}`, "preference", { key })),
  question("r1", "teamRole"),
  question("r2", "teamRole"),
  question("c1", "complexity"),
  question("c2", "complexity")
];

function answerSet({ likert = 5, preferences = 4, roles = ["Creator", "Advancer"], complexity = 4 } = {}) {
  return Object.fromEntries(baseQuestions.map(item => {
    if (item.type === "likert") return [item.id, likert];
    if (item.type === "preference") return [item.id, preferences];
    if (item.type === "teamRole") return [item.id, roles[item.id === "r1" ? 0 : 1]];
    return [item.id, complexity];
  }));
}

describe("scoreAnswers", () => {
  test("reverse scores Likert items before converting the trait mean to a percentage", () => {
    const result = scoreAnswers(baseQuestions, answerSet({ likert: 5 }));
    expect(result.traits.Openness.percentage).toBe(50);
    expect(result.traits.Openness.questions).toBe(2);
  });

  test("maps preference means to percentages toward B", () => {
    expect(scoreAnswers(baseQuestions, answerSet({ preferences: 4 })).preferences[
      "Extraverted / Introverted"
    ].towardB).toBe(100);
    expect(scoreAnswers(baseQuestions, answerSet({ preferences: 1 })).preferences[
      "Extraverted / Introverted"
    ].towardB).toBe(0);
  });

  test("uses the specified inclusive band boundaries", () => {
    expect(band(65)).toBe("high");
    expect(band(35)).toBe("low");
    expect(band(36)).toBe("moderate");
  });

  test("resolves team role ties in the documented role order", () => {
    expect(scoreAnswers(baseQuestions, answerSet()).primaryRole).toBe("Creator");
  });

  test("calculates complexity bands and the self-report note", () => {
    const result = scoreAnswers(baseQuestions, answerSet({ complexity: 2 }));
    expect(result.complexity).toMatchObject({
      meanLevel: 2,
      percentage: 33,
      label: "project",
      note: "Self-reported planning horizon, not an ability measure."
    });
  });

  test("fails rather than returning success-shaped scores for missing dimensions", () => {
    expect(() => scoreAnswers(baseQuestions, {})).toThrow("Missing answers for Openness");
  });
});
