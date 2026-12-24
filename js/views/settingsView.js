import { playDoneSound } from '../domain/feedback.js';
import { notificationsSupported, notifyTest } from '../domain/notifications.js';
import { saveData } from '../data/storage.js';

// Preferências deste aparelho (foto e tema), separadas dos dados do app
const KEY = 'aprimora_prefs';
let openGroup = null;

function readPrefs() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}

function savePrefs(change) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readPrefs(), ...change }));
    return true;
  } catch { return false; }
}

const BLOCKS = {
  'bento-balance': 'Saldo do mês',
  'bento-rings': 'Meu dia',
  'bento-streak': 'Sequência',
  'c-study': 'Estudos',
  'c-workout': 'Treino',
};

export function getDashboardOrder() {
  const saved = (readPrefs().order || []).filter((id) => BLOCKS[id]);
  return [...new Set([...saved, ...Object.keys(BLOCKS)])];
}

export function getTimerSeconds(mode) {
  if (mode === 'stopwatch') return 0;
  const prefs = readPrefs();
  const min = Number(mode === 'countdown' ? prefs.countdownMin : prefs.pomodoroMin);
  return (min >= 1 && min <= 240 ? min : mode === 'countdown' ? 15 : 25) * 60;
}

const LISTS = ['events', 'tasks', 'habits', 'goals', 'transactions', 'sessions'];

function download(name, content, type) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type }));
  link.download = `${name}-${new Date().toLocaleDateString('sv-SE')}.${type.includes('csv') ? 'csv' : 'json'}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function exportBackup(data) {
  const json = JSON.stringify({ app: 'aprimora', data, prefs: readPrefs() }, null, 2);
  download('aprimora-backup', json, 'application/json');
}

// Separador ";" e vírgula decimal: abre direto no Excel em português
function csvText(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`; // impede que o texto vire fórmula
  return `"${text.replaceAll('"', '""')}"`;
}

function exportFinanceCsv(data) {
  const rows = [...data.transactions]
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .map((t) => {
      const cents = typeof t.amountCents === 'number' ? t.amountCents : Math.round(Number(t.amount || 0) * 100);
      const value = ((t.type === 'expense' ? -cents : cents) / 100).toFixed(2).replace('.', ',');
      const date = String(t.date || '').split('-').reverse().join('/');
      return [csvText(date), csvText(t.type === 'expense' ? 'Despesa' : 'Receita'), csvText(t.category || 'Geral'), csvText(t.title), value].join(';');
    });
  const csv = ['Data;Tipo;Categoria;Descrição;Valor', ...rows].join('\r\n');
  download('aprimora-financas', `\uFEFF${csv}`, 'text/csv;charset=utf-8');
}

async function importBackup(file) {
  const backup = JSON.parse(await file.text());
  if (backup?.app !== 'aprimora' || !LISTS.every((k) => Array.isArray(backup.data?.[k]))
    || (backup.data.savingsBoxes !== undefined && !Array.isArray(backup.data.savingsBoxes))) {
    throw new Error('formato inválido');
  }
  if (!window.confirm('Isso substitui seus dados neste aparelho e na nuvem. Continuar?')) return;
  saveData(backup.data);
  const prefs = backup.prefs || {};
  savePrefs({
    theme: prefs.theme === 'light' ? 'light' : 'dark',
    photo: String(prefs.photo || '').startsWith('data:image/') ? prefs.photo : null,
    order: Array.isArray(prefs.order) ? prefs.order : [],
    hidden: Array.isArray(prefs.hidden) ? prefs.hidden : [],
    categories: prefs.categories && typeof prefs.categories === 'object' ? prefs.categories : {},
    pomodoroMin: Number(prefs.pomodoroMin) || 25,
    countdownMin: Number(prefs.countdownMin) || 15,
    sound: prefs.sound !== false,
  });
  window.location.reload();
}

export const getHiddenBlocks = () => readPrefs().hidden || [];

// locked: nomes que o app usa em cálculos ou como padrão
const GROUPS = {
  events: { label: 'Compromissos', key: 'events', locked: ['Estudos', 'Trabalho', 'Treino', 'Outros'], base: ['Estudos', 'Trabalho', 'Treino', 'Compromissos pessoais', 'Finanças', 'Outros'] },
  sessions: { label: 'Sessões do Timer', key: 'sessions', locked: ['Estudos', 'Trabalho', 'Treino', 'Outros'], base: ['Estudos', 'Treino', 'Trabalho', 'Outros'] },
  finance: { label: 'Finanças', key: 'transactions', locked: ['Geral'], base: ['Geral', 'Educação', 'Lazer'] },
};

export function getCategories(group, data) {
  const { base, locked, key } = GROUPS[group];
  const saved = readPrefs().categories?.[group];
  const list = Array.isArray(saved)
    ? saved.map(String)
    : [...base, ...(data?.[key] || []).map((item) => item.category).filter(Boolean)];
  return [...new Set([...list, ...locked])];
}

