import { DEFAULT_PARTICIPANTS, DEFAULT_SETTINGS, type AppState } from '../types';

const STORAGE_KEY = 'noel-wheel-state-v1';

export function loadAppState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        participants: DEFAULT_PARTICIPANTS,
        exclusions: [],
        history: [],
        settings: DEFAULT_SETTINGS,
        currentGiverId: DEFAULT_PARTICIPANTS[0]?.id ?? null,
      };
    }
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const participants = Array.isArray(parsed.participants) ? parsed.participants : DEFAULT_PARTICIPANTS;
    return {
      participants,
      exclusions: Array.isArray(parsed.exclusions) ? parsed.exclusions : [],
      history: Array.isArray(parsed.history) ? parsed.history : [],
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
      },
      currentGiverId:
        typeof parsed.currentGiverId === 'string'
          ? parsed.currentGiverId
          : participants[0]?.id ?? null,
    };
  } catch {
    return {
      participants: DEFAULT_PARTICIPANTS,
      exclusions: [],
      history: [],
      settings: DEFAULT_SETTINGS,
      currentGiverId: DEFAULT_PARTICIPANTS[0]?.id ?? null,
    };
  }
}

export function saveAppState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-mode errors silently
  }
}

export function generateId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
