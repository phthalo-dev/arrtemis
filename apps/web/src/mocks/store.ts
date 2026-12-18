import { resolveScenario, SCENARIO_STORAGE_KEY, type Scenario } from './scenario.js';

type Listener = () => void;
const listeners = new Set<Listener>();

const read = (): string | null => {
  try {
    return localStorage.getItem(SCENARIO_STORAGE_KEY);
  } catch {
    return null;
  }
};

let scenario: Scenario = resolveScenario(window.location.search, read());
try {
  localStorage.setItem(SCENARIO_STORAGE_KEY, scenario);
} catch {
  // Storage unavailable: the scenario just won't survive a reload.
}

export const getScenario = (): Scenario => scenario;

export function setScenario(next: Scenario): void {
  scenario = next;
  try {
    localStorage.setItem(SCENARIO_STORAGE_KEY, next);
  } catch {
    // see above
  }
  listeners.forEach((l) => l());
}

export function subscribeScenario(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

// The signed-in flag survives a reload (like a cookie would); everything else resets with it.
const SESSION_KEY = 'arrtemis:mock-session';
export const session = {
  get user(): string | null {
    return sessionStorage.getItem(SESSION_KEY);
  },
  set user(v: string | null) {
    if (v === null) sessionStorage.removeItem(SESSION_KEY);
    else sessionStorage.setItem(SESSION_KEY, v);
  },
};