function saveCategories(group, list) {
  savePrefs({ categories: { ...readPrefs().categories, [group]: list } });
}

const esc = (v) => String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

function categoryCard(data) {
  return `<article class="card"><h3>Categorias</h3>${Object.entries(GROUPS)
    .map(([group, { label, locked }]) => `
      <details class="cats" data-group="${group}">
        <summary>${label}</summary>
        ${getCategories(group, data).map((name) => locked.includes(name)
          ? `<div class="order-row"><span>${esc(name)}</span><small class="muted">padrão</small></div>`
          : `<div class="order-row"><input class="input" maxlength="30" data-cat="${esc(name)}" value="${esc(name)}" aria-label="Renomear ${esc(name)}" /><button type="button" class="icon-btn" data-remove-cat="${esc(name)}" aria-label="Remover ${esc(name)}">✕</button></div>`).join('')}
        <div class="order-row"><input class="input" maxlength="30" data-new-cat placeholder="Nova categoria" aria-label="Nova categoria de ${label}" /><button type="button" class="btn btn-secondary" data-add-cat>Adicionar</button></div>
      </details>`)
    .join('')}</article>`;
}

export function applyPrefs() {
  const { theme = 'dark', photo } = readPrefs();
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f4f4f5' : '#000000');
  const mark = document.querySelector('.brand-mark');
  if (!mark) return;
  if (photo) {
    const img = new Image();
    img.src = photo;
    img.alt = 'Foto do perfil';
    mark.replaceChildren(img);
  } else mark.textContent = 'A';
}

// Recorta em quadrado e reduz para caber no armazenamento do navegador
async function toAvatar(file) {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 160;
  canvas.getContext('2d').drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 160, 160);
  return canvas.toDataURL('image/jpeg', 0.85);
}

