import type { AssessmentResult } from "../types";

const traitDescriptions: Record<string, {
  highStrength: string; highWatch: string; lowStrength: string; lowWatch: string;
  moderateStrength: string; moderateWatch: string;
}> = {
  Openness: {
    highStrength: "Brings curiosity and fresh perspectives to unfamiliar problems.",
    highWatch: "May benefit from a clear stopping point when exploring many possibilities.",
    lowStrength: "Brings continuity and depth through familiar, proven methods.",
    lowWatch: "May benefit from deliberately exploring unfamiliar possibilities.",
    moderateStrength: "Can balance familiar approaches with new possibilities.",
    moderateWatch: "Consider whether this situation calls for exploration or proven methods."
  },
  Conscientiousness: {
    highStrength: "Helps create dependable plans and follow-through.",
    highWatch: "May benefit from room to adapt when a plan no longer fits.",
    lowStrength: "Can adapt quickly when priorities or plans shift.",
    lowWatch: "May benefit from useful structure for follow-through and detail.",
    moderateStrength: "Can bring both organization and flexibility to a plan.",
    moderateWatch: "Consider how much structure this particular task needs."
  },
  Extraversion: {
    highStrength: "Can bring energy and connection to collaborative work.",
    highWatch: "May benefit from quiet time to reflect before decisions are final.",
    lowStrength: "Can bring thoughtful focus and make room for listening.",
    lowWatch: "May benefit from an explicit invitation to share in group discussions.",
    moderateStrength: "Can shift between focused work and group exchange.",
    moderateWatch: "Consider whether discussion or quiet reflection will help most here."
  },
  Agreeableness: {
    highStrength: "Can make space for different perspectives and shared progress.",
    highWatch: "May benefit from explicit invitations to raise a difficult concern.",
    lowStrength: "Can raise independent views and challenge a comfortable consensus.",
    lowWatch: "May benefit from checking how direct feedback lands with others.",
    moderateStrength: "Can make room for collaboration while holding a clear view.",
    moderateWatch: "Consider how to balance candor and connection in this context."
  },
  "Emotional stability": {
    highStrength: "Can offer steadiness when plans or circumstances change.",
    highWatch: "May benefit from a check-in that makes room to surface pressure early.",
    lowStrength: "Can notice risk signals and take potential issues seriously.",
    lowWatch: "May benefit from support when uncertainty or pressure persists.",
    moderateStrength: "Can be steady while remaining attentive to changing conditions.",
    moderateWatch: "Consider which support will help keep this work sustainable."
  }
};

const roleTips: Record<string, string> = {
  Creator: "Give room to explore possibilities, then pair ideas with a clear next step.",
  Advancer: "Share the purpose and invite them to build energy around a clear goal.",
  Refiner: "Bring them in early with evidence, open questions, and time to examine details.",
  Executor: "Agree priorities, owners, and timelines so they can turn intent into progress."
};

const orderedRoles = ["Creator", "Advancer", "Refiner", "Executor"];

function ScoreBar({ label, percentage, note }: { label: string; percentage: number; note?: string }) {
  return (
    <div className="score-row">
      <div className="score-row__label">
        <span>{label}{note ? <small>{note}</small> : null}</span>
        <strong>{percentage}%</strong>
      </div>
      <div className="meter" role="meter" aria-label={`${label}: ${percentage}%`} aria-valuenow={percentage} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }} />
      </div>
    </div>
  );
}

