// Celular: recolhe o que é secundário em menus "pílula".
// Só move elementos já renderizados, então os eventos continuam funcionando.
const view = document.getElementById('viewContainer');
const mobile = window.matchMedia('(max-width: 860px)');
const opened = new Set();

function fold(key, label, nodes, before) {
  const items = nodes.filter(Boolean);
  if (!items.length) return;
  const details = document.createElement('details');
  details.className = 'fold';
  details.open = opened.has(key);
  const summary = document.createElement('summary');
  summary.textContent = label;
  details.append(summary);
  const ref = before || items[0];
  ref.parentNode.insertBefore(details, ref);
  details.append(...items);
  details.addEventListener('toggle', () => (details.open ? opened.add(key) : opened.delete(key)));
}

const all = (sel) => [...view.querySelectorAll(sel)];
const one = (sel) => view.querySelector(sel);

function compact() {
  if (!mobile.matches || one('.fold')) return;

  // Timer
  const timer = one('.timer-card');
  if (timer) {
    const minutes = one('#timerMinutes')?.value;
    const category = one('#timerCategory')?.value;
    const label = ['Ajustar timer', minutes && `${minutes} min`, category].filter(Boolean).join(' · ');
    fold('timer', label, [one('.timer-modes'), one('.timer-fields')], one('.timer-display-wrap'));
    const history = timer.nextElementSibling;
    fold('sessions', 'Sessões registradas', [history]);
  }

  // Início
  fold('home', 'Compromissos e metas', [one('.dashboard-bottom')]);

  // Agenda
  fold('month', 'Mudar mês', [one('.calendar-nav')]);

  // Tarefas
  fold('habits', 'Hábitos diários', [one('[data-add-habit]')?.closest('article')]);
  const next = all('.task-section-title')[1];
  if (next) fold('next', 'Próximos dias', [next, next.nextElementSibling]);

  // Metas
  all('.goal-slider-row').forEach((row) => {
    const input = row.querySelector('input');
    fold(`goal-${input.dataset.goalRange}`, `Progresso: ${input.value}%`, [row]);
  });

  // Finanças
  fold('charts', 'Gráficos e categorias', all('.fin-chart-card'));
  if (one('[data-fin-filter]')) {
    fold('filters', 'Filtrar lançamentos', [one('[data-fin-filter]').closest('.calendar-agenda-head')]);
  }
}

const observer = new MutationObserver(run);
function run() {
  observer.disconnect();
  compact();
  observer.observe(view, { childList: true });
}
run();
