import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import SummaryCard from "./SummaryCard";
import type { AssessmentResult } from "../types";

const traitNames = [
  "Openness", "Conscientiousness", "Extraversion", "Agreeableness", "Emotional stability",
  "Drive", "Attention to detail", "Stress tolerance", "Cooperation", "Initiative"
];

const result: AssessmentResult = {
  id: "cb908cbc-5456-47c6-8864-aeac4d142000",
  name: "Jordan Example",
  createdAt: "2026-03-20T12:00:00.000Z",
  deletionRequestedAt: null,
  primaryRole: "Creator",
  complexityLevel: "strategic",
  scoringVersion: 1,
  scores: {
    traits: Object.fromEntries(traitNames.map((name, index) => [name, {
      percentage: 40 + index * 5, band: index < 3 ? "moderate" : "high", questions: 4
    }])),
    preferences: {
      "Extraverted / Introverted": { towardB: 65, questions: 3 },
      "Sensing / Intuitive": { towardB: 55, questions: 3 },
      "Thinking / Feeling": { towardB: 45, questions: 3 },
      "Structured / Flexible": { towardB: 35, questions: 3 }
    },
    teamRoles: { Creator: 50, Advancer: 25, Refiner: 13, Executor: 12 },
    complexity: {
      meanLevel: 3, percentage: 67, label: "strategic", questions: 6,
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
    expect(screen.getByText(/not an ability measure/)).toBeInTheDocument();
    expect(screen.getByText(/not a diagnosis or a validated selection test/)).toBeInTheDocument();
  });
});
