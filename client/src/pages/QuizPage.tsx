import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getQuestions, submitAssessment } from "../api";
import type { AnswerValue, Question } from "../types";

const partNames = ["", "How you tend to work", "Everyday preferences", "How you contribute", "Planning horizons"];

function readSavedAnswers(): Record<string, AnswerValue> {
  const saved = sessionStorage.getItem("pqa_answers") ?? localStorage.getItem("pqa_answers");
  if (!saved) return {};
  try {
    const parsed: unknown = JSON.parse(saved);
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      sessionStorage.setItem("pqa_answers", saved);
      localStorage.removeItem("pqa_answers");
      return parsed as Record<string, AnswerValue>;
    }
    throw new Error("Saved answers are not an object.");
  } catch {
    sessionStorage.removeItem("pqa_answers");
    localStorage.removeItem("pqa_answers");
    return {};
  }
}

function readSavedProgress(): number {
  const saved = sessionStorage.getItem("pqa_progress") ?? localStorage.getItem("pqa_progress");
  const value = Number(saved ?? 0);
  const progress = Number.isInteger(value) && value >= 0 ? value : 0;
  sessionStorage.setItem("pqa_progress", String(progress));
  localStorage.removeItem("pqa_progress");
  return progress;
}

export default function QuizPage() {
  const navigate = useNavigate();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>(readSavedAnswers);
  const [index, setIndex] = useState(readSavedProgress);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (localStorage.getItem("pqa_consent") !== "accepted" || !localStorage.getItem("pqa_name")) {
      navigate("/", { replace: true });
      return;
    }
    let active = true;
    getQuestions().then(items => {
      if (!active) return;
      setQuestions(items);
      setIndex(current => Math.min(current, items.length - 1));
      setLoading(false);
    }).catch(reason => {
      if (!active) return;
      setError(reason instanceof Error ? reason.message : "Questions could not be loaded.");
      setLoading(false);
    });
    return () => { active = false; };
  }, [navigate]);

  const question = questions[index];
  const progress = useMemo(() => questions.length ? ((index + 1) / questions.length) * 100 : 0, [index, questions.length]);

  function choose(value: AnswerValue) {
    if (!question) return;
    const updated = { ...answers, [question.id]: value };
    setAnswers(updated);
    sessionStorage.setItem("pqa_answers", JSON.stringify(updated));
    setError("");
  }

  function moveTo(nextIndex: number) {
    setIndex(nextIndex);
    sessionStorage.setItem("pqa_progress", String(nextIndex));
    localStorage.removeItem("pqa_progress");
    setError("");
  }

  async function continueAssessment() {
    if (!question || answers[question.id] === undefined) {
      setError("Choose one response before continuing.");
      return;
    }
    if (index < questions.length - 1) {
      moveTo(index + 1);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await submitAssessment({
        name: localStorage.getItem("pqa_name") ?? "",
        answers
      });
      localStorage.setItem("pqa_result", JSON.stringify(result));
      sessionStorage.removeItem("pqa_answers");
      sessionStorage.removeItem("pqa_progress");
      localStorage.removeItem("pqa_answers");
      localStorage.removeItem("pqa_progress");
      navigate(`/result/${result.id}`, { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Your profile could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <main className="center-state"><p>Preparing your questions…</p></main>;
  if (!questions.length) {
    return <main className="center-state"><p className="form-error" role="alert">{error || "No questions are available."}</p><Link className="text-link" to="/">Return home</Link></main>;
  }
  const selected = question ? answers[question.id] : undefined;

  return (
    <main className="quiz-shell">
      <div className="quiz-topline"><Link to="/" className="wordmark">FIELDNOTES <span>/</span> ASSESSMENT</Link><span>YOUR REFLECTION</span></div>
      <div className="quiz-progress-copy">
        <span>QUESTION {index + 1} <span className="muted">/ {questions.length}</span></span>
        <span>PART {question?.part} <span className="muted">/ 4</span></span>
      </div>
      <div className="progress-track" role="progressbar" aria-label="Assessment progress" aria-valuenow={index + 1} aria-valuemin={1} aria-valuemax={questions.length}>
        <span style={{ width: `${progress}%` }} />
      </div>
      <section className="question-panel">
        <p className="eyebrow">PART {question?.part} · {partNames[question?.part ?? 1]}</p>
        {question?.type === "preference" ? (
          <>
            <h1 className="question-title">Which approach feels more natural?</h1>
            <div className="preference-pair">
              <p><span>A</span>{question.a}</p>
              <p><span>B</span>{question.b}</p>
            </div>
            <div className="preference-options" role="group" aria-label="Choose which statement feels more natural">
              {question.options.map(option => (
                <button
                  type="button"
                  className={`answer-option${selected === option.value ? " answer-option--selected" : ""}`}
                  aria-pressed={selected === option.value}
                  key={String(option.value)}
                  onClick={() => choose(option.value)}
                >
                  <span>{option.label}</span>
                  <small>{option.value === 1 ? question.a : option.value === 2 ? `Mostly: ${question.a}` : option.value === 3 ? `Mostly: ${question.b}` : question.b}</small>
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <h1 className="question-title">{question?.text}</h1>
            {question?.type === "likert" ? (
              <p className="question-hint">Choose how much you agree with this statement.</p>
            ) : null}
            <div className={`answer-options${question?.type === "likert" ? " answer-options--likert" : ""}`} role="group" aria-label="Answer choices">
              {question?.options.map(option => (
                <button
                  type="button"
                  className={`answer-option${selected === option.value ? " answer-option--selected" : ""}`}
                  aria-pressed={selected === option.value}
                  key={String(option.value)}
                  onClick={() => choose(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </>
        )}
        {error ? <p className="form-error" role="alert">{error}</p> : null}
      </section>
      <nav className="quiz-controls" aria-label="Question navigation">
        <button className="button button--quiet" type="button" onClick={() => moveTo(index - 1)} disabled={index === 0 || busy}>
          <span aria-hidden="true">←</span> Back
        </button>
        <button className="button button--primary" type="button" onClick={continueAssessment} disabled={busy}>
          {busy ? "Saving…" : index === questions.length - 1 ? "Finish & save" : "Continue"}
          <span aria-hidden="true">→</span>
        </button>
      </nav>
      <p className="quiz-save-note"><span aria-hidden="true">✓</span> Your responses are saved on this device as you go.</p>
    </main>
  );
}
