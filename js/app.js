import { getCategories, getTimerSeconds, renderSettingsView } from './views/settingsView.js';
import { playDoneSound, primeAudio, tapFeedback, timerVibration } from './domain/feedback.js';
import './components/search.js';
import { notifyTimerDone } from './domain/notifications.js';
import { generateTransactions, recurrenceProps, REPEAT_FIELD, repeats, scheduleNextTask } from './domain/recurrence.js';
import { freeBalance, money, openBoxEditor, openDeleteBoxModal, openMoveModal, renderBoxesView } from './views/boxesView.js';
import { getStorageError, loadData, saveData, STORAGE_KEY } from './data/storage.js';
import { openModal } from './components/modal.js';
import { formatDisplayDate, toIsoDate } from './domain/dateFormat.js';
import { renderDashboardView } from './views/dashboardView.js';
import { renderCalendarView } from './views/calendarView.js';
import { formatClock, getTimerDisplaySeconds, renderTimerView } from './views/timerView.js';
import { renderTasksView } from './views/tasksView.js';
import { renderGoalsView } from './views/goalsView.js';
import { renderFinancesView } from './views/financesView.js';

const TOP_ACTION_LABELS = {
  dashboard: '+ Novo compromisso',
  calendar: '+ Novo compromisso',
  timer: '+ Registrar sessão',
  tasks: '+ Nova tarefa',
  goals: '+ Nova meta',
  finances: '+ Novo lançamento',
  boxes: '+ Nova caixinha',
};

function createDefaultTimer() {
  return {
    mode: 'pomodoro',
    targetSeconds: getTimerSeconds('pomodoro'),
    elapsedSeconds: 0,
    running: false,
    startedAtMs: null,
    activity: 'Sessão de foco',
    category: 'Estudos',
  };
}

const initialData = loadData();

const sessionState = {
  currentView: 'dashboard',
  selectedDate: toIsoDate(),
  selectedMonth: toIsoDate().slice(0, 7),
  data: initialData,
  timer: initialData.activeTimer || createDefaultTimer(),
};

let timerTickId = null;

function showToast(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('show');
  window.clearTimeout(showToast._timer);
  showToast._timer = window.setTimeout(() => {
    toast.classList.remove('show');
  }, 2400);
}

function updateHeader() {
  const greeting = document.getElementById('greetingTitle');
  const dateLabel = document.getElementById('currentDateLabel');
  const addBtn = document.getElementById('addOnSelectedDateBtn');
  const name = sessionState.data.profile?.name;

  if (greeting) greeting.textContent = name ? `Olá, ${name}` : 'Olá';
  if (dateLabel) {
    const todayFormatted = formatDisplayDate(new Date());
    const selectedFormatted = formatDisplayDate(sessionState.selectedDate);
    dateLabel.textContent =
      selectedFormatted === todayFormatted
        ? todayFormatted
        : `${todayFormatted} · Data selecionada: ${selectedFormatted}`;
  }
  if (addBtn) {
    addBtn.textContent = TOP_ACTION_LABELS[sessionState.currentView] || '+ Adicionar';
  }
}

function syncNavButtons() {
  document.querySelectorAll('[data-view]').forEach((btn) => {
    const inBoxes = sessionState.currentView === 'boxes' && btn.classList.contains('bottom-btn');
    btn.classList.toggle('active', btn.dataset.view === (inBoxes ? 'finances' : sessionState.currentView));
  });
}

function saveTimerSnapshot() {
  sessionState.data.activeTimer = { ...sessionState.timer };
  try {
    sessionState.data = saveData(sessionState.data);
    return true;
  } catch (error) {
    if (!getStorageError()) throw error;
    return false;
  }
}

function persistAndRender(message) {
  if (!saveTimerSnapshot()) return;
  if (message) showToast(message);
  renderView();
}

function stopTimerInterval() {
  if (timerTickId !== null) {
    window.clearInterval(timerTickId);
    timerTickId = null;
  }
}

function syncTimerElapsed() {
  const t = sessionState.timer;
  if (!t.running || !t.startedAtMs) return;
  const now = Date.now();
  const deltaSec = Math.max(0, Math.floor((now - t.startedAtMs) / 1000));
  if (deltaSec > 0) {
    t.elapsedSeconds += deltaSec;
    t.startedAtMs = now;
  }
}

