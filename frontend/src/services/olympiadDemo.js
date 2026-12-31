import { DEMO_PROBLEM } from "../data/olympiadDemo";
import { gradeProblem } from "../utils/grading";

// ---------------------------------------------------------------------------
// Olympiade im Demo-Modus: dieselben Funktionen wie olympiadFor() in
// olympiadApi.js, aber mit einer Aufgabe, im Browser bewertet und gespeichert.
// Die Regeln entsprechen backend/olympiad.py.
// ---------------------------------------------------------------------------
const KEY = "chemvibe_demo_olympiad";
const PROBLEM_XP = 50;
const { solution: SOLUTION, ...PUBLIC } = DEMO_PROBLEM;
const ID = DEMO_PROBLEM.id;

let memory = null; // falls der Browser nichts speichert

function read() {
  if (memory) return memory; // neuer als das, was sich zuletzt noch speichern ließ
  try {
    const stored = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

function write(attempts) {
  try {
    localStorage.setItem(KEY, JSON.stringify(attempts));
    memory = null;
  } catch {
    memory = attempts;
  }
}

function find(id) {
  const attempt = read().find((item) => item.id === id);
  if (!attempt) throw Object.assign(new Error("Das gibt es nicht (mehr)."), { status: 404 });
  return attempt;
}

function replace(attempt) {
  write(read().map((item) => (item.id === attempt.id ? attempt : item)));
  return attempt;
}

function grade(attempt) {
  const { parts, auto, autoMax } = gradeProblem(DEMO_PROBLEM.content, SOLUTION, attempt.answers[ID]);
  const result = Object.fromEntries(Object.entries(parts).map(([id, { points, kind, state }]) => [id, { points, kind, state }]));
  return { result: { [ID]: result }, points: auto, earned: auto >= autoMax / 2 };
}

const summary = ({ id, kind, problemIds, startedAt, submittedAt, points, maxPoints }) => ({ id, kind, problemIds, startedAt, submittedAt, points, maxPoints });

export function clearDemoAttempts() {
  memory = null;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Dort lag auch nichts
  }
}

export const olympiadDemo = {
  owner: "demo",
  problems: async () => [PUBLIC],
  problem: async (id) => {
    if (id !== ID) throw Object.assign(new Error("Das gibt es nicht (mehr)."), { status: 404 });
    return PUBLIC;
  },
  attempts: async () => read().map(summary),
  start: async () => {
    const attempts = read();
    const open = attempts.find(({ submittedAt }) => !submittedAt);
    if (open) return open;
    const attempt = {
      id: `demo-${Date.now()}`, kind: "practice", problemIds: [ID], startedAt: new Date().toISOString(),
      submittedAt: null, points: null, maxPoints: null, answers: {}, result: null, xpEarned: 0,
    };
    write([attempt, ...attempts]);
    return attempt;
  },
  save: async (id, problemId, answers) => {
    const attempt = find(id);
    if (attempt.submittedAt) throw Object.assign(new Error("Diese Aufgabe ist schon abgegeben."), { status: 409 });
    return replace({ ...attempt, answers: { [ID]: { ...attempt.answers[ID], ...answers } } });
  },
  submit: async (id) => {
    let attempt = find(id);
    if (!attempt.submittedAt) {
      const { result, points, earned } = grade(attempt);
      const xpEarned = earned && !read().some((other) => other.xpEarned) ? PROBLEM_XP : 0;
      attempt = replace({ ...attempt, submittedAt: new Date().toISOString(), result, points, maxPoints: DEMO_PROBLEM.points, xpEarned });
    }
    return { ...attempt, solutions: { [ID]: SOLUTION }, profile: null };
  },
  rate: async (id, problemId, { points, checked }) => {
    const attempt = find(id);
    const { result } = grade(attempt);
    Object.entries(points).forEach(([part, value]) => {
      Object.assign(result[ID][part], { points: value, kind: "self" }, checked[part] && { checked: checked[part] });
    });
    const total = Object.values(result[ID]).reduce((sum, part) => sum + part.points, 0);
    return replace({ ...attempt, result, points: total });
  },
};
