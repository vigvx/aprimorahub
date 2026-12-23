import { formatDisplayDate, toIsoDate } from '../domain/dateFormat.js';

function calculateStreak(data) {
  const activeDates = new Set();

  data.tasks.forEach((t) => {
    if (t.done && t.completedAt) activeDates.add(String(t.completedAt).slice(0, 10));
  });

  data.habits.forEach((h) => {
    if (h.completions && typeof h.completions === 'object') {
      Object.entries(h.completions).forEach(([dateKey, done]) => {
        if (done) activeDates.add(dateKey);
      });
    }
  });

  data.sessions.forEach((s) => {
    if (s.date) activeDates.add(s.date);
  });

  let streak = 0;
  const cursor = new Date();
  while (true) {
    const key = toIsoDate(cursor);
    if (!activeDates.has(key)) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function formatDuration(seconds) {
  const mins = Math.floor(seconds / 60);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function formatCents(cents) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format((cents || 0) / 100);
}

// Preferência só deste aparelho, separada dos dados do app
const HIDE_KEY = 'aprimora_hide_balance';
const HIDDEN_VALUE = 'R$ ••••••';
let balanceHidden = readHidden();

function readHidden() {
  try {
    return localStorage.getItem(HIDE_KEY) === '1';
  } catch {
    return false;
  }
}

function eyeIcon(hidden) {
  const slash = hidden ? '<path d="M4 4l16 16"/>' : '';
  return `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>${slash}</svg>`;
}

const toggleLabel = (hidden) => (hidden ? 'Mostrar saldo' : 'Ocultar saldo');

export function renderDashboardView(container, { data, selectedDate }) {
  const today = toIsoDate();
  const currentMonth = today.slice(0, 7);

  const todayTasks = data.tasks.filter((t) => (t.date || today) === today);
  const doneTasks = todayTasks.filter((t) => t.done).length;
  const doneHabits = data.habits.filter((h) => Boolean(h.completions?.[today])).length;

  const todayStudySeconds = data.sessions
    .filter((s) => s.date === today && s.category === 'Estudos')
    .reduce((acc, s) => acc + Number(s.durationSeconds || 0), 0);

  const todayWorkoutSeconds = data.sessions
    .filter((s) => s.date === today && s.category === 'Treino')
    .reduce((acc, s) => acc + Number(s.durationSeconds || 0), 0);

  const monthBalanceCents = data.transactions
    .filter((t) => String(t.date || '').startsWith(currentMonth))
    .reduce((acc, t) => {
      const val =
        typeof t.amountCents === 'number'
          ? t.amountCents
          : Math.round(Number(t.amount || 0) * 100);
      return acc + (t.type === 'expense' ? -val : val);
    }, 0);

  const upcomingEvents = data.events
    .filter((ev) => String(ev.date || '') >= today)
    .slice()
    .sort((a, b) => `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`))
    .slice(0, 5);

  const streak = calculateStreak(data);

  container.innerHTML = `
    <div class="grid-cards">
      <article class="card">
        <span class="muted">Streak</span>
        <div class="kpi-value">${streak} dia(s)</div>
      </article>
      <article class="card">
        <span class="muted">Tarefas hoje</span>
        <div class="kpi-value">${doneTasks}/${todayTasks.length}</div>
      </article>
      <article class="card">
        <span class="muted">Hábitos hoje</span>
        <div class="kpi-value">${doneHabits}/${data.habits.length}</div>
      </article>
      <article class="card">
        <div class="balance-head">
          <span class="muted">Saldo do mês</span>
          <button type="button" class="icon-btn" data-toggle-balance aria-label="${toggleLabel(balanceHidden)}" title="${toggleLabel(balanceHidden)}">${eyeIcon(balanceHidden)}</button>
        </div>
        <div class="kpi-value" data-balance>${balanceHidden ? HIDDEN_VALUE : formatCents(monthBalanceCents)}</div>
      </article>
      <article class="card">
        <span class="muted">Estudos hoje</span>
        <div class="kpi-value">${formatDuration(todayStudySeconds)}</div>
      </article>
      <article class="card">
        <span class="muted">Treino hoje</span>
        <div class="kpi-value">${formatDuration(todayWorkoutSeconds)}</div>
      </article>
    </div>

    <div class="dashboard-bottom">
      <article class="card">
        <h3>Próximos compromissos</h3>
        ${upcomingEvents.length
          ? `<ul class="event-list">
              ${upcomingEvents
                .map(
                  (ev) => `
                    <li class="event-item">
                      <strong>${escapeHtml(ev.title)}</strong>
                      <div class="muted">${escapeHtml(formatDisplayDate(ev.date))}${ev.time ? ` · ${escapeHtml(ev.time)}` : ''} · ${escapeHtml(ev.category || 'Outros')}</div>
                    </li>
                  `
                )
                .join('')}
            </ul>`
          : `<p class="muted">Nenhum compromisso futuro agendado (data selecionada: ${escapeHtml(formatDisplayDate(selectedDate))}).</p>`}
      </article>

      <article class="card">
        <h3>Metas em andamento</h3>
        ${data.goals.length
          ? `<div class="goals-mini">
              ${data.goals
                .slice(0, 4)
                .map(
                  (g) => `
                    <div class="goal-mini-item">
                      <div class="goal-mini-head">
                        <span>${escapeHtml(g.title)}</span>
                        <strong>${Number(g.progress || 0)}%</strong>
                      </div>
                      <div class="progress-track">
                        <div class="progress-fill" style="width:${Number(g.progress || 0)}%"></div>
                      </div>
                    </div>
                  `
                )
                .join('')}
            </div>`
          : '<p class="muted">Nenhuma meta cadastrada ainda.</p>'}
      </article>
    </div>
  `;

  const toggle = container.querySelector('[data-toggle-balance]');
  toggle?.addEventListener('click', () => {
    balanceHidden = !balanceHidden;
    try {
      localStorage.setItem(HIDE_KEY, balanceHidden ? '1' : '0');
    } catch {
      // sem armazenamento, a escolha vale só até recarregar
    }
    container.querySelector('[data-balance]').textContent = balanceHidden
      ? HIDDEN_VALUE
      : formatCents(monthBalanceCents);
    toggle.innerHTML = eyeIcon(balanceHidden);
    toggle.setAttribute('aria-label', toggleLabel(balanceHidden));
    toggle.title = toggleLabel(balanceHidden);
  });
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}