export function renderSettingsView(container, { data, onRename, onMessage, onTimerChange, onCategoryRename }) {
  const { theme = 'dark', photo, sound = true, notify = false } = readPrefs();
  const notifying = notify && window.Notification?.permission === 'granted';
  const themeBtn = (value, label) =>
    `<button type="button" class="btn ${theme === value ? 'btn-primary' : 'btn-secondary'}" data-theme-set="${value}" aria-pressed="${theme === value}">${label}</button>`;

  container.innerHTML = `
    <div class="settings">
      <article class="card">
        <h3>Perfil</h3>
        <div class="field-group"><label for="setName">Nome</label><input id="setName" class="input" maxlength="30" /></div>
        <div class="field-group"><label for="setPhoto">Foto</label><input id="setPhoto" class="input" type="file" accept="image/*" /></div>
        ${photo ? '<button type="button" class="btn btn-secondary" data-remove-photo>Remover foto</button>' : ''}
      </article>
      <article class="card">
        <h3>Aparência</h3>
        <div class="finance-tabs">${themeBtn('dark', 'Escuro')}${themeBtn('light', 'Claro')}</div>
      </article>
      <article class="card">
        <h3>Timer</h3>
        <div class="field-group"><label for="setPomodoro">Pomodoro (minutos)</label><input id="setPomodoro" class="input" type="number" inputmode="numeric" min="1" max="240" data-timer-pref="pomodoroMin" value="${getTimerSeconds('pomodoro') / 60}" /></div>
        <div class="field-group"><label for="setCountdown">Regressivo (minutos)</label><input id="setCountdown" class="input" type="number" inputmode="numeric" min="1" max="240" data-timer-pref="countdownMin" value="${getTimerSeconds('countdown') / 60}" /></div>
        <button type="button" class="btn btn-secondary" data-sound aria-pressed="${sound}">Som ao terminar: ${sound ? 'ativado' : 'desativado'}</button>
      </article>
      <article class="card">
        <h3>Notificações</h3>
        <p class="muted">Aviso ao terminar o timer e um lembrete por dia ao abrir o app.</p>
        <button type="button" class="btn btn-secondary" data-notify aria-pressed="${notifying}">Notificações: ${notifying ? 'ativadas' : 'desativadas'}</button>
      </article>
      <article class="card">
        <h3>Backup</h3>
        <p class="muted">O arquivo inclui suas tarefas, finanças e foto. Guarde em local seguro.</p>
        <button type="button" class="btn btn-primary" data-export>Exportar backup (.json)</button>
        <button type="button" class="btn btn-secondary" data-export-csv>Exportar finanças (.csv)</button>
        <div class="field-group"><label for="setImport">Importar backup</label><input id="setImport" class="input" type="file" accept=".json,application/json" /></div>
      </article>
      ${categoryCard(data)}
      <article class="card">
        <h3>Ordem do Dashboard</h3>
        ${getDashboardOrder()
          .map((id, i, list) => `
            <div class="order-row">
              <span>${BLOCKS[id]}</span>
              <button type="button" class="btn btn-secondary" data-toggle-block="${id}">${getHiddenBlocks().includes(id) ? 'Mostrar' : 'Ocultar'}</button>
              <button type="button" class="icon-btn" data-move="${i}" data-step="-1" aria-label="Subir ${BLOCKS[id]}" ${i === 0 ? 'disabled' : ''}>↑</button>
              <button type="button" class="icon-btn" data-move="${i}" data-step="1" aria-label="Descer ${BLOCKS[id]}" ${i === list.length - 1 ? 'disabled' : ''}>↓</button>
            </div>`)
          .join('')}
      </article>
    </div>`;

  const rerender = () => {
    applyPrefs();
    renderSettingsView(container, { data, onRename, onMessage, onTimerChange, onCategoryRename });
  };
  const name = container.querySelector('#setName');
  name.value = data.profile.name;
  name.addEventListener('change', () => name.value.trim() && onRename(name.value.trim()));

  container.querySelector('#setPhoto').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (!savePrefs({ photo: await toAvatar(file) })) throw new Error('sem espaço');
      rerender();
    } catch {
      onMessage('Não foi possível usar essa imagem. Tente outra.');
    }
  });
  container.querySelector('[data-remove-photo]')?.addEventListener('click', () => {
    savePrefs({ photo: null });
    rerender();
  });
  container.querySelectorAll('[data-timer-pref]').forEach((input) =>
    input.addEventListener('change', () => {
      const min = Math.round(Number(input.value));
      if (!(min >= 1 && min <= 240)) return onMessage('Use um valor entre 1 e 240 minutos.');
      savePrefs({ [input.dataset.timerPref]: min });
      onTimerChange();
      onMessage('Duração salva');
    })
  );
  container.querySelector('[data-sound]').addEventListener('click', () => {
    savePrefs({ sound: !sound });
    playDoneSound(); // prévia ao ativar; fica em silêncio se desativado
    rerender();
  });
  container.querySelector('[data-notify]').addEventListener('click', async () => {
    if (notifying) {
      savePrefs({ notify: false });
      return rerender();
    }
    if (!notificationsSupported()) return onMessage('Sem suporte aqui. No iPhone, instale o app na Tela de Início.');
    if (await Notification.requestPermission() !== 'granted') {
      return onMessage('Permissão negada. Libere nas configurações do navegador.');
    }
    savePrefs({ notify: true });
    rerender();
    notifyTest();
  });
  container.querySelector('[data-export]').addEventListener('click', () => exportBackup(data));
  container.querySelector('[data-export-csv]').addEventListener('click', () => {
    if (!data.transactions.length) return onMessage('Nenhum lançamento para exportar.');
    exportFinanceCsv(data);
  });
  container.querySelector('#setImport').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      await importBackup(file);
    } catch {
      onMessage('Arquivo de backup inválido.');
    }
    e.target.value = '';
  });
  container.querySelectorAll('[data-toggle-block]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const id = btn.dataset.toggleBlock;
      const hidden = getHiddenBlocks();
      savePrefs({ hidden: hidden.includes(id) ? hidden.filter((x) => x !== id) : [...hidden, id] });
      rerender();
    })
  );
  container.querySelectorAll('.cats').forEach((box) => {
    const { group } = box.dataset;
    box.open = openGroup === group;
    box.addEventListener('toggle', () => {
      if (box.open) openGroup = group;
      else if (openGroup === group) openGroup = null;
    });
    const list = () => getCategories(group, data);
    const taken = (name) => list().some((c) => c.toLowerCase() === name.toLowerCase());
    box.querySelectorAll('[data-cat]').forEach((input) =>
      input.addEventListener('change', () => {
        const from = input.dataset.cat;
        const to = input.value.trim();
        if (!to || (taken(to) && to.toLowerCase() !== from.toLowerCase())) {
          input.value = from;
          return onMessage('Nome vazio ou já usado.');
        }
        saveCategories(group, list().map((c) => (c === from ? to : c)));
        data[GROUPS[group].key].forEach((item) => {
          if (item.category === from) item.category = to;
        });
        onCategoryRename(group, from, to);
      })
    );
    box.querySelectorAll('[data-remove-cat]').forEach((btn) =>
      btn.addEventListener('click', () => {
        saveCategories(group, list().filter((c) => c !== btn.dataset.removeCat));
        rerender();
      })
    );
    box.querySelector('[data-add-cat]').addEventListener('click', () => {
      const name = box.querySelector('[data-new-cat]').value.trim();
      if (!name || taken(name)) return onMessage('Nome vazio ou já usado.');
      saveCategories(group, [...list(), name]);
      rerender();
    });
  });
  container.querySelectorAll('[data-move]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const order = getDashboardOrder();
      const from = Number(btn.dataset.move);
      const to = from + Number(btn.dataset.step);
      [order[from], order[to]] = [order[to], order[from]];
      savePrefs({ order });
      rerender();
    })
  );
  container.querySelectorAll('[data-theme-set]').forEach((btn) =>
    btn.addEventListener('click', () => {
      savePrefs({ theme: btn.dataset.themeSet });
      rerender();
    })
  );
}

applyPrefs();
