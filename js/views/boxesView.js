// Caixinhas: reservas separadas do saldo livre, sem criar lançamentos
import { toIsoDate } from '../domain/dateFormat.js';

const HUES = [['Azul', 217], ['Verde', 142], ['Vermelho', 0], ['Laranja', 25], ['Roxo', 270], ['Rosa', 330], ['Ciano', 188], ['Âmbar', 43]];
const NEUTRALS = ['#ffffff', '#eeeeee', '#dddddd', '#cccccc', '#bbbbbb', '#aaaaaa', '#999999', '#888888', '#777777'];
const SHADES = [41, 46, 51, 56, 61, 66, 71, 76, 81]; // luminosidade: nenhum tom perto do preto
const ICONS = ['💰', '🛟', '✈️', '🏠', '🚗', '🎓', '💻', '🎁'];

function hex(hue, light) {
  const l = light / 100;
  const f = (n) => {
    const k = (n + hue / 30) % 12;
    const c = l - 0.75 * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

const tooDark = (color) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 60;
};
function isNeutralBox(color) {
  const match = /^#([0-9a-f]{6})$/i.exec(String(color));
  if (!match) return false;
  const rgb = [0, 2, 4].map((i) => parseInt(match[1].slice(i, i + 2), 16));
  return Math.max(...rgb) - Math.min(...rgb) <= 12;
}

function boxInk(color) {
  const hexColor = /^#([0-9a-f]{6})$/i.exec(String(color));
  if (!hexColor) return '#ffffff';
  const rgb = [0, 2, 4].map((i) => {
    const c = parseInt(hexColor[1].slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  return luminance > 0.179 ? '#000000' : '#ffffff';
}

const cents = (value) => Math.round(Number(String(value ?? 0).replace(',', '.')) * 100);
export const money = (value) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
const esc = (v) => String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

// Lançamentos até hoje menos o que está guardado
export function freeBalance(data) {
  const today = toIsoDate();
  const total = data.transactions
    .filter((t) => String(t.date) <= today)
    .reduce((acc, t) => {
      const value = typeof t.amountCents === 'number' ? t.amountCents : cents(t.amount);
      return acc + (t.type === 'expense' ? -value : value);
    }, 0);
  return (total - data.savingsBoxes.reduce((acc, b) => acc + cents(b.currentAmount), 0)) / 100;
}

export function openBoxEditor(box = {}) {
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop is-open';
    backdrop.innerHTML = `
      <form class="modal-card box-form" role="dialog" aria-modal="true" aria-label="Caixinha" novalidate>
        <h2>${box.id ? 'Editar' : 'Nova'} caixinha</h2>
        <label class="field-group">Nome<input class="input" name="name" maxlength="40" placeholder="Ex.: Viagem" /></label>
        <label class="field-group">Descrição (opcional)<input class="input" name="description" maxlength="120" /></label>
        <label class="field-group">Meta em R$ (opcional)<input class="input" name="target" type="number" min="0" step="0.01" inputmode="decimal" /></label>
        <div class="box-options" data-icons>${ICONS.map((i) => `<button type="button" class="box-option" data-icon="${i}">${i}</button>`).join('')}</div>
        <div class="box-options">${HUES.map(([name, hue]) => `<button type="button" class="box-swatch" data-hue="${hue}" style="background:${hex(hue, 61)}" aria-label="${name}"></button>`).join('')}<button type="button" class="box-swatch" data-neutral style="background:#ffffff" aria-label="Branco e cinza"></button></div>
        <div class="box-options" data-shades></div>
        <label class="box-custom">Cor personalizada <input type="color" /></label>
        <p class="modal-error" role="alert"></p>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close>Cancelar</button>
          <button class="btn btn-primary">Salvar</button>
        </div>
      </form>`;
    const form = backdrop.querySelector('form');
    const { name, description, target } = form.elements;
    const custom = form.querySelector('[type="color"]');
    let color = box.color || hex(217, 61);
    let icon = box.icon || ICONS[0];
    name.value = box.name || '';
    description.value = box.description || '';
    target.value = box.targetAmount || '';

    const mark = () => {
      custom.value = color;
      form.querySelectorAll('[data-icon]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.icon === icon));
      form.querySelectorAll('[data-color]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.color === color));
    };
    const shades = (hue) => {
      const colors = hue === null ? NEUTRALS : SHADES.map((light) => hex(hue, light));
      form.querySelector('[data-shades]').innerHTML = colors.map((shade, i) =>
        `<button type="button" class="box-swatch" data-color="${shade}" style="background:${shade}" aria-label="Tom ${i + 1}"></button>`).join('');
    };
    const close = (result) => {
      backdrop.remove();
      resolve(result);
    };
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close(null);
    });

    form.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      if ('neutral' in btn.dataset) { shades(null); color = '#ffffff'; }
      if (btn.dataset.hue) { shades(Number(btn.dataset.hue)); color = hex(Number(btn.dataset.hue), 61); }
      if (btn.dataset.color) color = btn.dataset.color;
      if (btn.dataset.icon) icon = btn.dataset.icon;
      if ('close' in btn.dataset) return close(null);
      mark();
    });
    custom.addEventListener('input', () => { color = custom.value; mark(); });
    backdrop.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(null); });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const error = form.querySelector('.modal-error');
      if (!name.value.trim()) error.textContent = 'Informe um nome.';
      else if (tooDark(color)) error.textContent = 'Essa cor é escura demais para o fundo. Escolha outra.';
      else close({ name: name.value.trim(), description: description.value.trim(), icon, color, targetAmount: Math.max(0, cents(target.value) / 100) });
    });

    document.body.append(backdrop);
    shades(NEUTRALS.includes(color.toLowerCase()) ? null : 217);
    mark();
    if (matchMedia('(pointer: coarse)').matches) {
      form.tabIndex = -1;
      form.focus({ preventScroll: true });
    } else name.focus();
  });
}