function startTimerInterval() {
  if (getStorageError()) return;
  stopTimerInterval();
  timerTickId = window.setInterval(() => {
    const t = sessionState.timer;
    if (!t.running) {
      stopTimerInterval();
      return;
    }

    if (t.mode !== 'stopwatch') {
      const displaySec = getTimerDisplaySeconds(t);
      if (displaySec <= 0) {
        t.elapsedSeconds = t.targetSeconds;
        playDoneSound();
        timerVibration();
        notifyTimerDone(t.activity);
        finishCurrentTimerSession();
        return;
      }
    }

    if (sessionState.currentView === 'timer') {
      const displayEl = document.getElementById('timerDisplay');
      if (displayEl) {
        displayEl.textContent = formatClock(getTimerDisplaySeconds(t));
      }
    }
  }, 250);
}

function finishCurrentTimerSession() {
  const t = sessionState.timer;
  syncTimerElapsed();
  const duration = t.elapsedSeconds;
  stopTimerInterval();
  t.running = false;
  t.startedAtMs = null;

  if (duration > 0) {
    sessionState.data.sessions.push({
      id: crypto.randomUUID(),
      activity: t.activity || 'Sessão de foco',
      category: t.category || 'Estudos',
      durationSeconds: duration,
      date: sessionState.selectedDate,
    });
    t.elapsedSeconds = 0;
    persistAndRender('Sessão salva!');
  } else {
    saveTimerSnapshot();
    renderView();
  }
}

function handleTimerAction(action, value) {
  const t = sessionState.timer;
  if (action === 'mode') {
    stopTimerInterval();
    t.running = false;
    t.startedAtMs = null;
    t.elapsedSeconds = 0;
    t.mode = value;
    t.targetSeconds = getTimerSeconds(value);
    saveTimerSnapshot();
    renderView();
    return;
  }
  if (action === 'activity') {
    t.activity = value;
    saveTimerSnapshot();
    return;
  }
  if (action === 'category') {
    t.category = value;
    saveTimerSnapshot();
    return;
  }
  if (action === 'minutes' && Number.isFinite(value) && value > 0) {
    stopTimerInterval();
    t.running = false;
    t.startedAtMs = null;
    t.targetSeconds = Math.round(value) * 60;
    t.elapsedSeconds = 0;
    saveTimerSnapshot();
    renderView();
    return;
  }
  if (action === 'start') {
    if (t.running) return;
    primeAudio();
    t.running = true;
    t.startedAtMs = Date.now();
    saveTimerSnapshot();
    startTimerInterval();
    renderView();
    return;
  }
  if (action === 'pause') {
    syncTimerElapsed();
    t.running = false;
    t.startedAtMs = null;
    stopTimerInterval();
    saveTimerSnapshot();
    renderView();
    return;
  }
  if (action === 'reset') {
    stopTimerInterval();
    t.running = false;
    t.startedAtMs = null;
    t.elapsedSeconds = 0;
    saveTimerSnapshot();
    renderView();
    return;
  }
  if (action === 'finish') {
    finishCurrentTimerSession();
  }
}

async function handleAddEvent() {
  const selectedFormatted = formatDisplayDate(sessionState.selectedDate);
  const result = await openModal({
    title: 'Novo compromisso',
    subtitle: `Data selecionada: ${selectedFormatted}`,
    submitLabel: 'Adicionar',
    fields: [
      { name: 'title', label: 'Título', placeholder: 'Ex.: Revisar POO em Java', required: true },
      { name: 'time', label: 'Horário', type: 'time', value: '09:00' },
      {
        name: 'category',
        label: 'Categoria',
        type: 'select',
        value: 'Estudos',
        options: getCategories('events', sessionState.data),
      },
    ],
  });
  if (!result) return;
  sessionState.data.events.push({
    id: crypto.randomUUID(),
    title: result.title,
    date: sessionState.selectedDate,
    time: result.time || '',
    category: result.category || 'Outros',
  });
  persistAndRender(`Compromisso adicionado em ${selectedFormatted}`);
}

