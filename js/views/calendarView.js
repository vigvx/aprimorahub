import { formatDisplayDate, parseIsoDate, toIsoDate } from '../domain/dateFormat.js';

export function renderCalendarView(container, { data, selectedDate, onSelectDate, onAddEvent }) {
  const activeDate = parseIsoDate(selectedDate);
  const year = activeDate.getFullYear();
  const month = activeDate.getMonth();

  const firstDayOfMonth = new Date(year, month, 1);
  const startWeekday = firstDayOfMonth.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const monthLabel = `${String(month + 1).padStart(2, '0')}.${year}`;

  const eventsByDate = data.events.reduce((acc, ev) => {
    const key = ev.date;
    if (!acc[key]) acc[key] = [];
    acc[key].push(ev);
    return acc;
  }, {});

  const weekdayNames = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const cells = [];

  for (let i = 0; i < startWeekday; i += 1) {
    cells.push('<div class="cal-cell is-empty" aria-hidden="true"></div>');
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const iso = toIsoDate(new Date(year, month, day));
    const dayEvents = eventsByDate[iso] || [];
    const isSelected = iso === selectedDate;
    const dots = dayEvents
      .slice(0, 3)
      .map((ev) => `<span class="cal-dot" title="${escapeAttr(ev.title)}"></span>`)
      .join('');

    cells.push(`
      <button type="button" class="cal-cell ${isSelected ? 'is-selected' : ''}" data-date="${iso}">
        <span class="cal-day-num">${day}</span>
        <span class="cal-dots">${dots}</span>
      </button>
    `);
  }

  const selectedEvents = (eventsByDate[selectedDate] || []).slice().sort((a, b) =>
    String(a.time || '').localeCompare(String(b.time || ''))
  );

  const listHtml = selectedEvents.length
    ? selectedEvents
        .map(
          (ev) => `
            <li class="event-item" data-event-id="${escapeAttr(ev.id)}">
              <div>
                <strong>${escapeHtml(ev.title)}</strong>
                <div class="muted">${ev.time ? `${escapeHtml(ev.time)} · ` : ''}${escapeHtml(ev.category || 'Compromissos pessoais')}</div>
              </div>
            </li>
          `
        )
        .join('')
    : '<p class="muted">Nenhum compromisso registrado nesta data.</p>';

  container.innerHTML = `
    <div class="calendar-layout">
      <article class="card">
        <div class="calendar-header">
          <h2 class="calendar-title">${escapeHtml(monthLabel)}</h2>
          <div class="calendar-nav">
            <button type="button" class="btn btn-secondary" data-cal-nav="prev">Mês anterior</button>
            <button type="button" class="btn btn-secondary" data-cal-nav="today">Hoje</button>
            <button type="button" class="btn btn-secondary" data-cal-nav="next">Próximo mês</button>
          </div>
        </div>
        <div class="calendar-weekdays">
          ${weekdayNames.map((name) => `<span>${name}</span>`).join('')}
        </div>
        <div class="calendar-grid">${cells.join('')}</div>
      </article>

      <article class="card calendar-agenda">
        <div class="calendar-agenda-head">
          <div>
            <h3>Compromissos em ${escapeHtml(formatDisplayDate(selectedDate))}</h3>
            <p class="muted">${selectedEvents.length} item(ns)</p>
          </div>
          <button type="button" class="btn btn-primary" data-cal-add>+ Novo</button>
        </div>
        <ul class="event-list">${listHtml}</ul>
      </article>
    </div>
  `;

  container.querySelectorAll('[data-date]').forEach((btn) => {
    btn.addEventListener('click', () => onSelectDate(btn.dataset.date));
  });

  container.querySelector('[data-cal-nav="prev"]')?.addEventListener('click', () => {
    const safeDay = Math.min(activeDate.getDate(), new Date(year, month, 0).getDate());
    onSelectDate(toIsoDate(new Date(year, month - 1, safeDay)));
  });

  container.querySelector('[data-cal-nav="next"]')?.addEventListener('click', () => {
    const safeDay = Math.min(activeDate.getDate(), new Date(year, month + 2, 0).getDate());
    onSelectDate(toIsoDate(new Date(year, month + 1, safeDay)));
  });

  container.querySelector('[data-cal-nav="today"]')?.addEventListener('click', () => {
    onSelectDate(toIsoDate(new Date()));
  });

  container.querySelector('[data-cal-add]')?.addEventListener('click', onAddEvent);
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
