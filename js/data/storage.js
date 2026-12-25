export const STORAGE_KEY = 'aprimora_data_v2';

export function createEmptyData() {
  return {
    profile: { name: '' },
    events: [],
    tasks: [],
    habits: [],
    goals: [],
    goalFolders: [],
    transactions: [],
    sessions: [],
    savingsBoxes: [],
    activeTimer: null,
  };
}

function migrateHabit(habit) {
  const completions =
    habit && typeof habit.completions === 'object' && habit.completions !== null
      ? { ...habit.completions }
      : {};

  return {
    id: habit?.id ?? crypto.randomUUID(),
    title: String(habit?.title ?? '').trim(),
    completions,
  };
}

function migrateTimer(rawTimer) {
  if (!rawTimer || typeof rawTimer !== 'object') return null;
  const mode = ['pomodoro', 'countdown', 'stopwatch'].includes(rawTimer.mode)
    ? rawTimer.mode
    : 'pomodoro';
  const targetSeconds = Math.max(0, Number(rawTimer.targetSeconds ?? 25 * 60) || 0);
  let elapsedSeconds = Math.max(0, Number(rawTimer.elapsedSeconds ?? 0) || 0);
  const running = Boolean(rawTimer.running);
  const startedAtMs = running && Number.isFinite(rawTimer.startedAtMs) ? rawTimer.startedAtMs : null;

  if (running && startedAtMs) {
    const delta = Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000));
    elapsedSeconds += delta;
    if (mode !== 'stopwatch' && elapsedSeconds >= targetSeconds) {
      elapsedSeconds = targetSeconds;
    }
  }

  return {
    mode,
    targetSeconds,
    elapsedSeconds,
    running: running && (mode === 'stopwatch' || elapsedSeconds < targetSeconds),
    startedAtMs: running && (mode === 'stopwatch' || elapsedSeconds < targetSeconds) ? Date.now() : null,
    activity: String(rawTimer.activity ?? 'Sessão de foco'),
    category: String(rawTimer.category ?? 'Estudos'),
  };
}

const amount = (value) => Math.max(0, Math.round((Number(value) || 0) * 100) / 100);

function migrateBox(box) {
  return {
    id: String(box.id ?? crypto.randomUUID()),
    name: String(box.name ?? '').trim().slice(0, 40) || 'Caixinha',
    description: String(box.description ?? '').slice(0, 120),
    icon: String(box.icon ?? '💰').slice(0, 8),
    color: /^#[0-9a-f]{6}$/i.test(box.color) ? box.color : '#5096f6',
    targetAmount: amount(box.targetAmount),
    currentAmount: amount(box.currentAmount),
    history: (Array.isArray(box.history) ? box.history : [])
      .filter((h) => h && Number.isFinite(h.amount))
      .slice(-100)
      .map((h) => ({ date: String(h.date ?? ''), amount: h.amount })),
  };
}

export function migrateData(raw) {
  const base = createEmptyData();
  if (!raw || typeof raw !== 'object') return base;

  return {
    profile: {
      name: String(raw.profile?.name ?? base.profile.name).trim(),
      // só existe depois de escolhida, para não mudar contas atuais
      ...(/^#[0-9a-f]{6}$/i.test(raw.profile?.freeColor) ? { freeColor: raw.profile.freeColor } : {}),
    },
    events: Array.isArray(raw.events) ? raw.events : [],
    tasks: Array.isArray(raw.tasks) ? raw.tasks : [],
    habits: Array.isArray(raw.habits) ? raw.habits.map(migrateHabit) : [],
    goals: Array.isArray(raw.goals) ? raw.goals : [],
    goalFolders: Array.isArray(raw.goalFolders) ? raw.goalFolders.filter((f) => f && typeof f === 'object') : [],
    transactions: Array.isArray(raw.transactions) ? raw.transactions : [],
    sessions: Array.isArray(raw.sessions) ? raw.sessions : [],
    savingsBoxes: Array.isArray(raw.savingsBoxes) ? raw.savingsBoxes.filter((b) => b && typeof b === 'object').map(migrateBox) : [],
    activeTimer: migrateTimer(raw.activeTimer),
  };
}

export function loadData() {
  try {
    const rawText = localStorage.getItem(STORAGE_KEY);
    if (!rawText) {
      const empty = createEmptyData();
      saveData(empty);
      return empty;
    }
    const parsed = JSON.parse(rawText);
    const migrated = migrateData(parsed);
    saveData(migrated);
    return migrated;
  } catch (err) {
    console.error('Falha ao ler aprimora_data_v2:', err);
    return createEmptyData();
  }
}

export function saveData(data) {
  const payload = migrateData(data);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  window.dispatchEvent(new CustomEvent('aprimora:saved'));
  return payload;
}