async function handleAddManualSession() {
  const selectedFormatted = formatDisplayDate(sessionState.selectedDate);
  const result = await openModal({
    title: 'Registrar sessão',
    subtitle: `Data: ${selectedFormatted}`,
    submitLabel: 'Salvar sessão',
    fields: [
      { name: 'activity', label: 'Atividade', placeholder: 'Ex.: Treino de força', required: true },
      {
        name: 'category',
        label: 'Categoria',
        type: 'select',
        value: 'Estudos',
        options: getCategories('sessions', sessionState.data),
      },
      { name: 'minutes', label: 'Duração (minutos)', type: 'number', value: '30', required: true },
    ],
  });
  if (!result) return;
  const mins = Math.max(1, Number(result.minutes || 0));
  sessionState.data.sessions.push({
    id: crypto.randomUUID(),
    activity: result.activity,
    category: result.category || 'Estudos',
    durationSeconds: Math.round(mins * 60),
    date: sessionState.selectedDate,
  });
  persistAndRender('Sessão registrada');
}

async function handleAddTask() {
  const selectedFormatted = formatDisplayDate(sessionState.selectedDate);
  const result = await openModal({
    title: 'Nova tarefa',
    subtitle: `Data: ${selectedFormatted}`,
    submitLabel: 'Adicionar tarefa',
    fields: [
      { name: 'title', label: 'Título da tarefa', placeholder: 'Ex.: Resolver lista de arrays', required: true },
      REPEAT_FIELD,
    ],
  });
  if (!result) return;
  const id = crypto.randomUUID();
  sessionState.data.tasks.push({
    id,
    ...recurrenceProps(result.repeat, id, sessionState.selectedDate),
    title: result.title,
    date: sessionState.selectedDate,
    done: false,
    completedAt: null,
  });
  persistAndRender('Tarefa adicionada');
}

async function handleAddHabit() {
  const result = await openModal({
    title: 'Novo hábito',
    submitLabel: 'Adicionar hábito',
    fields: [
      { name: 'title', label: 'Nome do hábito', placeholder: 'Ex.: Beber 2L de água', required: true },
    ],
  });
  if (!result) return;
  sessionState.data.habits.push({
    id: crypto.randomUUID(),
    title: result.title,
    completions: {},
  });
  persistAndRender('Hábito criado');
}

// Sem id cria; com id edita. O prazo começa vazio: meta sem data é o padrão
async function handleSaveGoal({ id, folderId = '' } = {}) {
  const goal = sessionState.data.goals.find((g) => g.id === id);
  const folders = sessionState.data.goalFolders;
  const result = await openModal({
    title: goal ? 'Editar meta' : 'Nova meta',
    submitLabel: goal ? 'Salvar' : 'Criar meta',
    fields: [
      { name: 'title', label: 'Título da meta', placeholder: 'Ex.: Concluir módulo de POO', value: goal?.title, required: true },
      { name: 'deadline', label: 'Prazo (opcional)', type: 'date', value: goal?.deadline, clearable: true },
      {
        name: 'folderId',
        label: 'Caminho',
        type: 'select',
        value: goal ? goal.folderId || '' : folderId,
        options: [{ value: '', label: 'Nenhum' }, ...folders.map((f) => ({ value: f.id, label: f.name }))],
      },
    ],
  });
  if (!result) return;
  // busca de novo: a sincronização pode ter regravado os dados com o formulário aberto
  const current = sessionState.data.goals.find((g) => g.id === id);
  if (current) Object.assign(current, result);
  else sessionState.data.goals.push({ id: crypto.randomUUID(), ...result, progress: 0 });
  persistAndRender(current ? 'Meta salva' : 'Meta criada');
}

const handleAddGoal = () => handleSaveGoal();

async function handleSaveFolder(id) {
  const folder = sessionState.data.goalFolders.find((f) => f.id === id);
  const result = await openModal({
    title: folder ? 'Editar caminho' : 'Novo caminho',
    submitLabel: folder ? 'Salvar' : 'Criar caminho',
    fields: [
      { name: 'name', label: 'Nome do caminho', placeholder: 'Ex.: Virar dev back-end', value: folder?.name, required: true },
      { name: 'deadline', label: 'Prazo (opcional)', type: 'date', value: folder?.deadline, clearable: true },
    ],
  });
  if (!result) return;
  const current = sessionState.data.goalFolders.find((f) => f.id === id);
  if (current) Object.assign(current, result);
  else sessionState.data.goalFolders.push({ id: crypto.randomUUID(), ...result });
  persistAndRender(current ? 'Caminho salvo' : 'Caminho criado');
}

// Excluir o caminho não apaga as metas: elas ficam soltas
function handleDeleteFolder(id) {
  if (!window.confirm('Excluir este caminho? As metas dele continuam, fora de qualquer caminho.')) return;
  sessionState.data.goals.forEach((g) => { if (g.folderId === id) g.folderId = ''; });
  sessionState.data.goalFolders = sessionState.data.goalFolders.filter((f) => f.id !== id);
  persistAndRender('Caminho removido');
}

