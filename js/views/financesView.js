import { formatDisplayDate, formatMonthDotYear, parseIsoDate, toIsoDate } from '../domain/dateFormat.js';

function toCents(item) {
  if (typeof item.amountCents === 'number') return item.amountCents;
  return Math.round(Number(item.amount || 0) * 100);
}

function formatCents(cents) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format((cents || 0) / 100);
}

let activeFinanceFilter = 'all';

const CHART_PERIODS = { day: 'Dia', week: 'Semana', month: 'Mês', year: 'Ano' };
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
let activeChartPeriod = 'month';

const signed = (t) => (t.type === 'expense' ? -toCents(t) : toCents(t));
const sum = (list) => list.reduce((acc, t) => acc + signed(t), 0);

// Data de referência: hoje no mês atual; em outro mês, o último lançamento dele
function getAnchor(all, month) {
  const today = toIsoDate();
  if (today.startsWith(month)) return today;
  const dates = all.map((t) => String(t.date)).filter((d) => d.startsWith(month)).sort();
  return dates.pop() || `${month}-01`;
}

// Saldo acumulado dentro do período escolhido
function buildSeries(all, month) {
  const anchor = getAnchor(all, month);
  const today = toIsoDate();
  const onDate = (iso) => all.filter((t) => t.date === iso);
  let slots = [];
  let caption = '';

  if (activeChartPeriod === 'day') {
    slots = [{ label: 'início', items: [] }].concat(
      onDate(anchor).map((t) => ({ label: t.title, items: [t] }))
    );
    caption = formatDisplayDate(anchor);
  } else if (activeChartPeriod === 'year') {
    const year = anchor.slice(0, 4);
    slots = MONTHS.map((label, i) => {
      const key = `${year}-${String(i + 1).padStart(2, '0')}`;
      return { label, key, items: all.filter((t) => String(t.date).startsWith(key)) };
    });
    caption = year;
  } else {
    const start = parseIsoDate(anchor);
    let length = 7;
    if (activeChartPeriod === 'week') {
      start.setDate(start.getDate() - start.getDay());
    } else {
      length = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
      start.setDate(1);
    }
    slots = Array.from({ length }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const iso = toIsoDate(d);
      return { label: formatDisplayDate(iso).slice(0, 5), key: iso, items: onDate(iso) };
    });
    caption = activeChartPeriod === 'week'
      ? `${slots[0].label} a ${slots[6].label}`
      : formatMonthDotYear(month);
  }

  // A linha para em hoje ou no último lançamento do período
  let end = slots.length;
  if (activeChartPeriod !== 'day') {
    while (end > 1 && !slots[end - 1].items.length && slots[end - 1].key > today) end -= 1;
  }
  let total = 0;
  const points = slots.slice(0, end).map((slot) => {
    total += sum(slot.items);
    return { label: slot.label, total };
  });
  return { points, slots, caption };
}

