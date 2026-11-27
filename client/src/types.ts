export type AnswerValue = number | string;

export interface AnswerOption {
  label: string;
  value: AnswerValue;
}

export interface Question {
  id: string;
  part: 1 | 2 | 3 | 4;
  text?: string;
  type: "likert" | "preference" | "teamRole" | "complexity";
  a?: string;
  b?: string;
  options: AnswerOption[];
}

export interface TraitScore {
  percentage: number;
  band: "high" | "moderate" | "low";
  questions: number;
}

export interface Scores {
  traits: Record<string, TraitScore>;
  preferences: Record<string, { towardB: number; questions: number }>;
  teamRoles: Record<string, number>;
  complexity: {
    meanLevel: number;
    percentage: number;
    label: string;
    questions: number;
    note: string;
  };
  primaryRole: string;
  bigFive: string[];
}

export interface AssessmentResult {
  id: string;
  name: string;
  createdAt: string;
  deletionRequestedAt: string | null;
  questionCount?: number;
  scores: Scores;
  primaryRole: string;
  complexityLevel: string;
  scoringVersion: number;
}