async function handleAddTransaction() {
  const selectedFormatted = formatDisplayDate(sessionState.selectedDate);
  const result = await openModal({
    title: 'Novo lançamento financeiro',
    subtitle: `Data: ${selectedFormatted}`,
    submitLabel: 'Salvar lançamento',
    fields: [
      { name: 'title', label: 'Descrição', placeholder: 'Ex.: Freela site', required: true },
      { name: 'amount', label: 'Valor (R$)', type: 'number', placeholder: '100.00', required: true },
      {
        name: 'type',
        label: 'Tipo',
        type: 'select',
        value: 'income',
        options: ['income', 'expense'],
      },
      { name: 'category', label: 'Categoria', type: 'select', value: 'Geral', options: getCategories('finance', sessionState.data) },
      REPEAT_FIELD,
    ],
  });
  if (!result) return;
  const parsed = Number(String(result.amount).replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed <= 0) {
    showToast('Informe um valor válido.');
    return;
  }
  const id = crypto.randomUUID();
  sessionState.data.transactions.push({
    id,
    ...recurrenceProps(result.repeat, id, sessionState.selectedDate),
    title: result.title,
    amountCents: Math.round(parsed * 100),
    type: result.type === 'expense' ? 'expense' : 'income',
    category: result.category || 'Geral',
    date: sessionState.selectedDate,
  });
  generateTransactions(sessionState.data);
  persistAndRender('Lançamento salvo');
}

async function handleSaveBox(id) {
  const box = sessionState.data.savingsBoxes.find((b) => b.id === id);
  const values = await openBoxEditor(box);
  if (!values) return;
  // busca de novo: os dados podem ter sido regravados enquanto o formulário estava aberto
  const current = sessionState.data.savingsBoxes.find((b) => b.id === id);
  if (current) Object.assign(current, values);
  else sessionState.data.savingsBoxes.push({ id: crypto.randomUUID(), currentAmount: 0, history: [], ...values });
  persistAndRender('Caixinha salva');
}

async function handleMoveBox(id, action) {
  console.log('handleMoveBox chamado:', id, action, sessionState.data.savingsBoxes);
  const box = sessionState.data.savingsBoxes.find((b) => b.id === id);
  if (!box) {
    console.warn('Caixinha não encontrada para o id:', id);
    return;
  }
  const deposit = action === 'deposit';
  const limit = deposit ? Math.max(0, freeBalance(sessionState.data)) : box.currentAmount;

  const amount = await openMoveModal(box, action, limit);
  if (amount === null) return;

  const value = Math.round(amount * 100);
  const target = sessionState.data.savingsBoxes.find((b) => b.id === id);
  if (!target) return;

  const before = Math.round(target.currentAmount * 100);
  const after = before + (deposit ? value : -value);
  target.currentAmount = after / 100;
  target.history = [...(target.history || []), { date: toIsoDate(), amount: (deposit ? value : -value) / 100 }];

  const goal = Math.round(target.targetAmount * 100);
  if (goal && before < goal && after >= goal) {
    playDoneSound();
    tapFeedback();
  }
  persistAndRender(deposit ? 'Valor guardado' : 'Valor resgatado');
}

async function handleDeleteBox(id) {
  console.log('handleDeleteBox chamado:', id, sessionState.data.savingsBoxes);
  const box = sessionState.data.savingsBoxes.find((b) => b.id === id);
  if (!box) {
    console.warn('Caixinha não encontrada para o id:', id);
    return;
  }
  const confirmed = await openDeleteBoxModal(box);
  if (!confirmed) return;
  sessionState.data.savingsBoxes = sessionState.data.savingsBoxes.filter((b) => b.id !== id);
  persistAndRender('Caixinha excluída');
}

function handleTopAction() {
  const map = {
    dashboard: handleAddEvent,
    calendar: handleAddEvent,
    timer: handleAddManualSession,
    tasks: handleAddTask,
    goals: handleAddGoal,
    finances: handleAddTransaction,
    boxes: () => handleSaveBox(),
  };
  (map[sessionState.currentView] || handleAddEvent)();
}

