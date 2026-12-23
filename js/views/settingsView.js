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

export function renderSettingsView(container, { data, onRename, onMessage }) {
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
    </div>`;

  const rerender = () => {
    applyPrefs();
    renderSettingsView(container, { data, onRename, onMessage });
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
  container.querySelectorAll('[data-theme-set]').forEach((btn) =>
    btn.addEventListener('click', () => {
      savePrefs({ theme: btn.dataset.themeSet });
      rerender();
    })
  );
}

applyPrefs();
