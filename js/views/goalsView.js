import { formatDisplayDate } from '../domain/dateFormat.js';

// caminhos recolhidos nesta sessão (abertos por padrão)
const closed = new Set();
const deadlineText = (date) => (date ? `Prazo: ${formatDisplayDate(date)}` : 'Sem prazo');

export function renderGoalsView(container, { data, onAddGoal, onEditGoal, onSaveFolder, onDeleteFolder, onUpdateGoalProgress, onDeleteGoal }) {
  const goalCard = (g) => `<div class="event-item goal-card">
                    <div class="list-row">
                      <strong>${escapeHtml(g.title)}</strong>
                      <div class="goal-actions">
                        <button type="button" class="icon-btn" data-edit-goal="${escapeAttr(g.id)}" aria-label="Editar meta">✎</button>
                        <button type="button" class="icon-btn" data-delete-goal="${escapeAttr(g.id)}" aria-label="Excluir meta">✕</button>
                      </div>
                    </div>
                    <div class="muted">${escapeHtml(deadlineText(g.deadline))}</div>
                    <div class="goal-status">
                      <strong class="goal-percent" data-goal-label="${escapeAttr(g.id)}">${Number(g.progress || 0)}%</strong>
                      ${Number(g.progress) >= 100 ? '<span class="goal-done">Concluída ✓</span>' : ''}
                    </div>
                    <div class="progress-track"><div class="progress-fill" data-goal-fill="${escapeAttr(g.id)}" style="width:${Number(g.progress || 0)}%"></div></div>
                    <div class="goal-slider-row">
                      <button type="button" class="btn btn-secondary" data-goal-step="-10" data-goal-id="${escapeAttr(g.id)}" aria-label="Diminuir 10%" ${Number(g.progress || 0) <= 0 ? 'disabled' : ''}>−10%</button>
                      <input type="range" min="0" max="100" step="10" value="${Number(g.progress || 0)}" data-goal-range="${escapeAttr(g.id)}" aria-label="Progresso de ${escapeAttr(g.title)}" />
                      <button type="button" class="btn btn-secondary" data-goal-step="10" data-goal-id="${escapeAttr(g.id)}" aria-label="Aumentar 10%" ${Number(g.progress) >= 100 ? 'disabled' : ''}>+10%</button>
                    </div>
                  </div>`;

  const folderIds = new Set(data.goalFolders.map((f) => f.id));
  const loose = data.goals.filter((g) => !folderIds.has(g.folderId));
  const grid = (goals) => `<div class="goals-grid">${goals.map(goalCard).join('')}</div>`;

  const folderBlock = (f) => {
    const goals = data.goals.filter((g) => g.folderId === f.id);
    const done = goals.filter((g) => Number(g.progress) >= 100).length;
    const percent = goals.length
      ? Math.round(goals.reduce((acc, g) => acc + Number(g.progress || 0), 0) / goals.length)
      : 0;
    const id = escapeAttr(f.id);
    return `
      <details class="goal-folder" data-folder="${id}" ${closed.has(f.id) ? '' : 'open'}>
        <summary>
          <span class="goal-folder-head"><strong>📁 ${escapeHtml(f.name)}</strong><strong>${percent}%</strong></span>
          <span class="muted">${escapeHtml(deadlineText(f.deadline))} · ${done}/${goals.length} concluída(s)</span>
          <span class="progress-track"><span class="progress-fill" style="width:${percent}%"></span></span>
        </summary>
        <div class="goal-folder-actions">
          <button type="button" class="btn btn-primary" data-add-in="${id}">+ Meta</button>
          <button type="button" class="btn btn-secondary" data-edit-folder="${id}">Editar</button>
          <button type="button" class="btn btn-secondary" data-delete-folder="${id}">Excluir</button>
        </div>
        ${goals.length ? grid(goals) : '<p class="muted">Nenhuma meta neste caminho ainda.</p>'}
      </details>`;
  };

  container.innerHTML = `
    <article class="card">
      <div class="calendar-agenda-head mascot-heading">
        <img class="mascot-art mascot-thumb" src="./assets/mascote/mascote_10_trofeu.png" alt="" />
        <div class="mascot-heading-copy">
          <h3>Metas pessoais</h3>
          <p class="muted">${data.goals.length} meta(s) · ${data.goalFolders.length} caminho(s)</p>
        </div>
        <button type="button" class="btn btn-secondary" data-add-folder>+ Caminho</button>
        <button type="button" class="btn btn-primary" data-add-goal>+ Nova meta</button>
      </div>
      ${data.goalFolders.map(folderBlock).join('')}
      ${loose.length && data.goalFolders.length ? '<h4 class="task-section-title">Sem caminho</h4>' : ''}
      ${loose.length ? grid(loose) : ''}
      ${data.goals.length || data.goalFolders.length ? '' : '<p class="muted" style="margin-top:16px">Nenhuma meta cadastrada ainda.</p>'}
    </article>
  `;

  container.querySelector('[data-add-goal]')?.addEventListener('click', () => onAddGoal());
  container.querySelector('[data-add-folder]')?.addEventListener('click', () => onSaveFolder());
  const on = (attr, handler) => container.querySelectorAll(`[${attr}]`).forEach((el) =>
    el.addEventListener('click', () => handler(el.getAttribute(attr))));
  on('data-add-in', onAddGoal);
  on('data-edit-goal', onEditGoal);
  on('data-edit-folder', onSaveFolder);
  on('data-delete-folder', onDeleteFolder);
  container.querySelectorAll('[data-folder]').forEach((el) => {
    el.addEventListener('toggle', () => (el.open ? closed.delete(el.dataset.folder) : closed.add(el.dataset.folder)));
  });

  container.querySelectorAll('[data-goal-range]').forEach((input) => {
    const id = input.dataset.goalRange;
    const label = container.querySelector(`[data-goal-label="${id}"]`);
    const fill = container.querySelector(`[data-goal-fill="${id}"]`);
    input.addEventListener('input', () => {
      if (label) label.textContent = `${input.value}%`;
      if (fill) fill.style.width = `${input.value}%`;
    });
    input.addEventListener('change', () => {
      onUpdateGoalProgress(id, Number(input.value));
    });
  });

  // valores antigos (ex.: 37%) vão para a dezena seguinte ou anterior
  container.querySelectorAll('[data-goal-step]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const goal = data.goals.find((g) => String(g.id) === btn.dataset.goalId);
      if (!goal) return;
      const current = Number(goal.progress || 0);
      const next = Number(btn.dataset.goalStep) > 0
        ? Math.floor(current / 10) * 10 + 10
        : Math.ceil(current / 10) * 10 - 10;
      onUpdateGoalProgress(goal.id, next);
    });
  });

  container.querySelectorAll('[data-delete-goal]').forEach((btn) => {
    btn.addEventListener('click', () => onDeleteGoal(btn.dataset.deleteGoal));
  });
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function escapeAttr(value) {
  return escapeHtml(value).replaceAll("'", '&#39;');
}