export function openMoveModal(box, type = 'deposit', available = 0) {
  return new Promise((resolve) => {
    const isDeposit = type === 'deposit';
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop is-open';
    backdrop.innerHTML = `
      <form class="modal-card box-form" role="dialog" aria-modal="true" aria-label="${isDeposit ? 'Guardar' : 'Resgatar'}" novalidate>
        <h2>${isDeposit ? 'Guardar em' : 'Resgatar de'} ${esc(box.name)}</h2>
        <p class="muted">Disponível: <strong>${money(available)}</strong></p>
        <label class="field-group">Valor em R$
          <input class="input" name="amount" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="0,00" />
        </label>
        <div class="box-quick" role="group" aria-label="Atalhos de valor">
          <button type="button" class="btn btn-secondary" data-quick="50">+ R$ 50</button>
          <button type="button" class="btn btn-secondary" data-quick="100">+ R$ 100</button>
          <button type="button" class="btn btn-secondary" data-quick="all">Tudo</button>
        </div>
        <p class="modal-error" role="alert"></p>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close>Cancelar</button>
          <button class="btn btn-primary">${isDeposit ? 'Guardar' : 'Resgatar'}</button>
        </div>
      </form>`;

    const form = backdrop.querySelector('form');
    const { amount } = form.elements;
    const error = form.querySelector('.modal-error');
    const close = (result) => {
      backdrop.remove();
      resolve(result);
    };
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close(null);
    });

    const limit = Math.max(0, cents(available));
    const quickButtons = [...form.querySelectorAll('[data-quick]')];
    const updateQuick = () => {
      const current = Math.max(0, cents(amount.value) || 0);
      quickButtons.forEach((btn) => {
        const increment = Number(btn.dataset.quick) * 100;
        btn.disabled = btn.dataset.quick === 'all' ? limit <= 0 : current + increment > limit;
      });
    };
    amount.addEventListener('input', () => { error.textContent = ''; updateQuick(); });
    form.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) return close(null);
      const quick = e.target.closest('[data-quick]');
      if (!quick || quick.disabled) return;
      const current = Math.max(0, cents(amount.value) || 0);
      const next = quick.dataset.quick === 'all' ? limit : current + Number(quick.dataset.quick) * 100;
      amount.value = (next / 100).toFixed(2);
      error.textContent = '';
      updateQuick();
    });
    updateQuick();
    backdrop.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close(null);
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const value = cents(amount.value);
      if (!(value > 0)) {
        error.textContent = 'Informe um valor maior que zero.';
        return;
      }
      if (value > cents(available)) {
        error.textContent = 'Valor maior que o disponível.';
        return;
      }
      close(value / 100);
    });

    document.body.append(backdrop);
    if (matchMedia('(pointer: coarse)').matches) {
      form.tabIndex = -1;
      form.focus({ preventScroll: true });
    } else amount.focus();
  });
}

