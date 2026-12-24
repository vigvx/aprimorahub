// Repetição de tarefas e lançamentos. O id de cada ocorrência vem da série e da data,
// então dois aparelhos geram o mesmo id e não duplicam.
import { parseIsoDate, toIsoDate } from './dateFormat.js';

const TYPES = { 'Não repetir': 'none', 'Diária': 'daily', 'Semanal': 'weekly', 'Mensal': 'monthly' };

export const REPEAT_FIELD = {
  name: 'repeat', label: 'Repetição', type: 'select', value: 'Não repetir', options: Object.keys(TYPES),
};

export const repeats = (item) => ['daily', 'weekly', 'monthly'].includes(item.recurrence);

export function recurrenceProps(label, id, date) {
  const recurrence = TYPES[label] || 'none';
  return recurrence === 'none' ? {} : { recurrence, seriesId: id, seriesStart: date, until: date };
}

// Calcula sempre a partir do início: dia 31 vira 28 em fevereiro e volta a 31 em março
function occurrence(start, recurrence, index) {
  const date = parseIsoDate(start);
  if (recurrence === 'monthly') {
    const last = new Date(date.getFullYear(), date.getMonth() + index + 1, 0).getDate();
    return toIsoDate(new Date(date.getFullYear(), date.getMonth() + index, Math.min(date.getDate(), last)));
  }
  date.setDate(date.getDate() + index * (recurrence === 'weekly' ? 7 : 1));
  return toIsoDate(date);
}

// Ao concluir: cria a próxima tarefa depois de hoje (sem acumular dias atrasados)
export function scheduleNextTask(data, task) {
  if (!repeats(task)) return;
  const after = task.date > toIsoDate() ? task.date : toIsoDate();
  let index = 1;
  let date = occurrence(task.seriesStart, task.recurrence, index);
  while (date <= after && index < 5000) date = occurrence(task.seriesStart, task.recurrence, ++index);
  const id = `${task.seriesId}_${date}`;
  if (!data.tasks.some((t) => t.id === id)) {
    data.tasks.push({ ...task, id, date, done: false, completedAt: null });
  }
}

// Gera os lançamentos vencidos até hoje. "until" impede que um item excluído volte
export function generateTransactions(data) {
  const series = new Map();
  data.transactions.filter(repeats).forEach((t) => {
    series.set(t.seriesId, [...(series.get(t.seriesId) || []), t]);
  });
  const today = toIsoDate();
  let created = 0;
  series.forEach((items) => {
    const latest = items.reduce((a, b) => (a.date > b.date ? a : b));
    const until = items.map((t) => t.until || t.date).sort().pop();
    const added = [];
    for (let i = 1; i < 5000; i += 1) {
      const date = occurrence(latest.seriesStart, latest.recurrence, i);
      if (date > today) break;
      if (date > until) added.push({ ...latest, id: `${latest.seriesId}_${date}`, date });
    }
    if (!added.length) return;
    const newUntil = added.at(-1).date;
    [...items, ...added].forEach((t) => { t.until = newUntil; });
    data.transactions.push(...added);
    created += added.length;
  });
  return created;
}
