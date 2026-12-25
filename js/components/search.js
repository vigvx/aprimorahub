// Busca global (Ctrl+K / Cmd+K). Só lê os dados; a navegação fica com o app.js
import { formatDisplayDate } from '../domain/dateFormat.js';
import { migrateData, STORAGE_KEY } from '../data/storage.js';

const SOURCES = [
  { key: 'events', label: 'Compromisso', view: 'calendar', attr: 'data-event-id' },
  { key: 'tasks', label: 'Tarefa', view: 'tasks', attr: 'data-delete-task' },
  { key: 'habits', label: 'Hábito', view: 'tasks', attr: 'data-delete-habit' },
  { key: 'goals', label: 'Meta', view: 'goals', attr: 'data-delete-goal' },
  { key: 'goalFolders', label: 'Caminho', view: 'goals', attr: 'data-delete-folder' },
  { key: 'transactions', label: 'Lançamento', view: 'finances', attr: 'data-delete-tx' },
  { key: 'savingsBoxes', label: 'Caixinha', view: 'boxes', attr: 'data-box' },
];
const plain = (text) => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function readData() {
  try { return migrateData(JSON.parse(localStorage.getItem(STORAGE_KEY))); }
  catch { return migrateData(null); }
}

function goTo(source, item) {
  const date = item.date || undefined;
  window.dispatchEvent(new CustomEvent('aprimora:goto', {
    detail: { view: source.view, date, month: date?.slice(0, 7) },
  }));
  // espera a tela (e as pílulas do celular) serem montadas
  setTimeout(() => {
    if (source.key === 'transactions') document.querySelector('[data-fin-filter="all"]')?.click();
    const mark = document.querySelector(`#viewContainer [${source.attr}="${CSS.escape(String(item.id))}"]`);
    const row = mark?.closest('li, .habit-pill-card, .goal-card, .goal-folder, .box-card');
    if (!row) return;
    for (let el = row.parentElement; el; el = el.parentElement) {
      if (el.tagName === 'DETAILS') el.open = true;
    }
    row.classList.add('search-hit');
    row.scrollIntoView({ block: 'center', behavior: 'smooth' });
    setTimeout(() => row.classList.remove('search-hit'), 2500);
  }, 50);
}

function openSearch() {
  if (document.documentElement.classList.contains('locked') || document.querySelector('.modal-backdrop')) return;
  const data = readData();
  const previous = document.activeElement;
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop is-open search-backdrop';
  backdrop.innerHTML = `
    <div class="modal-card" role="dialog" aria-modal="true" aria-label="Busca">
      <div class="search-head">
        <input class="input" type="search" placeholder="Buscar em tudo…" aria-label="Buscar" />
        <button type="button" class="icon-btn" aria-label="Fechar">✕</button>
      </div>
      <div class="search-results"></div>
    </div>`;
  const input = backdrop.querySelector('input');
  const results = backdrop.querySelector('.search-results');

  const close = () => {
    backdrop.remove();
    previous?.focus?.();
  };

  input.addEventListener('input', () => {
    const term = plain(input.value.trim());
    results.replaceChildren();
    if (!term) return;
    const found = SOURCES.flatMap((source) => data[source.key]
      .filter((item) => plain(`${item.title || item.name} ${item.category || item.description || ''}`).includes(term))
      .map((item) => ({ source, item })));
    found.slice(0, 30).forEach(({ source, item }) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'event-item search-item';
      const title = document.createElement('strong');
      title.textContent = item.title || item.name;
      const info = document.createElement('span');
      info.className = 'muted';
      info.textContent = [source.label, item.date && formatDisplayDate(item.date), item.category].filter(Boolean).join(' · ');
      btn.append(title, info);
      btn.addEventListener('click', () => {
        close();
        goTo(source, item);
      });
      results.append(btn);
    });
    if (!found.length) results.textContent = 'Nada encontrado.';
  });

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop || e.target.closest('.icon-btn')) close();
  });
  backdrop.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
    const items = [...results.querySelectorAll('button')];
    if (e.key === 'Enter' && e.target === input) items[0]?.click();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const i = items.indexOf(document.activeElement);
      const next = e.key === 'ArrowDown' ? i + 1 : i - 1;
      (items[next] || (next < 0 ? input : items.at(-1)))?.focus();
    }
  });

  document.body.append(backdrop);
  input.focus();
}

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openSearch();
  }
});

const button = document.createElement('button');
button.type = 'button';
button.className = 'btn btn-secondary search-btn';
button.title = 'Buscar (Ctrl+K)';
button.setAttribute('aria-label', 'Buscar');
button.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l4 4"/></svg>';
button.addEventListener('click', openSearch);
document.querySelector('.topbar-actions')?.append(button);