export function openDeleteBoxModal(box) {
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop is-open';
    backdrop.innerHTML = `
      <div class="modal-card box-form" role="dialog" aria-modal="true" aria-label="Excluir caixinha">
        <h2>Excluir caixinha</h2>
        <p class="muted">Excluir <strong>${esc(box.name)}</strong>? ${money(box.currentAmount)} volta para o saldo livre.</p>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close>Cancelar</button>
          <button type="button" class="btn btn-primary" data-confirm>Excluir</button>
        </div>
      </div>`;

    const close = (result) => {
      backdrop.remove();
      resolve(result);
    };

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close(false);
      else if (e.target.closest('[data-close]')) close(false);
      else if (e.target.closest('[data-confirm]')) close(true);
    });
    backdrop.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close(false);
    });

    document.body.append(backdrop);
    backdrop.querySelector('[data-confirm]')?.focus();
  });
}

export function renderBoxesView(container, { data, onAdd, onEdit, onDelete, onMove }) {
  const saved = data.savingsBoxes.reduce((acc, b) => acc + cents(b.currentAmount), 0) / 100;
  container.innerHTML = `
    <article class="card box-summary">
      <div><span class="muted">Saldo livre</span><strong>${money(freeBalance(data))}</strong></div>
      <div><span class="muted">Total guardado</span><strong>${money(saved)}</strong></div>
      <button type="button" class="btn btn-primary" data-box-add>+ Nova caixinha</button>
    </article>
    <div class="box-grid">
      ${data.savingsBoxes.map((b) => {
        const percent = b.targetAmount ? Math.min(100, Math.floor((cents(b.currentAmount) / cents(b.targetAmount)) * 100)) : 0;
        return `
        <article class="card box-card ${isNeutralBox(b.color) ? 'is-neutral' : ''}" data-box="${esc(b.id)}" style="--box:${esc(b.color)};--box-ink:${boxInk(b.color)}">
          <div class="box-head"><span class="box-icon">${esc(b.icon)}</span><strong>${esc(b.name)}</strong></div>${b.description ? `<p class="muted">${esc(b.description)}</p>` : ''}
          <strong class="box-value">${money(b.currentAmount)}</strong>${b.targetAmount ? `<div class="progress-track"><div class="progress-fill" style="width:${percent}%"></div></div><span class="muted">${percent}% de ${money(b.targetAmount)}</span>` : ''}
          <div class="box-actions">
            <button type="button" class="btn btn-primary" data-act="deposit">Guardar</button>
            <button type="button" class="btn btn-secondary" data-act="withdraw">Resgatar</button>
            <button type="button" class="btn btn-secondary" data-act="edit">Editar</button>
            <button type="button" class="btn btn-secondary" data-act="delete">Excluir</button>
          </div>
        </article>`;
      }).join('') || '<div class="mascot-empty"><img class="mascot-art" src="./assets/mascote/mascote_04_cofrinho.png" alt="" /><p class="muted">Nenhuma caixinha criada ainda.</p></div>'}
    </div>`;

  container.onclick = (e) => {
    if (e.target.closest('[data-box-add]')) {
      onAdd?.();
      return;
    }
    const btn = e.target.closest('[data-box] [data-act]');
    if (!btn) return;
    const card = btn.closest('[data-box]');
    const id = card?.dataset.box;
    const act = btn.dataset.act;
    if (!id) return;

    if (act === 'edit') onEdit?.(id);
    else if (act === 'delete') onDelete?.(id);
    else if (act === 'deposit' || act === 'withdraw') onMove?.(id, act);
  };
}
