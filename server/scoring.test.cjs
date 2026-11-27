const { scoreAnswers, band } = require("./scoring.cjs");

const baseQuestions = require("./data/questions.json");

function answerSet({ likert = 5, preferences = 4, roles = ["Creator", "Advancer"], complexity = 4 } = {}) {
  let roleIndex = 0;
  return Object.fromEntries(baseQuestions.map(item => {
    if (item.type === "likert") return [item.id, likert];
    if (item.type === "preference") return [item.id, preferences];
    if (item.type === "teamRole") {
      const answer = roles[roleIndex % roles.length];
      roleIndex += 1;
      return [item.id, answer];
    }
    return [item.id, complexity];
  }));
}

describe("scoreAnswers", () => {
  test("reverse scores Likert items before converting the trait mean to a percentage", () => {
    const result = scoreAnswers(baseQuestions, answerSet({ likert: 5 }));
    expect(result.traits.Openness.percentage).toBe(50);
    expect(result.traits.Openness.questions).toBe(baseQuestions.filter(item =>
      item.type === "likert" && item.trait === "Openness"
    ).length);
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

  test("calculates team role percentages from the complete current question set", () => {
    const teamQuestions = baseQuestions.filter(item => item.type === "teamRole");
    const answers = answerSet({ roles: ["Creator", "Advancer"] });
    const result = scoreAnswers(baseQuestions, answers);
    const creatorPicks = teamQuestions.filter((_item, index) => index % 2 === 0).length;
    expect(result.teamRoles.Creator).toBe(Math.round(creatorPicks / teamQuestions.length * 100));
    expect(result.teamRoles.Advancer).toBe(Math.round((teamQuestions.length - creatorPicks) / teamQuestions.length * 100));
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
