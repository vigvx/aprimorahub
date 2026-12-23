import { formatDisplayDate } from '../domain/dateFormat.js';

export function renderGoalsView(container, { data, onAddGoal, onUpdateGoalProgress, onDeleteGoal }) {
  container.innerHTML = `
    <article class="card">
      <div class="calendar-agenda-head">
        <div>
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
                    <div class="goal-slider-row">
                      <input type="range" min="0" max="100" value="${Number(g.progress || 0)}" data-goal-range="${escapeAttr(g.id)}" />
                      <strong data-goal-label="${escapeAttr(g.id)}">${Number(g.progress || 0)}%</strong>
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
    input.addEventListener('input', () => {
      if (label) label.textContent = `${input.value}%`;
    });
    input.addEventListener('change', () => {
      onUpdateGoalProgress(id, Number(input.value));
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