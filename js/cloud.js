import { doc, getDoc, setDoc } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { db } from './data/firebase.js';
import { authMessage, createAccount, login, loginWithGoogle, logout, resetPassword, watchSession } from './data/auth.js';
import { createEmptyData, migrateData, STORAGE_KEY } from './data/storage.js';

const OWNER = 'aprimora_owner';
const DIRTY = 'aprimora_dirty';
const LISTS = ['events', 'tasks', 'habits', 'goals', 'transactions', 'sessions'];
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
const readLocal = () => {
  try { return migrateData(JSON.parse(localStorage.getItem(STORAGE_KEY))); }
  catch { return createEmptyData(); }
};
const hasItems = (data) => LISTS.some((k) => data[k].length);
const userDoc = () => doc(db, 'users', uid);

async function push() {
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
  const changed = fingerprint(next) !== fingerprint(local);
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...next, activeTimer: local.activeTimer }));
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

function showLogin() {
  root.classList.add('locked');
  gate.innerHTML = `
    <form class="card gate-card">
      <h2>Aprimora</h2>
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
    unlock();
  } catch (e) {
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