export default function SummaryCard({ result }: { result: AssessmentResult }) {
  const traitEntries = Object.entries(result.scores.traits);
  const topTraits = [...traitEntries]
    .sort((a, b) => Math.abs(b[1].percentage - 50) - Math.abs(a[1].percentage - 50))
    .slice(0, 3);
  const extremes = result.scores.bigFive
    .map(name => [name, result.scores.traits[name]] as const)
    .sort((a, b) => Math.abs(b[1].percentage - 50) - Math.abs(a[1].percentage - 50))
    .slice(0, 3);
  const strengthFor = (name: string, percentage: number) => {
    const copy = traitDescriptions[name];
    return percentage >= 65 ? copy.highStrength
      : percentage <= 35 ? copy.lowStrength : copy.moderateStrength;
  };
  const watchFor = (name: string, percentage: number) => {
    const copy = traitDescriptions[name];
    return percentage >= 65 ? copy.highWatch
      : percentage <= 35 ? copy.lowWatch : copy.moderateWatch;
  };
  const strengths = extremes.map(([name, score]) => strengthFor(name, score.percentage));
  const watchOuts = extremes.map(([name, score]) => watchFor(name, score.percentage));
  const high = topTraits[0]?.[0] ?? "work style";
  const low = topTraits[1]?.[0] ?? "teamwork";
  const summary = `${result.name} reports a ${result.primaryRole.toLowerCase()}-leaning contribution style. Their strongest self-reported tendencies are ${high.toLowerCase()} and ${low.toLowerCase()}. Use these as conversation starters, alongside observed behavior and the context of the work.`;

  return (
    <article className="profile-card" aria-label={`Personality profile for ${result.name}`}>
      <div className="profile-card__inner">
        <div className="profile-card__eyebrow">
          <span>FIELDNOTES / PEOPLE &amp; WORK</span>
          <span>PROFILE No. {result.id.slice(0, 8).toUpperCase()}</span>
        </div>
        <header className="profile-card__header">
          <div className="profile-photo" aria-label="Profile photo placeholder">
            <span>{result.name.trim().charAt(0).toUpperCase()}</span>
            <small>PORTRAIT</small>
          </div>
          <div className="profile-card__identity">
            <p className="kicker">SELF-REPORTED WORK PROFILE</p>
            <h2>{result.name}</h2>
            <p className="profile-date">
              Completed <time dateTime={result.createdAt}>{new Date(result.createdAt).toLocaleDateString(undefined, {
                year: "numeric", month: "long", day: "numeric"
              })}</time>
            </p>
            {result.questionCount !== undefined
              ? <p className="profile-date">{result.questionCount}-question version</p>
              : null}
          </div>
          <div className="edition-mark"><span>FIELD</span><strong>01</strong></div>
        </header>

        <section className="profile-card__callout">
          <span className="role-seal" aria-hidden="true">✳</span>
          <div>
            <p className="kicker">PRIMARY TEAM ROLE</p>
            <h3>{result.primaryRole}</h3>
          </div>
        </section>

        <section className="card-section">
          <h3 className="section-title">A few notable tendencies</h3>
          <div className="badge-list">
            {topTraits.map(([name, score]) => (
              <span className="trait-badge" key={name}>{name}<strong>{score.percentage}%</strong></span>
            ))}
          </div>
        </section>

        <section className="card-section">
          <h3 className="section-title">Work-style dimensions</h3>
          <div className="score-grid">
            {traitEntries.map(([name, score]) => (
              <ScoreBar key={name} label={name} percentage={score.percentage} note={` · ${score.band}`} />
            ))}
          </div>
          <h4 className="subsection-title">Preferences · percentage toward the second statement</h4>
          <div className="score-grid score-grid--two">
            {Object.entries(result.scores.preferences).map(([name, score]) => (
              <ScoreBar key={name} label={name} percentage={score.towardB} />
            ))}
          </div>
          <h4 className="subsection-title">Team contributions</h4>
          <div className="score-grid score-grid--two">
            {orderedRoles.map(role => (
              <ScoreBar key={role} label={role} percentage={result.scores.teamRoles[role] ?? 0} />
            ))}
          </div>
          <h4 className="subsection-title">Self-reported planning horizon</h4>
          <ScoreBar
            label={`Complexity · ${result.scores.complexity.label}`}
            percentage={result.scores.complexity.percentage}
          />
          <p className="muted-note">{result.scores.complexity.note}</p>
        </section>

        <section className="profile-card__insights">
          <div className="insight-block">
            <h3 className="section-title">Potential contributions</h3>
            <ul>{strengths.map(item => <li key={item}>{item}</li>)}</ul>
          </div>
          <div className="insight-block">
            <h3 className="section-title">Questions to keep in mind</h3>
            <ul>{watchOuts.map(item => <li key={item}>{item}</li>)}</ul>
          </div>
        </section>

        <section className="working-tip">
          <p className="kicker">WORKING WITH {result.name.toUpperCase()}</p>
          <p>{roleTips[result.primaryRole] ?? "Ask what conditions help them do their best work."}</p>
        </section>

        <section className="card-section">
          <h3 className="section-title">In brief</h3>
          <p className="profile-summary">{summary}</p>
          <p className="confidence-note">
            Confidence context: {traitEntries.map(([name, score]) => `${name} (${score.questions} items)`).join(" · ")}.
            These counts describe the questionnaire only; they are not a statistical confidence interval.
          </p>
        </section>

        <footer className="profile-card__footer">
          Self-reported tendencies, not a diagnosis or a validated selection test. Combine with observed behaviour and discussion.
        </footer>
      </div>
    </article>
  );
}

export { ScoreBar };
