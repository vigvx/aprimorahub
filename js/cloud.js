import { doc, getDoc, setDoc } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { db } from './data/firebase.js';
import { authMessage, createAccount, login, loginWithGoogle, logout, resetPassword, watchSession } from './data/auth.js';
import { getStorageError, migrateData, readStoredData, saveData, STORAGE_KEY, writeStoredData } from './data/storage.js';

const OWNER = 'aprimora_owner';
const DIRTY = 'aprimora_dirty';
const LISTS = ['events', 'tasks', 'habits', 'goals', 'goalFolders', 'transactions', 'sessions', 'savingsBoxes'];
const root = document.documentElement;
const gate = document.getElementById('gate');

let uid = null;
let ready = false;
let synced = '';
let timer = null;

// Ordena as chaves (o Firestore não preserva a ordem) e ignora o timer, que é de cada aparelho
const sorted = (v) =>
  Array.isArray(v) ? v.map(sorted)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])]))
  : v;
const fingerprint = (data) => JSON.stringify(sorted({ ...data, activeTimer: null }));
const readLocal = readStoredData;
const hasItems = (data) => LISTS.some((k) => data[k].length);
const userDoc = () => doc(db, 'users', uid);

async function push() {
  if (getStorageError()) throw new Error('Armazenamento local indisponível');
  const data = readLocal();
  const print = fingerprint(data);
  await setDoc(userDoc(), JSON.parse(JSON.stringify({ ...data, activeTimer: null })));
  synced = print;
  if (fingerprint(readLocal()) === print) localStorage.removeItem(DIRTY);
}

window.addEventListener('aprimora:saved', () => {
  if (!ready || fingerprint(readLocal()) === synced) return;
  localStorage.setItem(DIRTY, '1');
  clearTimeout(timer);
  timer = setTimeout(() => push().catch((e) => console.error('Falha ao sincronizar', e)), 800);
});

function clearDevice() {
  ready = false;
  [STORAGE_KEY, OWNER, DIRTY, 'aprimora_prefs', 'aprimora_hide_balance'].forEach((k) => localStorage.removeItem(k));
}

// Une dados criados antes do login com os da nuvem, sem duplicar ids
function merge(cloud, local) {
  const out = { ...cloud };
  LISTS.forEach((k) => {
    const ids = new Set(cloud[k].map((item) => item.id));
    out[k] = [...cloud[k], ...local[k].filter((item) => !ids.has(item.id))];
  });
  return out;
}

async function sync() {
  if (getStorageError()) throw new Error('Armazenamento local indisponível');
  readLocal();
  const owner = localStorage.getItem(OWNER);
  if (owner && owner !== uid) {
    // cache de outra conta: apaga e recarrega para tirá-lo também da memória
    clearDevice();
    window.location.reload();
    return new Promise(() => {});
  }
  const mine = localStorage.getItem(OWNER) === uid;
  if (mine && localStorage.getItem(DIRTY)) return push();

  const local = readLocal();
  const snap = await getDoc(userDoc());
  let next = local;
  if (snap.exists()) {
    const cloud = migrateData(snap.data());
    next = !mine && hasItems(local) ? merge(cloud, local) : cloud;
  }
  else next = { ...local, profile: { name: '' } };
  const changed = fingerprint(next) !== fingerprint(local);
  writeStoredData({ ...next, activeTimer: local.activeTimer });
  localStorage.setItem(OWNER, uid);
  synced = snap.exists() ? fingerprint(migrateData(snap.data())) : '';
  if (fingerprint(next) !== synced) await push();
  // o app guarda os dados em memória: recarrega para mostrar o que veio da nuvem
  if (changed) {
    window.location.reload();
    return new Promise(() => {});
  }
}

function unlock() {
  ready = true;
  root.classList.remove('locked');
}

