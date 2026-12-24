// Notificações locais, sem servidor de push
import { migrateData, STORAGE_KEY } from '../data/storage.js';
import { toIsoDate } from './dateFormat.js';

const REMINDED = 'aprimora_reminded';

function enabled() {
  try {
    return window.Notification?.permission === 'granted'
      && JSON.parse(localStorage.getItem('aprimora_prefs'))?.notify === true;
  } catch { return false; }
}

async function show(title, body, tag, url = '/') {
  if (!enabled()) return false;
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (!registration) return false;
    await registration.showNotification(title, { body, tag, icon: '/icons/icon-192.png', data: { url } });
    return true;
  } catch (error) {
    console.error('Falha ao notificar', error);
    return false;
  }
}

export const notificationsSupported = () => 'Notification' in window && 'serviceWorker' in navigator;

export const notifyTimerDone = (activity) =>
  show('Tempo concluído', activity || 'Sessão de foco', 'timer', '/?action=timer');

export const notifyTest = () => show('Notificações ativadas', 'Avisos do Aprimora aparecem assim.', 'test');

// No máximo um lembrete por dia, ao abrir o app
async function remind() {
  const now = new Date();
  const today = toIsoDate(now);
  if (!enabled() || localStorage.getItem(REMINDED) === today) return;
  let data;
  try { data = migrateData(JSON.parse(localStorage.getItem(STORAGE_KEY))); }
  catch { return; }

  const tomorrow = toIsoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const time = now.toTimeString().slice(0, 5);
  const habits = data.habits.filter((h) => !h.completions?.[today]).length;
  const events = data.events.filter((e) => (e.date === today && (!e.time || e.time >= time)) || e.date === tomorrow).length;
  const parts = [
    habits && `${habits} hábito(s) pendente(s) hoje`,
    events && `${events} compromisso(s) até amanhã`,
  ].filter(Boolean);
  if (parts.length && await show('Lembrete do dia', parts.join(' · '), 'daily')) {
    localStorage.setItem(REMINDED, today);
  }
}

// só lembra depois do login e da sincronização
const root = document.documentElement;
const observer = new MutationObserver(run);
function run() {
  if (root.classList.contains('locked')) return;
  observer.disconnect();
  remind();
}
observer.observe(root, { attributes: true, attributeFilter: ['class'] });
run();
