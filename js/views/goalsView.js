import { formatDisplayDate } from '../domain/dateFormat.js';

export function renderGoalsView(container, { data, onAddGoal, onUpdateGoalProgress, onDeleteGoal }) {
  container.innerHTML = `
    <article class="card">
      <div class="calendar-agenda-head mascot-heading">
        <img class="mascot-art mascot-thumb" src="./assets/mascote/mascote_10_trofeu.png" alt="" />
        <div class="mascot-heading-copy">
          <h3>Metas pessoais</h3>
          <p class="muted">${data.goals.length} meta(s) cadastrada(s)</p>
        </div>
        <button type="button" class="btn btn-primary" data-add-goal>+ Nova meta</button>
      </div>

      ${data.goals.length
        ? `<div class="goals-grid">
            ${data.goals
              .map(
                (g) => `
                  <div class="event-item goal-card">
                    <div class="list-row">
                      <strong>${escapeHtml(g.title)}</strong>
                      <button type="button" class="icon-btn" data-delete-goal="${escapeAttr(g.id)}" aria-label="Excluir meta">✕</button>
                    </div>
                    <div class="muted">${escapeHtml(g.deadline ? `Prazo: ${formatDisplayDate(g.deadline)}` : 'Sem prazo')}</div>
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
                  </div>
                `
              )
              .join('')}
          </div>`
        : '<p class="muted" style="margin-top:16px">Nenhuma meta cadastrada ainda.</p>'}
    </article>
  `;

  container.querySelector('[data-add-goal]')?.addEventListener('click', onAddGoal);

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