function renderView() {
  const container = document.getElementById('viewContainer');
  if (!container) return;

  const { data, currentView, selectedDate, selectedMonth } = sessionState;
  updateHeader();
  syncNavButtons();
  document.body.dataset.view = currentView;

  if (currentView === 'settings') {
    renderSettingsView(container, {
      data,
      onMessage: showToast,
      onCategoryRename: (group, from, to) => {
        if (group === 'sessions' && sessionState.timer.category === from) sessionState.timer.category = to;
        persistAndRender('Categoria renomeada');
      },
      onTimerChange: () => {
        const t = sessionState.timer;
        // não altera uma sessão em andamento ou pausada
        if (t.running || t.elapsedSeconds > 0) return;
        t.targetSeconds = getTimerSeconds(t.mode);
        saveTimerSnapshot();
      },
      onRename: (name) => {
        sessionState.data.profile.name = name;
        persistAndRender('Nome salvo');
      },
    });
    return;
  }

  if (currentView === 'dashboard') {
    renderDashboardView(container, { data, selectedDate });
    return;
  }

  if (currentView === 'calendar') {
    renderCalendarView(container, {
      data,
      selectedDate,
      onSelectDate: (nextDate) => {
        sessionState.selectedDate = nextDate;
        renderView();
      },
      onAddEvent: handleAddEvent,
    });
    return;
  }

  if (currentView === 'timer') {
    renderTimerView(container, {
      data,
      timerState: sessionState.timer,
      onTimerAction: handleTimerAction,
      onLogManualSession: handleAddManualSession,
    });
    return;
  }

  if (currentView === 'tasks') {
    renderTasksView(container, {
      data,
      selectedDate,
      onSelectDate: (nextDate) => {
        sessionState.selectedDate = nextDate;
        renderView();
      },
      onAddTask: handleAddTask,
      onToggleTask: (id) => {
        const task = sessionState.data.tasks.find((t) => t.id === id);
        if (!task) return;
        task.done = !task.done;
        if (task.done) {
          tapFeedback();
          scheduleNextTask(sessionState.data, task);
        }
        task.completedAt = task.done ? selectedDate : null;
        persistAndRender();
      },
      onDeleteTask: (id) => {
        sessionState.data.tasks = sessionState.data.tasks.filter((t) => t.id !== id);
        persistAndRender('Tarefa removida');
      },
      onAddHabit: handleAddHabit,
      onToggleHabit: (id) => {
        const habit = sessionState.data.habits.find((h) => h.id === id);
        if (!habit) return;
        if (!habit.completions) habit.completions = {};
        habit.completions[selectedDate] = !habit.completions[selectedDate];
        if (habit.completions[selectedDate]) {
          playDoneSound();
          tapFeedback();
        }
        persistAndRender();
      },
      onDeleteHabit: (id) => {
        sessionState.data.habits = sessionState.data.habits.filter((h) => h.id !== id);
        persistAndRender('Hábito removido');
      },
    });
    return;
  }

  if (currentView === 'goals') {
    renderGoalsView(container, {
      data,
      onAddGoal: (folderId) => handleSaveGoal({ folderId }),
      onEditGoal: (id) => handleSaveGoal({ id }),
      onSaveFolder: handleSaveFolder,
      onDeleteFolder: handleDeleteFolder,
      onUpdateGoalProgress: (id, progress) => {
        const goal = sessionState.data.goals.find((g) => g.id === id);
        if (!goal) return;
        const wasDone = Number(goal.progress) >= 100;
        goal.progress = Math.min(100, Math.max(0, progress));
        if (!wasDone && goal.progress === 100) {
          playDoneSound();
          tapFeedback();
        }
        persistAndRender();
      },
      onDeleteGoal: (id) => {
        sessionState.data.goals = sessionState.data.goals.filter((g) => g.id !== id);
        persistAndRender('Meta removida');
      },
    });
    return;
  }

  if (currentView === 'boxes') {
    renderBoxesView(container, {
      data,
      onAdd: () => handleSaveBox(),
      onEdit: handleSaveBox,
      onMove: handleMoveBox,
      onDelete: handleDeleteBox,
    });
    return;
  }

  if (currentView === 'finances') {
    renderFinancesView(container, {
      data,
      selectedMonth,
      onChangeMonth: (month) => {
        sessionState.selectedMonth = month;
        renderView();
      },
      onAddTransaction: handleAddTransaction,
      onDeleteTransaction: (id) => {
        const item = sessionState.data.transactions.find((t) => t.id === id);
        const others = item && repeats(item)
          ? sessionState.data.transactions.filter((t) => t.seriesId === item.seriesId && t.id !== id)
          : [];
        if (others.length && window.confirm('Lançamento recorrente. OK: excluir este e parar a repetição. Cancelar: excluir só este.')) {
          others.forEach((t) => { t.recurrence = 'none'; });
        }
        sessionState.data.transactions = sessionState.data.transactions.filter((t) => t.id !== id);
        persistAndRender('Lançamento removido');
      },
    });
  }
}

