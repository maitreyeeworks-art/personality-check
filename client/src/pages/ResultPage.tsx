import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { requestDeletion } from "../api";
import SummaryCard from "../components/SummaryCard";
import type { AssessmentResult } from "../types";

function readResult(): AssessmentResult | null {
  const saved = localStorage.getItem("pqa_result");
  if (!saved) return null;
  try {
    const result: unknown = JSON.parse(saved);
    if (typeof result === "object" && result !== null
      && "id" in result && typeof result.id === "string"
      && "name" in result && typeof result.name === "string"
      && "createdAt" in result && typeof result.createdAt === "string"
      && "primaryRole" in result && typeof result.primaryRole === "string"
      && "complexityLevel" in result && typeof result.complexityLevel === "string"
      && "scores" in result && typeof result.scores === "object" && result.scores !== null) {
      return result as AssessmentResult;
    }
  } catch {
    localStorage.removeItem("pqa_result");
  }
  return null;
}

export default function ResultPage() {
  const { id = "" } = useParams();
  const result = readResult();
  const [deletionStatus, setDeletionStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function askForDeletion() {
    setBusy(true);
    setError("");
    try {
      const response = await requestDeletion(id);
      setDeletionStatus(response.message);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The request could not be sent.");
    } finally {
      setBusy(false);
    }
  }

  if (!result || result.id !== id) {
    return (
      <main className="center-state">
        <p className="eyebrow">PROFILE SAVED</p>
        <h1>Your result is not available on this device.</h1>
        <p>For privacy, the complete result card is kept in this browser session.</p>
        <Link className="button button--primary" to="/">Return home</Link>
      </main>
    );
  }

  return (
    <main className="result-page">
      <header className="result-heading">
        <p className="eyebrow"><span className="success-dot" /> SAVED SUCCESSFULLY</p>
        <h1>A useful place<br /><em>to begin.</em></h1>
        <p>Your profile is ready. Save or print a copy for your own reference.</p>
      </header>
      <SummaryCard result={result} />
      <section className="deletion-panel">
        <div>
          <h2>Your data, your choice.</h2>
          <p>You may ask the administrator to delete this response at any time.</p>
        </div>
        {deletionStatus ? <p className="success-message" role="status">{deletionStatus}</p> : (
          <button className="button button--quiet" type="button" onClick={askForDeletion} disabled={busy}>
            {busy ? "Sending request…" : "Request deletion"}
          </button>
        )}
      </section>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <div className="result-actions">
        <button className="button button--primary" type="button" onClick={() => window.print()}>Print / save PDF</button>
        <Link className="text-link" to="/">Return to home</Link>
      </div>
    </main>
  );
}
