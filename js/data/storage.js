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
    ...habit,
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
    ...box,
    id: String(box.id ?? crypto.randomUUID()),
    name: String(box.name ?? '').trim().slice(0, 40) || 'Caixinha',
    description: String(box.description ?? '').slice(0, 120),
    icon: String(box.icon ?? '💰').slice(0, 8),
    color: /^#[0-9a-f]{6}$/i.test(box.color) ? box.color : '#5096f6',
    targetAmount: amount(box.targetAmount),
    currentAmount: amount(box.currentAmount),
    history: Array.isArray(box.history) ? box.history : [],
  };
}

export function migrateData(raw) {
  const base = createEmptyData();
  if (!raw || typeof raw !== 'object') return base;

  return {
    ...raw,
    profile: {
      ...raw.profile,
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

// Uma falha bloqueia novas gravações até a página ser recarregada.
let storageError = null;
const listFields = ['events', 'tasks', 'habits', 'goals', 'goalFolders', 'transactions', 'sessions', 'savingsBoxes'];
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

export function getStorageError() {
  return storageError;
}

function fail(kind) {
  if (!storageError) {
    storageError = { kind };
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('aprimora:storage-error', { detail: storageError }));
    }
  }
  return new Error('Armazenamento local indisponível: ' + storageError.kind);
}

function validateData(data) {
  if (!isObject(data) || listFields.some((key) => data[key] !== undefined && !Array.isArray(data[key]))
    || (data.profile != null && !isObject(data.profile))
    || (data.activeTimer != null && !isObject(data.activeTimer))) {
    throw new Error('Formato de dados inválido');
  }
}

function readRaw() {
  if (storageError) throw new Error('Armazenamento bloqueado');
  let raw;
  try { raw = localStorage.getItem(STORAGE_KEY); }
  catch { throw fail('read'); }
  if (raw === null) return null;
  try {
    const parsed = JSON.parse(raw);
    validateData(parsed);
    return parsed;
  } catch { throw fail('invalid'); }
}

export function readStoredData() {
  const raw = readRaw();
  try { return raw === null ? createEmptyData() : migrateData(raw); }
  catch { throw fail('invalid'); }
}

// Ler não regrava o conteúdo original. A normalização é persistida na próxima gravação válida.
// Identificadores criados para registros antigos precisam permanecer estáveis.
export function loadData() {
  try {
    const raw = readRaw();
    if (raw === null) return createEmptyData();
    const data = migrateData(raw);
    const needsIds = ['habits', 'savingsBoxes'].some((key) =>
      Array.isArray(raw[key]) && raw[key].some((item) => isObject(item) && item.id == null));
    return needsIds ? writeStoredData(data) : data;
  } catch {
    if (!storageError) fail('invalid');
    return createEmptyData();
  }
}

export function writeStoredData(data) {
  // Verifica também o conteúdo atual, que pode ter sido alterado por outra aba.
  readRaw();
  let payload, serialized;
  try {
    validateData(data);
    payload = migrateData(data);
    serialized = JSON.stringify(payload);
  } catch { throw fail('invalid'); }
  try { localStorage.setItem(STORAGE_KEY, serialized); }
  catch { throw fail('write'); }
  return payload;
}

export function saveData(data) {
  const payload = writeStoredData(data);
  window.dispatchEvent(new CustomEvent('aprimora:saved'));
  return payload;
}
