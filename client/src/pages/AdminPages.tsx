import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  adminLogin, adminLogout, adminResult, adminResults, adminSession, ApiError,
  changePassword, deleteResult
} from "../api";
import { ScoreBar } from "../components/SummaryCard";
import SummaryCard from "../components/SummaryCard";
import type { AssessmentResult } from "../types";

const complexityLabels = ["task", "project", "strategic", "long-horizon"];
const traitNames = [
  "Openness", "Conscientiousness", "Extraversion", "Agreeableness", "Emotional stability",
  "Drive", "Attention to detail", "Stress tolerance", "Cooperation", "Initiative"
];

function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await adminLogin(email, password);
      navigate("/admin", { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="admin-login">
      <Link to="/" className="text-link">← Back to the assessment</Link>
      <p className="eyebrow">PRIVATE WORKSPACE</p>
      <h1>Administrator<br /><em>sign in.</em></h1>
      <p className="admin-intro">Respondent profiles are available only to an authorized administrator.</p>
      <form className="admin-form" onSubmit={signIn}>
        <label className="field-label" htmlFor="admin-email">Email address</label>
        <input id="admin-email" className="text-input" type="email" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} />
        <label className="field-label" htmlFor="admin-password">Password</label>
        <input id="admin-password" className="text-input" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} />
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <button className="button button--primary button--wide" disabled={busy}>{busy ? "Signing in…" : "Sign in"} <span aria-hidden="true">→</span></button>
      </form>
      <p className="panel-footnote">Five unsuccessful attempts within 15 minutes will temporarily limit sign-in.</p>
    </main>
  );
}

