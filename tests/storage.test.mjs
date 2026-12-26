import test from 'node:test';
import assert from 'node:assert/strict';

let sequence = 0;
async function setup(initial = null, { readFails = false, writeFails = false } = {}) {
  const values = new Map();
  const events = [];
  const key = 'aprimora_data_v2';
  if (initial !== null) values.set(key, initial);
  globalThis.localStorage = {
    getItem(k) {
      if (readFails) throw new Error('leitura indisponível');
      return values.get(k) ?? null;
    },
    setItem(k, v) {
      if (writeFails) throw new Error('espaço indisponível');
      values.set(k, String(v));
    },
  };
  globalThis.window = new EventTarget();
  for (const name of ['aprimora:saved', 'aprimora:storage-error']) {
    window.addEventListener(name, (event) => events.push(event));
  }
  const storage = await import('../js/data/storage.js?test=' + ++sequence);
  return { storage, values, events, key };
}

test('armazenamento ausente retorna dados vazios sem gravar', async () => {
  const { storage, values, events } = await setup();
  assert.deepEqual(storage.loadData().tasks, []);
  assert.equal(values.size, 0);
  assert.equal(events.length, 0);
});

test('leitura de dados antigos não altera o original', async () => {
  const raw = JSON.stringify({ profile: { name: 'Ana' }, tasks: [{ id: 't' }] });
  const { storage, values, key } = await setup(raw);
  const data = storage.loadData();
  assert.equal(data.profile.name, 'Ana');
  assert.equal(data.tasks.length, 1);
  assert.deepEqual(data.goalFolders, []);
  assert.equal(values.get(key), raw);
});

test('identificadores ausentes são normalizados uma vez e permanecem estáveis', async () => {
  const { storage, values, key } = await setup(JSON.stringify({ habits: [{ title: 'Leitura' }], savingsBoxes: [{ name: 'Reserva' }] }));
  const first = storage.loadData();
  const second = storage.loadData();
  assert.ok(first.habits[0].id);
  assert.equal(first.habits[0].id, second.habits[0].id);
  assert.equal(first.savingsBoxes[0].id, second.savingsBoxes[0].id);
  assert.equal(JSON.parse(values.get(key)).habits[0].id, first.habits[0].id);
});

test('falha ao normalizar identificadores preserva o registro legado', async () => {
  const raw = JSON.stringify({ habits: [{ title: 'Leitura' }] });
  const { storage, values, key } = await setup(raw, { writeFails: true });
  storage.loadData();
  assert.equal(storage.getStorageError().kind, 'write');
  assert.equal(values.get(key), raw);
});

test('JSON inválido bloqueia gravações e preserva o original', async () => {
  const { storage, values, events, key } = await setup('{incompleto');
  storage.loadData();
  assert.equal(storage.getStorageError().kind, 'invalid');
  assert.throws(() => storage.saveData(storage.createEmptyData()));
  assert.equal(values.get(key), '{incompleto');
  assert.equal(events.filter(e => e.type === 'aprimora:storage-error').length, 1);
  assert.equal(events.filter(e => e.type === 'aprimora:saved').length, 0);
});

test('estrutura inválida não é substituída por dados vazios', async () => {
  const raw = JSON.stringify({ tasks: 'inválido' });
  const { storage, values, key } = await setup(raw);
  storage.loadData();
  assert.equal(storage.getStorageError().kind, 'invalid');
  assert.throws(() => storage.saveData(storage.createEmptyData()));
  assert.equal(values.get(key), raw);
});

test('falha de leitura impede gravação', async () => {
  const { storage, values } = await setup('original', { readFails: true });
  storage.loadData();
  assert.equal(storage.getStorageError().kind, 'read');
  assert.throws(() => storage.saveData(storage.createEmptyData()));
  assert.equal([...values.values()][0], 'original');
});

test('falha de gravação não altera o conteúdo existente nem sinaliza sucesso', async () => {
  const raw = JSON.stringify({ tasks: [{ id: 't' }] });
  const { storage, values, events, key } = await setup(raw, { writeFails: true });
  const data = storage.loadData();
  data.tasks.push({ id: 't2' });
  assert.throws(() => storage.saveData(data));
  assert.equal(storage.getStorageError().kind, 'write');
  assert.equal(values.get(key), raw);
  assert.equal(events.some(e => e.type === 'aprimora:saved'), false);
});

test('alteração inválida em outra aba não é sobrescrita', async () => {
  const { storage, values, key } = await setup('{}');
  const data = storage.loadData();
  values.set(key, '{outra-aba');
  assert.throws(() => storage.saveData(data));
  assert.equal(values.get(key), '{outra-aba');
});

test('gravação válida emite sucesso e preserva histórico e campos adicionais', async () => {
  const { storage, values, events, key } = await setup();
  const data = storage.createEmptyData();
  data.habits.push({ id: 'h', title: 'Leitura', completions: {}, frequency: 'weekly' });
  data.savingsBoxes.push({ id: 'b', name: 'Reserva',
    history: Array.from({ length: 105 }, (_, i) => ({ date: '2026-01-01', amount: i })) });
  data.extra = { value: 1 };
  storage.saveData(data);
  const saved = JSON.parse(values.get(key));
  assert.equal(saved.savingsBoxes[0].history.length, 105);
  assert.equal(saved.habits[0].frequency, 'weekly');
  assert.deepEqual(saved.extra, { value: 1 });
  assert.equal(events.filter(e => e.type === 'aprimora:saved').length, 1);
});
