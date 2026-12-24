import { freeBalance } from './boxesView.js';
import { formatDisplayDate, formatMonthDotYear, parseIsoDate, toIsoDate } from '../domain/dateFormat.js';

// Rosca: quanto do saldo está livre e quanto está em cada caixinha
function renderDistribution(data) {
  const free = freeBalance(data);
  const freeColor = data.profile.freeColor || '#4ade80';
  const boxes = data.savingsBoxes.filter((b) => b.currentAmount > 0);
  const saved = boxes.reduce((acc, b) => acc + b.currentAmount, 0);
  const slices = [
    ...(free > 0 ? [{ name: 'Saldo livre', value: free, color: freeColor }] : []),
    ...boxes.map((b) => ({ name: b.name, value: b.currentAmount, color: b.color })),
  ];
  const total = slices.reduce((acc, s) => acc + s.value, 0);
  let offset = 0;
  const rings = slices.map((s) => {
    const size = (s.value / total) * 100;
    const circle = `<circle cx="60" cy="60" r="46" fill="none" stroke="${escapeAttr(s.color)}" stroke-width="14" pathLength="100" stroke-dasharray="${size} ${100 - size}" stroke-dashoffset="${-offset}"/>`;
    offset += size;
    return circle;
  }).join('');

  return `
    <article class="card box-donut">
      <div class="box-donut-head">
        <div><h3>Onde está seu saldo</h3><span class="muted">Total guardado: ${formatCents(Math.round(saved * 100))}</span></div>
        <label class="box-custom muted">Cor do saldo livre <input type="color" data-free-color value="${escapeAttr(freeColor)}" /></label>
      </div>
      ${total ? `<div class="box-donut-body">
        <svg viewBox="0 0 120 120" role="img" aria-label="Distribuição entre saldo livre e caixinhas"><g transform="rotate(-90 60 60)">${rings}</g></svg>
        <ul>${slices.map((s) => `<li><span class="ring-dot" style="background:${escapeAttr(s.color)}"></span><span>${escapeHtml(s.name)}</span><strong>${formatCents(Math.round(s.value * 100))} · ${Math.round((s.value / total) * 100)}%</strong></li>`).join('')}</ul>
      </div>` : '<p class="muted">Ainda não há saldo positivo para mostrar.</p>'}
      ${free < 0 ? `<p class="muted">Saldo livre negativo: ${formatCents(Math.round(free * 100))}</p>` : ''}
      <button type="button" class="btn btn-secondary" data-open-boxes>Ver caixinhas</button>
    </article>`;
}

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

// Gráfico de saldo acumulado, no estilo de cotação
const PERIODS = [['7D', 0], ['1M', 1], ['3M', 3], ['6M', 6], ['1A', 12], ['Máx', null]];
let activePeriod = '1M';
let categoriesOpen = null;

const signed = (t) => (t.type === 'expense' ? -toCents(t) : toCents(t));
const compactMoney = (cents) => new Intl.NumberFormat('pt-BR', {
  style: 'currency', currency: 'BRL', notation: 'compact', maximumFractionDigits: 1,
}).format(cents / 100);

// Um ponto por dia; o valor inicial soma tudo o que veio antes do período
function buildSeries(all) {
  const end = parseIsoDate(toIsoDate());
  const months = PERIODS.find(([name]) => name === activePeriod)[1];
  let start = new Date(end);
  if (months === 0) start.setDate(end.getDate() - 6);
  else if (months) start.setMonth(end.getMonth() - months);
  else {
    const first = all.map((t) => String(t.date)).sort()[0];
    start.setDate(end.getDate() - 6);
    if (first && first < toIsoDate(start)) start = parseIsoDate(first);
  }
  const from = toIsoDate(start);
  const perDay = {};
  let total = 0;
  all.forEach((t) => {
    if (String(t.date) < from) total += signed(t);
    else perDay[t.date] = (perDay[t.date] || 0) + signed(t);
  });
  const points = [];
  for (const day = start; day <= end; day.setDate(day.getDate() + 1)) {
    const iso = toIsoDate(day);
    total += perDay[iso] || 0;
    points.push({ iso, total });
  }
  return points;
}

function scale(points) {
  let min = Math.min(...points.map((p) => p.total));
  let max = Math.max(...points.map((p) => p.total));
  const pad = (max - min) * 0.1 || Math.abs(max) * 0.1 || 100;
  min -= pad;
  max += pad;
  return {
    min,
    max,
    x: (i) => (i / (points.length - 1)) * 100,
    y: (v) => ((max - v) / (max - min)) * 100,
  };
}