function renderChart(all, monthItems, month) {
  if (!all.length) return '';
  const { points, slots, caption } = buildSeries(all, month);
  const max = Math.max(0, ...points.map((p) => p.total));
  const min = Math.min(0, ...points.map((p) => p.total));
  const x = (i) => (slots.length > 1 ? (i / (slots.length - 1)) * 1000 : 0);
  const y = (v) => 210 - ((v - min) / (max - min || 1)) * 200;
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)} ${y(p.total)}`).join('');
  const last = points[points.length - 1];

  const byCategory = {};
  monthItems
    .filter((t) => t.type === 'expense')
    .forEach((t) => {
      const key = t.category || 'Geral';
      byCategory[key] = (byCategory[key] || 0) + toCents(t);
    });
  const categories = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
  const spent = categories.reduce((acc, [, v]) => acc + v, 0);
  const axis = slots.length > 1
    ? [slots[0], slots[Math.floor((slots.length - 1) / 2)], slots[slots.length - 1]]
    : slots;

  return `
    <article class="card fin-chart-card">
      <div class="fin-chart-head">
        <h3>Evolução do saldo</h3>
        <div class="finance-tabs">
          ${Object.entries(CHART_PERIODS)
            .map(([key, name]) => `<button type="button" class="pill-tab ${activeChartPeriod === key ? 'active' : ''}" data-period="${key}" aria-pressed="${activeChartPeriod === key}">${name}</button>`)
            .join('')}
        </div>
      </div>
      <div class="fin-chart-head fin-chart-sub">
        <span class="muted">${escapeHtml(caption)}</span>
        <span data-chart-label>${formatCents(last.total)}</span>
      </div>
      <div class="fin-chart" data-chart data-slots="${slots.length}" data-min="${min}" data-max="${max}">
        <div class="fin-plot">
        <svg viewBox="0 0 1000 220" preserveAspectRatio="none" role="img" aria-label="Saldo acumulado no período">
          <defs>
            <linearGradient id="finArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="#fff" stop-opacity=".22"/>
              <stop offset="1" stop-color="#fff" stop-opacity="0"/>
            </linearGradient>
          </defs>
          <line x1="0" x2="1000" y1="${y(0)}" y2="${y(0)}" class="fin-zero"/>
          <path d="${line}L${x(points.length - 1)} ${y(0)}L0 ${y(0)}Z" fill="url(#finArea)"/>
          <path d="${line}" class="fin-line"/>
        </svg>
          <span class="fin-guide" data-guide hidden></span>
          <span class="fin-dot" data-dot hidden></span>
        </div>
        <div class="fin-axis">${axis.map((a) => `<span>${escapeHtml(a.label)}</span>`).join('')}</div>
      </div>
    </article>
    ${categories.length
      ? `<article class="card fin-chart-card">
          <h3>Despesas por categoria no mês</h3>
          ${categories
            .map(([name, value]) => `
              <div class="fin-cat">
                <div class="fin-chart-head"><span>${escapeHtml(name)}</span><strong>${formatCents(value)}</strong></div>
                <div class="progress-track"><div class="progress-fill" style="width:${(value / spent) * 100}%"></div></div>
              </div>`)
            .join('')}
        </article>`
      : ''}
  `;
}

function bindChart(container, all, month, rerender) {
  container.querySelectorAll('[data-period]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeChartPeriod = btn.dataset.period;
      rerender();
    });
  });
  const chart = container.querySelector('[data-chart]');
  if (!chart) return;
  const label = container.querySelector('[data-chart-label]');
  const { points } = buildSeries(all, month);
  const guide = chart.querySelector('[data-guide]');
  const dot = chart.querySelector('[data-dot]');
  const slotCount = Number(chart.dataset.slots);
  const min = Number(chart.dataset.min);
  const range = Number(chart.dataset.max) - min || 1;

  const show = (e) => {
    const box = chart.getBoundingClientRect();
    const raw = Math.round(((e.clientX - box.left) / box.width) * (slotCount - 1));
    const i = Math.min(points.length - 1, Math.max(0, raw));
    const p = points[i];
    const left = slotCount > 1 ? (i / (slotCount - 1)) * 100 : 0;
    const top = ((210 - ((p.total - min) / range) * 200) / 220) * 100;
    guide.style.left = `${left}%`;
    dot.style.left = `${left}%`;
    dot.style.top = `${top}%`;
    guide.hidden = false;
    dot.hidden = false;
    label.textContent = `${p.label}: ${formatCents(p.total)}`;
  };
  chart.addEventListener('pointermove', show);
  chart.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'mouse') return; // no toque, o ponto continua visível
    guide.hidden = true;
    dot.hidden = true;
    label.textContent = formatCents(points[points.length - 1].total);
  });
  chart.addEventListener('pointerdown', show);
}

export function renderFinancesView(
  container,
  { data, selectedMonth, onChangeMonth, onAddTransaction, onDeleteTransaction }
) {
  const monthItems = data.transactions.filter((t) => String(t.date || '').startsWith(selectedMonth));

  const incomeCents = monthItems
    .filter((t) => t.type !== 'expense')
    .reduce((acc, t) => acc + toCents(t), 0);

  const expenseCents = monthItems
    .filter((t) => t.type === 'expense')
    .reduce((acc, t) => acc + toCents(t), 0);

  const balanceCents = incomeCents - expenseCents;
  const monthLabel = formatMonthDotYear(selectedMonth);

  const filteredItems = monthItems.filter((t) => {
    if (activeFinanceFilter === 'income') return t.type !== 'expense';
    if (activeFinanceFilter === 'expense') return t.type === 'expense';
    return true;
  });

  container.innerHTML = `
    <div class="finance-hero">
      <div>
        <span class="muted">Saldo em ${escapeHtml(monthLabel)}</span>
        <div class="finance-hero-value">${formatCents(balanceCents)}</div>
        <div class="muted">
          <span style="color:var(--accent-lime)">+${formatCents(incomeCents)} receitas</span>
          &nbsp;·&nbsp;
          <span style="color:var(--danger)">-${formatCents(expenseCents)} despesas</span>
        </div>
      </div>
      <button type="button" class="finance-lime-pill" data-add-tx>+ Novo lançamento</button>
    </div>

    ${renderChart(data.transactions, monthItems, selectedMonth)}

    <article class="card" style="margin-top: 16px;">
      <div class="calendar-agenda-head">
        <div class="finance-tabs">
          <button type="button" class="pill-tab ${activeFinanceFilter === 'all' ? 'active' : ''}" data-fin-filter="all">Todos</button>
          <button type="button" class="pill-tab ${activeFinanceFilter === 'income' ? 'active' : ''}" data-fin-filter="income">Receitas</button>
          <button type="button" class="pill-tab ${activeFinanceFilter === 'expense' ? 'active' : ''}" data-fin-filter="expense">Despesas</button>
        </div>

        <div class="month-filter">
          <label for="financeMonth" class="muted">Mês:</label>
          <input id="financeMonth" type="month" class="input" value="${escapeAttr(selectedMonth)}" />
        </div>
      </div>

      ${filteredItems.length
        ? `<ul class="event-list">
            ${filteredItems
              .slice()
              .reverse()
              .map((t) => {
                const isExpense = t.type === 'expense';
                const cents = toCents(t);
                return `
                  <li class="event-item list-row">
                    <div>
                      <strong>${escapeHtml(t.title)}${t.recurrence && t.recurrence !== 'none' ? ' <span title="Recorrente">↻</span>' : ''}</strong>
                      <div class="muted">${escapeHtml(formatDisplayDate(t.date))} · ${escapeHtml(t.category || 'Geral')}</div>
                    </div>
                    <div class="tx-right">
                      <strong style="color:${isExpense ? 'var(--danger)' : 'var(--accent-lime)'}">
                        ${isExpense ? '-' : '+'} ${formatCents(cents)}
                      </strong>
                      <button type="button" class="icon-btn" data-delete-tx="${escapeAttr(t.id)}" aria-label="Excluir lançamento">✕</button>
                    </div>
                  </li>
                `;
              })
              .join('')}
          </ul>`
        : '<p class="muted" style="margin-top:16px">Nenhum lançamento encontrado para este filtro.</p>'}
    </article>
  `;

  bindChart(container, data.transactions, selectedMonth, () =>
    renderFinancesView(container, { data, selectedMonth, onChangeMonth, onAddTransaction, onDeleteTransaction })
  );

  container.querySelector('#financeMonth')?.addEventListener('change', (e) => {
    if (e.target.value) onChangeMonth(e.target.value);
  });

  container.querySelectorAll('[data-fin-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFinanceFilter = btn.dataset.finFilter;
      renderFinancesView(container, {
        data,
        selectedMonth,
        onChangeMonth,
        onAddTransaction,
        onDeleteTransaction,
      });
    });
  });

  container.querySelector('[data-add-tx]')?.addEventListener('click', onAddTransaction);

  container.querySelectorAll('[data-delete-tx]').forEach((btn) => {
    btn.addEventListener('click', () => onDeleteTransaction(btn.dataset.deleteTx));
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