// Só resolve ao recarregar: o app continua bloqueado até a pessoa confirmar o nome
function askName(user) {
  gate.innerHTML = `
    <form class="card gate-card">
      <h2>Como você quer ser chamado?</h2>
      <input class="input" name="nickname" maxlength="30" autocomplete="given-name" aria-label="Seu nome" required />
      <button class="btn btn-primary">Continuar</button>
    </form>`;
  const form = gate.querySelector('form');
  const input = form.elements.nickname;
  input.value = String(user.displayName || '').trim().split(/\s+/)[0].slice(0, 30);
  input.focus();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = input.value.trim();
    if (!name) return input.focus();
    form.querySelector('button').disabled = true;
    saveData({ ...readLocal(), profile: { name } });
    localStorage.setItem(DIRTY, '1');
    // sem resposta, o envio é refeito no próximo acesso
    await Promise.race([
      push().catch((error) => console.error('Falha ao salvar o nome', error)),
      new Promise((done) => setTimeout(done, 4000)),
    ]);
    window.location.reload();
  });
}

function showLogin() {
  root.classList.add('locked');
  gate.innerHTML = `
    <form class="card gate-card login-card">
      <div class="login-brand">
        <span class="login-koda">
          <img src="./assets/mascote/mascote_login.png" alt="" />
          <img class="koda-open" src="./assets/mascote/mascote_saudacao.webp" alt="" />
        </span>
        <h2>Aprimora</h2>
      </div>
      <p class="login-intro">Seu espaço para organizar a rotina e manter o foco.</p>
      <input class="input" name="email" type="email" autocomplete="email" placeholder="E-mail" aria-label="E-mail" required />
      <input class="input" name="password" type="password" autocomplete="current-password" placeholder="Senha" aria-label="Senha" minlength="6" />
      <button class="btn btn-primary" value="login">Entrar</button>
      <button class="btn btn-secondary" value="create">Criar conta</button>
      <button class="btn btn-secondary" type="button" data-google>Entrar com Google</button>
      <button class="gate-link" value="reset">Esqueci a senha</button>
      <p class="muted" role="alert"></p>
    </form>`;
  const form = gate.querySelector('form');
  const message = gate.querySelector('[role="alert"]');
  const run = async (action, success = '') => {
    message.textContent = 'Aguarde…';
    try { await action(); message.textContent = success; }
    catch (e) { message.textContent = authMessage(e); }
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const action = e.submitter?.value || 'login';
    const email = form.elements.email.value;
    const password = form.elements.password.value;
    if (action === 'reset') return run(() => resetPassword(email), 'Se houver uma conta, enviamos o link por e-mail.');
    run(() => (action === 'create' ? createAccount : login)(email, password));
  });
  gate.querySelector('[data-google]').addEventListener('click', () => run(loginWithGoogle));
}

async function handleLogout() {
  clearTimeout(timer);
  if (localStorage.getItem(DIRTY)) {
    const sent = await Promise.race([
      push().then(() => true, () => false),
      new Promise((done) => setTimeout(() => done(false), 5000)),
    ]);
    if (!sent && !window.confirm('Há alterações não enviadas à nuvem, que serão perdidas. Sair mesmo?')) return;
  }
  clearDevice();
  await logout();
  window.location.reload();
}

[['#sidebarNav', 'nav-btn'], ['.topbar-actions', 'btn btn-secondary logout-mobile']].forEach(([target, style]) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = style;
  btn.textContent = 'Sair';
  btn.addEventListener('click', handleLogout);
  document.querySelector(target)?.append(btn);
});

watchSession(async (user) => {
  if (getStorageError()) return;
  if (!user) {
    ready = false;
    // saiu por outra aba ou a sessão expirou
    if (localStorage.getItem(OWNER) && !localStorage.getItem(DIRTY)) {
      clearDevice();
      return window.location.reload();
    }
    return showLogin();
  }
  uid = user.uid;
  gate.textContent = 'Sincronizando…';
  try {
    await sync();
    if (navigator.onLine && !readLocal().profile.name) return askName(user);
    unlock();
  } catch (e) {
    if (getStorageError()) return;
    console.error(e);
    // sem conexão: usa o cache apenas se ele for deste usuário
    if (localStorage.getItem(OWNER) === uid) unlock();
    else gate.textContent = 'Não foi possível sincronizar. Verifique a conexão e recarregue.';
  }
});

// ao voltar para o app, busca o que mudou em outro aparelho
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && ready && !document.querySelector('.modal-backdrop')) {
    sync().catch((e) => console.error(e));
  }
});
