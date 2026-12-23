import { saveData } from '../data/storage.js';

// Preferências deste aparelho (foto e tema), separadas dos dados do app
const KEY = 'aprimora_prefs';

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

function exportBackup(data) {
  const json = JSON.stringify({ app: 'aprimora', data, prefs: readPrefs() }, null, 2);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  link.download = `aprimora-backup-${new Date().toLocaleDateString('sv-SE')}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

async function importBackup(file) {
  const backup = JSON.parse(await file.text());
  if (backup?.app !== 'aprimora' || !LISTS.every((k) => Array.isArray(backup.data?.[k]))) {
    throw new Error('formato inválido');
  }
  if (!window.confirm('Isso substitui todos os dados deste aparelho. Continuar?')) return;
  saveData(backup.data);
  const prefs = backup.prefs || {};
  savePrefs({
    theme: prefs.theme === 'light' ? 'light' : 'dark',
    photo: String(prefs.photo || '').startsWith('data:image/') ? prefs.photo : null,
    order: Array.isArray(prefs.order) ? prefs.order : [],
    pomodoroMin: Number(prefs.pomodoroMin) || 25,
    countdownMin: Number(prefs.countdownMin) || 15,
  });
  window.location.reload();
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

export function renderSettingsView(container, { data, onRename, onMessage, onTimerChange }) {
  const { theme = 'dark', photo } = readPrefs();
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
      </article>
      <article class="card">
        <h3>Backup</h3>
        <p class="muted">O arquivo inclui suas tarefas, finanças e foto. Guarde em local seguro.</p>
        <button type="button" class="btn btn-primary" data-export>Exportar dados</button>
        <div class="field-group"><label for="setImport">Importar backup</label><input id="setImport" class="input" type="file" accept=".json,application/json" /></div>
      </article>
      <article class="card">
        <h3>Ordem do Dashboard</h3>
        ${getDashboardOrder()
          .map((id, i, list) => `
            <div class="order-row">
              <span>${BLOCKS[id]}</span>
              <button type="button" class="icon-btn" data-move="${i}" data-step="-1" aria-label="Subir ${BLOCKS[id]}" ${i === 0 ? 'disabled' : ''}>↑</button>
              <button type="button" class="icon-btn" data-move="${i}" data-step="1" aria-label="Descer ${BLOCKS[id]}" ${i === list.length - 1 ? 'disabled' : ''}>↓</button>
            </div>`)
          .join('')}
      </article>
    </div>`;

  const rerender = () => {
    applyPrefs();
    renderSettingsView(container, { data, onRename, onMessage, onTimerChange });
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
  container.querySelector('[data-export]').addEventListener('click', () => exportBackup(data));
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