function renderChart(all, monthItems) {
  if (!all.length) return '';
  const points = buildSeries(all);
  const { min, max, x, y } = scale(points);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)} ${y(p.total)}`).join('');
  const last = points[points.length - 1];
  const long = points.length > 200;
  const axisDate = (iso) => {
    const [year, month, day] = iso.split('-');
    return long ? `${month}/${year.slice(2)}` : `${day}/${month}`;
  };
  const ticks = [0, 1, 2, 3].map((i) => points[Math.round((i * (points.length - 1)) / 3)]);

  const byCategory = {};
  monthItems.filter((t) => t.type === 'expense').forEach((t) => {
    const key = t.category || 'Geral';
    byCategory[key] = (byCategory[key] || 0) + toCents(t);
  });
  const categories = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
  const spent = categories.reduce((acc, [, v]) => acc + v, 0);
  const open = categoriesOpen ?? !window.matchMedia('(max-width: 860px)').matches;

  return `
    <article class="card fin-chart-card">
      <span class="muted">Saldo acumulado</span>
      <strong class="fin-value">${formatCents(last.total)}</strong>
      <span class="muted" data-chart-label>Hoje</span>
      <div class="fin-periods" role="group" aria-label="Período">
        ${PERIODS.map(([name]) => `<button type="button" class="pill-tab ${activePeriod === name ? 'active' : ''}" data-period="${name}" aria-pressed="${activePeriod === name}">${name}</button>`).join('')}
      </div>
      <div class="fin-chart">
        <div class="fin-yaxis"><span>${compactMoney(max)}</span><span>${compactMoney((max + min) / 2)}</span><span>${compactMoney(min)}</span></div>
        <div class="fin-plot" data-chart>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Evolução do saldo acumulado">
            <defs><linearGradient id="finArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="#fafafa" stop-opacity=".28"/>
              <stop offset="1" stop-color="#fafafa" stop-opacity="0"/>
            </linearGradient></defs>
            <path d="${line}L100 100L0 100Z" fill="url(#finArea)"/>
            <path d="${line}" class="fin-line"/>
          </svg>
          <span class="fin-guide" data-guide hidden></span>
          <span class="fin-dot" data-dot style="left:100%;top:${y(last.total)}%"></span>
        </div>
        <div class="fin-axis">${ticks.map((p) => `<span>${axisDate(p.iso)}</span>`).join('')}</div>
      </div>
    </article>
    ${categories.length
      ? `<details class="card fin-chart-card fin-categories" ${open ? 'open' : ''}>
          <summary>Despesas por categoria no mês</summary>
          ${categories.map(([name, value]) => `
            <div class="fin-cat">
              <div class="fin-cat-head"><span>${escapeHtml(name)}</span><strong>${formatCents(value)}</strong></div>
              <div class="progress-track"><div class="progress-fill" style="width:${(value / spent) * 100}%"></div></div>
            </div>`).join('')}
        </details>`
      : ''}
  `;
}

function bindChart(container, all, rerender) {
  container.querySelectorAll('[data-period]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activePeriod = btn.dataset.period;
      rerender();
    });
  });
  const categories = container.querySelector('.fin-categories');
  categories?.addEventListener('toggle', () => { categoriesOpen = categories.open; });

  const plot = container.querySelector('[data-chart]');
  if (!plot) return;
  const points = buildSeries(all);
  const { x, y } = scale(points);
  const label = container.querySelector('[data-chart-label]');
  const value = container.querySelector('.fin-value');
  const guide = plot.querySelector('[data-guide]');
  const dot = plot.querySelector('[data-dot]');

  const select = (i) => {
    const point = points[i];
    dot.style.left = guide.style.left = `${x(i)}%`;
    dot.style.top = `${y(point.total)}%`;
    value.textContent = formatCents(point.total);
    label.textContent = i === points.length - 1 ? 'Hoje' : formatDisplayDate(point.iso);
  };
  const show = (e) => {
    const box = plot.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    guide.hidden = false;
    select(Math.round(ratio * (points.length - 1)));
  };
  plot.addEventListener('pointerdown', show);
  plot.addEventListener('pointermove', show);
  plot.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'mouse') return; // no toque, o ponto escolhido continua visível
    guide.hidden = true;
    select(points.length - 1);
  });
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

    ${renderDistribution(data)}

    ${renderChart(data.transactions.filter((t) => String(t.date) <= toIsoDate()), monthItems)}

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

  bindChart(container, data.transactions.filter((t) => String(t.date) <= toIsoDate()), () =>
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

  container.querySelector('[data-free-color]')?.addEventListener('change', (e) => {
    window.dispatchEvent(new CustomEvent('aprimora:freecolor', { detail: e.target.value }));
  });
  container.querySelector('[data-open-boxes]')?.addEventListener('click', () => {
    window.dispatchEvent(new CustomEvent('aprimora:goto', { detail: { view: 'boxes' } }));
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
