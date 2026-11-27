import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import SummaryCard from "./SummaryCard";
import type { AssessmentResult } from "../types";
import currentQuestions from "../../../server/data/questions.json";
import legacyQuestions from "../../../server/data/questions.v1.json";

const traitNames = [
  "Openness", "Conscientiousness", "Extraversion", "Agreeableness", "Emotional stability",
  "Drive", "Attention to detail", "Stress tolerance", "Cooperation", "Initiative"
];

const result: AssessmentResult = {
  id: "cb908cbc-5456-47c6-8864-aeac4d142000",
  name: "Jordan Example",
  createdAt: "2026-03-20T12:00:00.000Z",
  deletionRequestedAt: null,
  questionCount: currentQuestions.length,
  primaryRole: "Creator",
  complexityLevel: "strategic",
  scoringVersion: 2,
  scores: {
    traits: Object.fromEntries(traitNames.map((name, index) => [name, {
      percentage: 40 + index * 5, band: index < 3 ? "moderate" : "high",
      questions: currentQuestions.filter(question => question.type === "likert" && question.trait === name).length
    }])),
    preferences: {
      "Extraverted / Introverted": {
        towardB: 65, questions: currentQuestions.filter(question => question.type === "preference" && question.key === "Extraverted / Introverted").length
      },
      "Sensing / Intuitive": {
        towardB: 55, questions: currentQuestions.filter(question => question.type === "preference" && question.key === "Sensing / Intuitive").length
      },
      "Thinking / Feeling": {
        towardB: 45, questions: currentQuestions.filter(question => question.type === "preference" && question.key === "Thinking / Feeling").length
      },
      "Structured / Flexible": {
        towardB: 35, questions: currentQuestions.filter(question => question.type === "preference" && question.key === "Structured / Flexible").length
      }
    },
    teamRoles: { Creator: 50, Advancer: 25, Refiner: 13, Executor: 12 },
    complexity: {
      meanLevel: 3, percentage: 67, label: "strategic",
      questions: currentQuestions.filter(question => question.type === "complexity").length,
      note: "Self-reported planning horizon, not an ability measure."
    },
    primaryRole: "Creator",
    bigFive: traitNames.slice(0, 5)
  }
};

describe("SummaryCard", () => {
  it("shows a professional profile, every dimension, and the self-report caveat", () => {
    render(<SummaryCard result={result} />);
    expect(screen.getByRole("article", { name: "Personality profile for Jordan Example" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Creator" })).toBeInTheDocument();
    expect(screen.getByText("Attention to detail")).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`${currentQuestions.length}-question version`))).toBeInTheDocument();
    expect(screen.getByText(/not an ability measure/)).toBeInTheDocument();
    expect(screen.getByText(/not a diagnosis or a validated selection test/)).toBeInTheDocument();
  });

  it("renders a stored older question-set result without changing its saved scores", () => {
    const oldResult: AssessmentResult = {
      ...result,
      questionCount: legacyQuestions.length,
      scoringVersion: 1,
      scores: {
        ...result.scores,
        traits: Object.fromEntries(traitNames.map(name => [name, {
          ...result.scores.traits[name],
          questions: legacyQuestions.filter(question => question.type === "likert" && question.trait === name).length
        }])),
        preferences: Object.fromEntries(Object.entries(result.scores.preferences).map(([name, score]) => [
          name, {
            ...score,
            questions: legacyQuestions.filter(question => question.type === "preference" && question.key === name).length
          }
        ])),
        complexity: {
          ...result.scores.complexity,
          questions: legacyQuestions.filter(question => question.type === "complexity").length
        }
      }
    };
    const savedScores = structuredClone(oldResult.scores);
    render(<SummaryCard result={oldResult} />);
    expect(screen.getByText(new RegExp(`${legacyQuestions.length}-question version`))).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`Openness \\(${oldResult.scores.traits.Openness.questions} items\\)`))).toBeInTheDocument();
    expect(oldResult.scores).toEqual(savedScores);
  });
});
