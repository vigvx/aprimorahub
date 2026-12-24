import { formatDisplayDate, parseIsoDate, toIsoDate } from '../domain/dateFormat.js';

const WEEKDAY_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const HABIT_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#38bdf8', '#a3e635'];

function getWeekDays(selectedDate) {
  const base = parseIsoDate(selectedDate);
  const start = new Date(base);
  start.setDate(base.getDate() - base.getDay());
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return {
      iso: toIsoDate(d),
      weekday: WEEKDAY_SHORT[d.getDay()],
      dayNum: d.getDate(),
    };
  });
}

function getHabitStreak(completions, upToIso) {
  let count = 0;
  const cursor = parseIsoDate(upToIso);
  while (completions?.[toIsoDate(cursor)]) {
    count += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}

// Marcos da chama: 3 dias, 1 semana, 1 mês, 3 meses, 6 meses e 1 ano
const FLAME_MILESTONES = [3, 7, 30, 90, 180, 365];

function getFlameLevel(streak) {
  return FLAME_MILESTONES.filter((days) => streak >= days).length;
}

function getNextMilestone(streak) {
  const next = FLAME_MILESTONES.find((days) => streak < days);
  return next ? `Faltam ${next - streak} dia(s) para a chama crescer` : 'Chama no nível máximo';
}

export function renderTasksView(
  container,
  {
    data,
    selectedDate,
    onSelectDate,
    onAddTask,
    onToggleTask,
    onDeleteTask,
    onAddHabit,
    onToggleHabit,
    onDeleteHabit,
  }
) {
  const weekDays = getWeekDays(selectedDate);
  const dayTasks = data.tasks.filter((t) => (t.date || selectedDate) === selectedDate);
  const formattedDate = formatDisplayDate(selectedDate);

  const upcomingTasks = data.tasks
    .filter((t) => t.date && t.date > selectedDate && !t.done)
    .slice()
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .slice(0, 4);

  const renderTaskRow = (t) => `
    <li class="event-item list-row">
      <label class="check-label">
        <input type="checkbox" data-toggle-task="${escapeAttr(t.id)}" ${t.done ? 'checked' : ''} />
        <span class="task-priority-dot" style="background:${t.priority === 'alta' ? 'var(--danger)' : t.priority === 'media' ? 'var(--warning)' : 'var(--accent)'}"></span>
        <span class="${t.done ? 'is-done' : ''}">${escapeHtml(t.title)}${t.recurrence && t.recurrence !== 'none' ? ' <span title="Recorrente">↻</span>' : ''}</span>
      </label>
      <div class="tx-right">
        ${t.time ? `<span class="task-time-badge">${escapeHtml(t.time)}</span>` : ''}
        <button type="button" class="icon-btn" data-delete-task="${escapeAttr(t.id)}" aria-label="Excluir tarefa">✕</button>
      </div>
    </li>
  `;

  container.innerHTML = `
    <div class="week-strip" role="group" aria-label="Dias da semana">
      ${weekDays
        .map(
          (w) => `
            <button type="button" class="week-day-btn ${w.iso === selectedDate ? 'is-selected' : ''}" data-week-date="${w.iso}">
              <span>${w.weekday}</span>
              <strong>${w.dayNum}</strong>
            </button>
          `
        )
        .join('')}
    </div>

    <div class="calendar-layout">
      <article class="card">
        <div class="calendar-agenda-head">
          <div>
            <h3>Tarefas (${escapeHtml(formattedDate)})</h3>
            <p class="muted">${dayTasks.filter((t) => t.done).length}/${dayTasks.length} concluída(s)</p>
          </div>
          <button type="button" class="btn btn-primary" data-add-task>+ Nova tarefa</button>
        </div>

        <h4 class="task-section-title">Hoje / Data selecionada</h4>
        ${dayTasks.length
          ? `<ul class="event-list" style="margin-top:0">${dayTasks.map(renderTaskRow).join('')}</ul>`
          : '<p class="muted">Nenhuma tarefa para esta data.</p>'}

        ${upcomingTasks.length
          ? `<h4 class="task-section-title">Próximos dias</h4>
             <ul class="event-list" style="margin-top:0">
               ${upcomingTasks
                 .map(
                   (t) => `
                     <li class="event-item list-row">
                       <span>${escapeHtml(t.title)}</span>
                       <span class="task-time-badge">${escapeHtml(formatDisplayDate(t.date))}</span>
                     </li>
                   `
                 )
                 .join('')}
             </ul>`
          : ''}
      </article>

      <article class="card">
        <div class="calendar-agenda-head">
          <div>
            <h3>Hábitos diários</h3>
            <p class="muted">Marcados em ${escapeHtml(formattedDate)}</p>
          </div>
          <button type="button" class="btn btn-primary" data-add-habit>+ Novo hábito</button>
        </div>
        ${data.habits.length
          ? `<div class="event-list">
              ${data.habits
                .map((h, idx) => {
                  const color = h.color || HABIT_COLORS[idx % HABIT_COLORS.length];
                  const done = Boolean(h.completions?.[selectedDate]);
                  const streak = getHabitStreak(h.completions, selectedDate);
                  return `
                    <div class="habit-pill-card" style="--habit-color:${color}">
                      <div class="habit-meta">
                        <strong class="${done ? 'is-done' : ''}">${escapeHtml(h.title)}</strong>
                        <div class="habit-badge-row">
                          <span class="habit-streak ${streak > 0 ? 'is-active' : ''}" data-level="${getFlameLevel(streak)}" title="${getNextMilestone(streak)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2c1 4-2 5.500-2 8.500 0 1.200.8 2 1.700 2 1.300 0 2-1.200 1.600-3C17 11 19 13.500 19 16a7 7 0 01-14 0c0-3 1.500-5 3.500-7 0 1.500.5 2.500 1.500 3C9.500 8 10.500 4.500 13 2z"/></svg>Sequência: ${streak}d</span>
                          ${h.kind === 'quit' ? '<span>· Abandonar</span>' : ''}
                        </div>
                      </div>
                      <div class="tx-right">
                        <button type="button" class="habit-toggle-circle ${done ? 'is-checked' : ''}" data-toggle-habit="${escapeAttr(h.id)}" aria-label="Alternar hábito">
                          ${done ? '✓' : ''}
                        </button>
                        <button type="button" class="icon-btn" data-delete-habit="${escapeAttr(h.id)}" aria-label="Excluir hábito">✕</button>
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>`
          : '<p class="muted">Nenhum hábito cadastrado ainda.</p>'}
      </article>
    </div>
  `;

  container.querySelectorAll('[data-week-date]').forEach((btn) => {
    btn.addEventListener('click', () => onSelectDate(btn.dataset.weekDate));
  });

  container.querySelector('[data-add-task]')?.addEventListener('click', onAddTask);
  container.querySelector('[data-add-habit]')?.addEventListener('click', onAddHabit);

  container.querySelectorAll('[data-toggle-task]').forEach((el) => {
    el.addEventListener('change', () => onToggleTask(el.dataset.toggleTask));
  });
  container.querySelectorAll('[data-delete-task]').forEach((el) => {
    el.addEventListener('click', () => onDeleteTask(el.dataset.deleteTask));
  });

  container.querySelectorAll('[data-toggle-habit]').forEach((el) => {
    el.addEventListener('click', () => onToggleHabit(el.dataset.toggleHabit));
  });
  container.querySelectorAll('[data-delete-habit]').forEach((el) => {
    el.addEventListener('click', () => onDeleteHabit(el.dataset.deleteHabit));
  });
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function escapeAttr(value) {
  return escapeHtml(value).replaceAll("'", '&#39;');
}
