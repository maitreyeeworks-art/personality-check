import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getQuestions } from "../api";

export default function HomePage() {
  const [name, setName] = useState(localStorage.getItem("pqa_name") ?? "");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [questionCount, setQuestionCount] = useState<number | null>(null);
  const [questionLoadError, setQuestionLoadError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    getQuestions().then(items => {
      if (active) setQuestionCount(items.length);
    }).catch(reason => {
      if (active) setQuestionLoadError(reason instanceof Error ? reason.message : "Assessment details could not be loaded.");
    });
    return () => { active = false; };
  }, []);

  function startAssessment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return setError("Enter a name or alias to continue.");
    if (!consent) return setError("Please read and accept the consent statement to continue.");
    localStorage.setItem("pqa_name", cleanName);
    localStorage.setItem("pqa_consent", "accepted");
    if (!sessionStorage.getItem("pqa_answers")) {
      sessionStorage.setItem("pqa_answers", localStorage.getItem("pqa_answers") ?? "{}");
    }
    navigate("/quiz");
  }

  return (
    <main>
      <section className="hero">
        <div className="hero__copy">
          <p className="eyebrow"><span className="eyebrow__line" /> A FIELD GUIDE TO HOW YOU WORK</p>
          <h1>Better work<br /><em>starts with</em><br />self-awareness.</h1>
          <p className="hero__description">
            A thoughtful snapshot of the ways you tend to think, collaborate, and move work forward.
            Not a label. A place to start a better conversation.
          </p>
          <div className="hero__meta">
            <span><strong>{questionCount ?? "—"}</strong> questions</span>
            <span>About <strong>15–20</strong> minutes</span>
            <span>Private by design</span>
          </div>
          {questionLoadError ? <p className="form-error" role="alert">{questionLoadError}</p> : null}
        </div>
        <div className="hero__art" aria-hidden="true">
          <div className="orbit orbit--one" />
          <div className="orbit orbit--two" />
          <div className="orbit orbit--three" />
          <div className="hero__sun">F</div>
          <div className="hero__caption"><span>REFLECTION / 01</span><span>INDIVIDUAL · WORK</span></div>
        </div>
      </section>

      <section className="intro-grid">
        <div className="intro-copy">
          <p className="eyebrow">A NOTE BEFORE YOU BEGIN</p>
          <h2>Curiosity, not<br />classification.</h2>
          <p>
            This original questionnaire explores broad work-style tendencies, preferences, team contributions,
            and the planning horizons you naturally consider. It is inspired by the idea that understanding
            differences helps people work together; it does not reproduce licensed assessment items.
          </p>
          <p>
            There are no right answers, and no response is better or worse. Choose what feels most like you
            most of the time, not what you think is expected.
          </p>
        </div>
        <form className="consent-panel" onSubmit={startAssessment}>
          <div className="panel-heading">
            <span className="panel-number">01</span>
            <div><p className="eyebrow">YOUR PROFILE</p><h2>Let’s begin</h2></div>
          </div>
          <label className="field-label" htmlFor="respondent-name">Name or alias</label>
          <input
            id="respondent-name"
            className="text-input"
            autoComplete="name"
            maxLength={80}
            value={name}
            onChange={event => setName(event.target.value)}
            placeholder="How should we address you?"
          />
          <label className="consent-check">
            <input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />
            <span>
              I understand my answers and computed profile will be stored for the administrator to review.
              I can request deletion using the link shown with my result.
            </span>
          </label>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <button className="button button--primary button--wide" type="submit">
            Start the assessment <span aria-hidden="true">↗</span>
          </button>
          <p className="panel-footnote">Your answers are saved in this browser tab as you go, so you can safely refresh this page.</p>
        </form>
      </section>

      <section className="principles-strip" aria-label="Assessment principles">
        <div><span>01</span><strong>Self-reported</strong><p>A reflection, not a verdict.</p></div>
        <div><span>02</span><strong>No type labels</strong><p>Preferences shown as a spectrum.</p></div>
        <div><span>03</span><strong>Context matters</strong><p>Discuss alongside real experience.</p></div>
      </section>
      <footer className="page-footer">
        <span>FIELDNOTES <span aria-hidden="true">/</span> PERSONALITY PROFILE ASSESSMENT</span>
        <Link to="/admin/login">Administrator sign in</Link>
      </footer>
    </main>
  );
}
