import { getDashboardOrder, getHiddenBlocks } from './settingsView.js';
import { formatDisplayDate, toIsoDate } from '../domain/dateFormat.js';

function getActiveDates(data) {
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

  return activeDates;
}

function calculateStreak(activeDates) {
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

  const activeDates = getActiveDates(data);
  const streak = calculateStreak(activeDates);

  const week = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
    .map((letter, i) => {
      const d = new Date();
      d.setDate(d.getDate() - d.getDay() + i);
      const iso = toIsoDate(d);
      return `<span class="mini-day ${iso === today ? 'is-today' : ''} ${activeDates.has(iso) ? 'is-active' : ''}">${letter}</span>`;
    })
    .join('');

  const rings = [
    { label: 'Tarefas', color: '#a3e635', r: 52, value: doneTasks, total: todayTasks.length },
    { label: 'Hábitos', color: '#22d3ee', r: 40, value: doneHabits, total: data.habits.length },
  ];
  const totalItems = todayTasks.length + data.habits.length;
  const dayPercent = totalItems ? Math.round(((doneTasks + doneHabits) / totalItems) * 100) : 0;
  const ringSvg = rings
    .map((g) => {
      const pct = g.total ? (g.value / g.total) * 100 : 0;
      return `<circle cx="60" cy="60" r="${g.r}" fill="none" stroke="${g.color}" stroke-opacity=".22" stroke-width="9"/>
        ${pct ? `<circle cx="60" cy="60" r="${g.r}" fill="none" stroke="${g.color}" stroke-width="9" stroke-linecap="round" pathLength="100" stroke-dasharray="${pct} 100" transform="rotate(-90 60 60)"/>` : ''}`;
    })
    .join('');

  const timeCard = (cls, title, seconds, invite) => `
    <article class="card bento-tap ${cls}" data-go="timer" role="button" tabindex="0">
      <h3>${title}</h3>
      <div class="kpi-value">${formatDuration(seconds)}</div>
      <div class="empty-invite">${seconds ? 'registrado hoje' : invite}</div>
    </article>`;

  container.innerHTML = `
    <div class="bento-grid">
      <article class="card bento-wide bento-balance">
        <div class="balance-head">
          <span class="muted">Saldo do mês</span>
          <button type="button" class="icon-btn" data-toggle-balance aria-label="${toggleLabel(balanceHidden)}" title="${toggleLabel(balanceHidden)}">${eyeIcon(balanceHidden)}</button>
        </div>
        <div class="kpi-value balance-big" data-balance>${balanceHidden ? HIDDEN_VALUE : formatCents(monthBalanceCents)}</div>
        <button type="button" class="quick-pill-btn" data-add="finances">+ Lançamento</button>
      </article>

      <article class="card bento-wide bento-rings bento-tap" data-go="tasks" role="button" tabindex="0">
        <svg class="rings-svg" viewBox="0 0 120 120" aria-hidden="true">${ringSvg}<text class="rings-percent" x="60" y="60" text-anchor="middle" dominant-baseline="central">${dayPercent}%</text></svg>
        <div class="rings-right">
          <h3>Meu dia</h3>
          <div class="rings-legend">
            ${rings.map((g) => `<div><span class="ring-dot" style="background:${g.color}"></span>${g.label} <strong>${g.value}/${g.total}</strong></div>`).join('')}
          </div>
        </div>
        <div class="quick-pills">
          <button type="button" class="quick-pill-btn" data-add="tasks">+ Tarefa</button>
          <button type="button" class="quick-pill-btn" data-add="habit">+ Hábito</button>
        </div>
      </article>

      <article class="card bento-wide bento-streak">
        <div class="streak-top">
          <div><span class="muted">Sequência</span><div class="kpi-value">${streak} dia(s)</div></div>
          <div class="mini-week" aria-label="Dias ativos nesta semana">${week}</div>
        </div>
      </article>

      ${timeCard('c-study', 'Estudos', todayStudySeconds, 'Comece uma sessão de foco')}
      ${timeCard('c-workout', 'Treino', todayWorkoutSeconds, 'Registre seu treino de hoje')}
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

  // move os blocos na ordem escolhida (assim o teclado segue a mesma sequência)
  const grid = container.querySelector('.bento-grid');
  const hidden = getHiddenBlocks();
  getDashboardOrder().forEach((id) => {
    const block = grid.querySelector(`.${id}`);
    if (hidden.includes(id)) block.remove();
    else grid.append(block);
  });

  // reaproveita a navegação e o botão de adicionar que já existem
  const goTo = (view) => document.querySelector(`[data-view="${view}"]`)?.click();
  container.querySelectorAll('[data-go]').forEach((card) => {
    card.addEventListener('click', () => goTo(card.dataset.go));
    card.addEventListener('keydown', (e) => {
      if (e.target === card && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        goTo(card.dataset.go);
      }
    });
  });
  container.querySelectorAll('[data-add]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      // o hábito não usa o botão do topo: aciona o "+ Novo hábito" da própria aba
      const habit = btn.dataset.add === 'habit';
      goTo(habit ? 'tasks' : btn.dataset.add);
      document.querySelector(habit ? '[data-add-habit]' : '#addOnSelectedDateBtn')?.click();
    });
  });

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
