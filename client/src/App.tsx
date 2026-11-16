import { useEffect, useState } from "react";
import { BrowserRouter, Link, Navigate, Route, Routes } from "react-router-dom";
import AdminPages from "./pages/AdminPages";
import HomePage from "./pages/HomePage";
import QuizPage from "./pages/QuizPage";
import ResultPage from "./pages/ResultPage";

type Theme = "light" | "dark";

function ThemeToggle({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  const isDark = theme === "dark";
  return (
    <button className="theme-toggle" type="button" onClick={onToggle} aria-label={`Switch to ${isDark ? "light" : "dark"} mode`}>
      <span aria-hidden="true">{isDark ? "☼" : "◐"}</span>
      <span>{isDark ? "Light" : "Dark"}</span>
    </button>
  );
}

export default function App() {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem("pqa_theme");
    return saved === "dark" ? "dark" : "light";
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("pqa_theme", theme);
  }, [theme]);

  return (
    <BrowserRouter>
      <div className="app-shell">
        <div className="site-topbar">
          <Link to="/" className="brand-lockup" aria-label="Fieldnotes home">
            <span className="brand-mark">F</span><span>FIELDNOTES<span className="brand-slash"> / </span>WORK &amp; SELF</span>
          </Link>
          <ThemeToggle theme={theme} onToggle={() => setTheme(theme === "dark" ? "light" : "dark")} />
        </div>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/quiz" element={<QuizPage />} />
          <Route path="/result/:id" element={<ResultPage />} />
          <Route path="/admin/*" element={<AdminPages />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}