function bindEvents() {
  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sessionState.currentView = btn.dataset.view;
      renderView();
    });
  });

  document.getElementById('addOnSelectedDateBtn')?.addEventListener('click', handleTopAction);
  document.getElementById('fabAdd')?.addEventListener('click', handleTopAction);
}

// Atalhos do ícone do app (/?action=...): só agem depois do login e da sincronização
function runLaunchAction() {
  const action = new URLSearchParams(window.location.search).get('action');
  const targets = {
    timer: { view: 'timer' },
    task: { view: 'tasks', open: handleAddTask },
    finance: { view: 'finances', open: handleAddTransaction },
  };
  if (!Object.hasOwn(targets, action)) return;

  const root = document.documentElement;
  const observer = new MutationObserver(run);
  function run() {
    if (root.classList.contains('locked')) return;
    observer.disconnect();
    window.history.replaceState(null, '', window.location.pathname);
    const { view, open } = targets[action];
    sessionState.currentView = view;
    renderView();
    open?.();
  }
  observer.observe(root, { attributes: true, attributeFilter: ['class'] });
  run();
}

window.addEventListener('aprimora:freecolor', ({ detail }) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(detail.slice(i, i + 2), 16));
  if (0.2126 * r + 0.7152 * g + 0.0722 * b < 60) {
    showToast('Essa cor é escura demais. Escolha outra.');
    renderView();
    return;
  }
  sessionState.data.profile.freeColor = detail;
  persistAndRender('Cor salva');
});

// pedido de navegação vindo da busca
window.addEventListener('aprimora:goto', ({ detail }) => {
  sessionState.currentView = detail.view;
  if (detail.date) sessionState.selectedDate = detail.date;
  if (detail.month) sessionState.selectedMonth = detail.month;
  renderView();
});

// gera os recorrentes só depois do login e da sincronização, e com internet,
// para um aparelho desatualizado não sobrescrever a nuvem
function runRecurrence() {
  const root = document.documentElement;
  const observer = new MutationObserver(run);
  function run() {
    if (root.classList.contains('locked')) return;
    observer.disconnect();
    if (navigator.onLine && generateTransactions(sessionState.data)) {
      persistAndRender('Lançamentos recorrentes adicionados');
    }
  }
  observer.observe(root, { attributes: true, attributeFilter: ['class'] });
  run();
}

// Mantém a tela bloqueada e oferece cópias locais quando o armazenamento falha.
function showStorageRecovery() {
  document.documentElement.classList.add('locked');
  stopTimerInterval();
  const gate = document.getElementById('gate');
  if (!gate) return;
  gate.replaceChildren();
  const card = document.createElement('section');
  card.className = 'card gate-card';
  const title = document.createElement('h2');
  title.textContent = 'Não foi possível acessar seus dados';
  const message = document.createElement('p');
  message.textContent = 'As gravações foram pausadas para preservar os dados locais. Baixe uma cópia disponível antes de recarregar a página.';
  card.append(title, message);
  const download = (name, content) => {
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const button = (label, action) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'btn btn-secondary';
    el.textContent = label;
    el.addEventListener('click', action);
    card.append(el);
  };
  button('Baixar dados locais originais', () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw !== null) download('aprimora-dados-locais.json', raw);
      else message.textContent = 'Não há cópia local disponível neste navegador.';
    } catch { message.textContent = 'O navegador não permitiu ler os dados locais.'; }
  });
  if (getStorageError()?.kind === 'write') {
    button('Baixar cópia da sessão', () => download('aprimora-sessao.json', JSON.stringify(sessionState.data, null, 2)));
  }
  button('Recarregar página', () => window.location.reload());
  gate.append(card);
}

window.addEventListener('aprimora:storage-error', showStorageRecovery);
if (getStorageError()) {
  showStorageRecovery();
} else {
  bindEvents();
  runRecurrence();
  runLaunchAction();
  if (sessionState.timer.running) startTimerInterval();
  renderView();
}