function AdminFrame({ children, email }: { children: ReactNode; email: string }) {
  const navigate = useNavigate();
  const [error, setError] = useState("");

  async function signOut() {
    try {
      await adminLogout();
      navigate("/admin/login", { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Sign-out failed.");
    }
  }

  return (
    <main className="admin-shell">
      <header className="admin-header">
        <div><p className="eyebrow">FIELDNOTES / PRIVATE</p><h1>People &amp; work</h1></div>
        <div className="admin-account"><span>{email}</span><button className="button button--quiet button--small" onClick={signOut}>Sign out</button></div>
      </header>
      <nav className="admin-nav" aria-label="Administrator pages">
        <Link to="/admin">Overview</Link><Link to="/admin/password">Change password</Link>
      </nav>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {children}
    </main>
  );
}

function DashboardPage({ email }: { email: string }) {
  const [results, setResults] = useState<AssessmentResult[]>([]);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("created_at");
  const [order, setOrder] = useState("desc");
  const [sortTendency, setSortTendency] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const timeout = window.setTimeout(() => {
      adminResults("", sortTendency ? "created_at" : sort, order).then(items => {
        if (active) {
          setResults(items);
          setLoading(false);
          setError("");
        }
      }).catch(reason => {
        if (!active) return;
        if (reason instanceof ApiError && reason.status === 401) {
          window.location.assign("/admin/login");
          return;
        }
        setError(reason instanceof Error ? reason.message : "Results could not be loaded.");
        setLoading(false);
      });
    }, search ? 180 : 0);
    return () => { active = false; window.clearTimeout(timeout); };
  }, [sort, order, sortTendency]);

  const averages = useMemo(() => traitNames.map(name => ({
    name,
    percentage: results.length
      ? Math.round(results.reduce((sum, item) => sum + (item.scores.traits[name]?.percentage ?? 0), 0) / results.length)
      : 0
  })), [results]);
  const roleCounts = useMemo(() => Object.keys(results[0]?.scores.teamRoles ?? {
    Creator: 0, Advancer: 0, Refiner: 0, Executor: 0
  }).map(role => ({ name: role, count: results.filter(item => item.primaryRole === role).length })), [results]);
  const complexityCounts = useMemo(() => complexityLabels.map(name => ({
    name, count: results.filter(item => item.complexityLevel === name).length
  })), [results]);
  const compared = selected.map(id => results.find(result => result.id === id)).filter((item): item is AssessmentResult => Boolean(item));
  const displayedResults = useMemo(() => {
    const filtered = results.filter(result => result.name.toLowerCase().includes(search.trim().toLowerCase()));
    return sortTendency
      ? filtered.sort((a, b) => {
        const score = (result: AssessmentResult) => Math.max(...Object.values(result.scores.traits).map(item => Math.abs(item.percentage - 50)));
        return (score(a) - score(b)) * (order === "asc" ? 1 : -1);
      })
      : filtered;
  }, [results, search, sortTendency, order]);

  function changeSort(column: string) {
    if (sort === column) setOrder(current => current === "asc" ? "desc" : "asc");
    else {
      setSort(column);
      setOrder("asc");
    }
  }

  function toggleCompare(id: string) {
    setSelected(current => current.includes(id)
      ? current.filter(item => item !== id)
      : current.length < 2 ? [...current, id] : current);
  }

  return (
    <AdminFrame email={email}>
      <section className="dashboard-welcome">
        <div><p className="eyebrow">RESPONDENT OVERVIEW</p><h2>Assessment insights</h2></div>
        <a className="button button--outline" href="/api/admin/export.csv">Export all results <span aria-hidden="true">↓</span></a>
      </section>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <section className="stat-grid" aria-label="Respondent summary">
        <article className="stat-card stat-card--feature"><span className="stat-label">TOTAL RESPONDENTS</span><strong>{results.length}</strong><span>Completed profiles</span></article>
        <article className="stat-card"><span className="stat-label">MOST COMMON TEAM ROLE</span><strong>{roleCounts.reduce((best, item) => item.count > best.count ? item : best, roleCounts[0] ?? { name: "—", count: 0 }).name}</strong><span>Primary role</span></article>
        <article className="stat-card"><span className="stat-label">COMPLEXITY HORIZON</span><strong>{complexityCounts.reduce((best, item) => item.count > best.count ? item : best, complexityCounts[0] ?? { name: "—", count: 0 }).name}</strong><span>Most common self-report</span></article>
      </section>

      <section className="analytics-grid">
        <article className="analytics-card">
          <div className="section-heading"><div><p className="eyebrow">GROUP SNAPSHOT</p><h2>Average dimensions</h2></div><span className="chart-caption">Mean score · %</span></div>
          {averages.map(score => <ScoreBar key={score.name} label={score.name} percentage={score.percentage} />)}
        </article>
        <article className="analytics-card">
          <div className="section-heading"><div><p className="eyebrow">DISTRIBUTION</p><h2>Team role &amp; horizon</h2></div></div>
          <h3 className="chart-subtitle">Primary team role</h3>
          {roleCounts.map(item => <CountBar key={item.name} label={item.name} count={item.count} total={results.length} />)}
          <h3 className="chart-subtitle chart-subtitle--spaced">Planning horizon</h3>
          {complexityCounts.map(item => <CountBar key={item.name} label={item.name} count={item.count} total={results.length} />)}
          <p className="muted-note">Planning horizon is self-reported, not an ability measure.</p>
        </article>
      </section>

      {compared.length === 2 ? <ComparePanel first={compared[0]} second={compared[1]} /> : null}

      <section className="table-section">
        <div className="section-heading table-heading">
          <div><p className="eyebrow">INDIVIDUAL PROFILES</p><h2>Respondents <span className="count-pill">{results.length}</span></h2></div>
          <label className="search-field"><span className="sr-only">Search respondents by name</span><span aria-hidden="true">⌕</span><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search by name" /></label>
        </div>
        <p className="compare-help">Select two profiles to compare their self-reported dimensions.</p>
        {loading ? <p className="muted-note">Loading respondent profiles…</p> : results.length ? (
          <div className="table-scroll">
            <table className="respondent-table">
              <thead><tr>
                <th scope="col"><span className="sr-only">Compare</span></th>
                <SortHeader label="Name" column="name" sort={sortTendency ? "top_tendency" : sort} order={order} onSort={column => {
                  if (column === "top_tendency") {
                    setSortTendency(true);
                    setOrder(current => current === "asc" ? "desc" : "asc");
                  } else {
                    setSortTendency(false);
                    changeSort(column);
                  }
                }} />
                <SortHeader label="Date" column="created_at" sort={sortTendency ? "top_tendency" : sort} order={order} onSort={column => { setSortTendency(false); changeSort(column); }} />
                <SortHeader label="Team role" column="primary_role" sort={sortTendency ? "top_tendency" : sort} order={order} onSort={column => { setSortTendency(false); changeSort(column); }} />
                <th scope="col">Question set</th>
                <SortHeader label="Top tendency" column="top_tendency" sort={sortTendency ? "top_tendency" : sort} order={order} onSort={() => {
                  setSortTendency(true);
                  setOrder(current => current === "asc" ? "desc" : "asc");
                }} />
                <th scope="col"><span className="sr-only">Deletion status</span></th>
              </tr></thead>
              <tbody>{displayedResults.map(item => {
                const top = Object.entries(item.scores.traits).sort((a, b) => Math.abs(b[1].percentage - 50) - Math.abs(a[1].percentage - 50))[0];
                return (
                  <tr key={item.id}>
                    <td><input aria-label={`Select ${item.name} for comparison`} type="checkbox" checked={selected.includes(item.id)} disabled={!selected.includes(item.id) && selected.length === 2} onChange={() => toggleCompare(item.id)} /></td>
                    <td><Link className="respondent-link" to={`/admin/respondent/${item.id}`}>{item.name}<span aria-hidden="true"> ↗</span></Link></td>
                    <td>{new Date(item.createdAt).toLocaleDateString()}</td>
                    <td><span className="role-tag">{item.primaryRole}</span></td>
                    <td>{item.questionCount !== undefined
                      ? `${item.questionCount}-question version`
                      : "Question count unavailable"}</td>
                    <td>{top ? `${top[0]} · ${top[1].percentage}%` : "—"}</td>
                    <td>{item.deletionRequestedAt ? <span className="request-tag">Deletion requested</span> : null}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        ) : <p className="empty-state">{search ? "No respondents match that search." : "No responses yet. New profiles will appear here."}</p>}
      </section>
    </AdminFrame>
  );
}

function CountBar({ label, count, total }: { label: string; count: number; total: number }) {
  const percent = total ? Math.round(count / total * 100) : 0;
  return (
    <div className="count-row">
      <div className="count-row__label"><span>{label}</span><strong>{count}</strong></div>
      <div className="count-meter" role="meter" aria-label={`${label}: ${count} respondents`} aria-valuenow={count} aria-valuemin={0} aria-valuemax={total || 1}><span style={{ width: `${percent}%` }} /></div>
    </div>
  );
}

function SortHeader({ label, column, sort, order, onSort }: {
  label: string; column: string; sort: string; order: string; onSort: (column: string) => void;
}) {
  return <th scope="col"><button className="sort-button" onClick={() => onSort(column)}>{label}{sort === column ? <span aria-label={order === "asc" ? "ascending" : "descending"}>{order === "asc" ? " ↑" : " ↓"}</span> : null}</button></th>;
}

function ComparePanel({ first, second }: { first: AssessmentResult; second: AssessmentResult }) {
  return (
    <section className="compare-panel">
      <div className="section-heading"><div><p className="eyebrow">SIDE-BY-SIDE</p><h2>Profile comparison</h2></div></div>
      <div className="compare-names"><strong>{first.name}</strong><span>vs.</span><strong>{second.name}</strong></div>
      <div className="compare-grid">
        {traitNames.map(name => (
          <div className="compare-dimension" key={name}>
            <span>{name}</span>
            <div className="compare-value"><i style={{ width: `${first.scores.traits[name]?.percentage ?? 0}%` }} /><strong>{first.scores.traits[name]?.percentage ?? 0}%</strong></div>
            <div className="compare-value compare-value--second"><i style={{ width: `${second.scores.traits[name]?.percentage ?? 0}%` }} /><strong>{second.scores.traits[name]?.percentage ?? 0}%</strong></div>
          </div>
        ))}
      </div>
      <p className="muted-note">Comparison is descriptive. Scores are not rankings or measures of performance.</p>
    </section>
  );
}

function RespondentPage({ email }: { email: string }) {
  const { id = "" } = useParams();
  const [result, setResult] = useState<AssessmentResult | null>(null);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  useEffect(() => {
    adminResult(id).then(setResult).catch(reason => {
      if (reason instanceof ApiError && reason.status === 401) {
        navigate("/admin/login", { replace: true });
        return;
      }
      setError(reason instanceof Error ? reason.message : "Profile could not be loaded.");
    });
  }, [id, navigate]);

  async function remove() {
    if (!result || !window.confirm(`Permanently delete the profile for ${result.name}?`)) return;
    try {
      await deleteResult(result.id);
      navigate("/admin", { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Profile could not be deleted.");
    }
  }

  return (
    <AdminFrame email={email}>
      <div className="detail-toolbar"><Link className="text-link" to="/admin">← All respondents</Link>
        {result ? <button className="button button--danger" onClick={remove}>Delete respondent</button> : null}
      </div>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {result ? <SummaryCard result={result} /> : <p className="muted-note">Loading profile…</p>}
    </AdminFrame>
  );
}

function PasswordPage({ email }: { email: string }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (next !== confirm) return setError("The new passwords do not match.");
    setBusy(true);
    try {
      const response = await changePassword(current, next);
      setMessage(response.message);
      setCurrent("");
      setNext("");
      setConfirm("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Password could not be changed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <AdminFrame email={email}>
      <section className="password-panel">
        <p className="eyebrow">ACCOUNT SECURITY</p><h2>Change password</h2>
        <p>Use at least 12 characters. Your new password is stored as a one-way bcrypt hash.</p>
        <form className="admin-form" onSubmit={submit}>
          <label className="field-label" htmlFor="current-password">Current password</label>
          <input id="current-password" className="text-input" type="password" autoComplete="current-password" required value={current} onChange={event => setCurrent(event.target.value)} />
          <label className="field-label" htmlFor="new-password">New password</label>
          <input id="new-password" className="text-input" type="password" minLength={12} autoComplete="new-password" required value={next} onChange={event => setNext(event.target.value)} />
          <label className="field-label" htmlFor="confirm-password">Confirm new password</label>
          <input id="confirm-password" className="text-input" type="password" minLength={12} autoComplete="new-password" required value={confirm} onChange={event => setConfirm(event.target.value)} />
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          {message ? <p className="success-message" role="status">{message}</p> : null}
          <button className="button button--primary" disabled={busy}>{busy ? "Updating…" : "Update password"}</button>
        </form>
      </section>
    </AdminFrame>
  );
}

export default function AdminPages() {
  const [email, setEmail] = useState("");
  const [checking, setChecking] = useState(true);
  const location = useLocation();
  useEffect(() => {
    let active = true;
    setChecking(true);
    adminSession().then(session => {
      if (active) setEmail(session.email);
    }).catch(() => {
      if (active) setEmail("");
    }).finally(() => {
      if (active) setChecking(false);
    });
    return () => { active = false; };
  }, [location.pathname]);

  if (checking) return <main className="center-state"><p>Checking administrator access…</p></main>;
  return (
    <Routes>
      <Route path="login" element={email ? <Navigate to="/admin" replace /> : <LoginPage />} />
      <Route path="password" element={email ? <PasswordPage email={email} /> : <Navigate to="/admin/login" replace />} />
      <Route path="respondent/:id" element={email ? <RespondentPage email={email} /> : <Navigate to="/admin/login" replace />} />
      <Route path="/" element={email ? <DashboardPage email={email} /> : <Navigate to="/admin/login" replace />} />
      <Route path="*" element={<Navigate to="/admin" replace />} />
    </Routes>
  );
}
