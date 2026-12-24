import { formatDisplayDate } from '../domain/dateFormat.js';

export function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${String(h).padStart(2, '0')}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function getTimerDisplaySeconds(timerState) {
  if (!timerState) return 0;
  const liveDelta =
    timerState.running && timerState.startedAtMs
      ? Math.max(0, Math.floor((Date.now() - timerState.startedAtMs) / 1000))
      : 0;
  const totalElapsed = Number(timerState.elapsedSeconds || 0) + liveDelta;

  if (timerState.mode === 'stopwatch') {
    return totalElapsed;
  }
  return Math.max(0, Number(timerState.targetSeconds || 0) - totalElapsed);
}

export function renderTimerView(
  container,
  { data, timerState, onTimerAction, onLogManualSession }
) {
  const displaySeconds = getTimerDisplaySeconds(timerState);
  const recentSessions = data.sessions.slice().reverse().slice(0, 8);
  const todayCount = data.sessions.filter(
    (s) => s.category === 'Estudos' || s.category === 'Trabalho'
  ).length;
  const cycleFilled = todayCount % 4;

  const modeLabels = {
    pomodoro: 'Pomodoro · Foco',
    countdown: 'Regressivo',
    stopwatch: 'Cronômetro livre',
  };

  container.innerHTML = `
    <div class="calendar-layout">
      <article class="card timer-card">
        <div class="timer-modes">
          <button type="button" class="btn ${timerState.mode === 'pomodoro' ? 'btn-primary' : 'btn-secondary'}" data-timer-mode="pomodoro">Pomodoro</button>
          <button type="button" class="btn ${timerState.mode === 'countdown' ? 'btn-primary' : 'btn-secondary'}" data-timer-mode="countdown">Regressivo</button>
          <button type="button" class="btn ${timerState.mode === 'stopwatch' ? 'btn-primary' : 'btn-secondary'}" data-timer-mode="stopwatch">Cronômetro</button>
        </div>

        <div class="timer-display-wrap">
          <span class="timer-mode-tag">${modeLabels[timerState.mode] || 'Foco'}</span>
          <div class="timer-display" id="timerDisplay">${formatClock(displaySeconds)}</div>
          <div class="pomodoro-dots" title="${cycleFilled}/4 ciclos concluídos hoje">
            ${[0, 1, 2, 3]
              .map((idx) => `<span class="pomo-dot ${idx < cycleFilled ? 'is-filled' : ''}"></span>`)
              .join('')}
          </div>
        </div>

        <div class="timer-fields">
          <div class="field-group">
            <label for="timerActivity">Atividade</label>
            <input id="timerActivity" class="input" type="text" value="${escapeAttr(timerState.activity)}" placeholder="Ex.: Revisar POO em Java" />
          </div>
          <div class="field-group">
            <label for="timerCategory">Categoria</label>
            <select id="timerCategory" class="input">
              ${['Estudos', 'Treino', 'Trabalho', 'Outros']
                .map((cat) => `<option value="${cat}" ${timerState.category === cat ? 'selected' : ''}>${cat}</option>`)
                .join('')}
            </select>
          </div>
          ${timerState.mode !== 'stopwatch'
            ? `<div class="field-group">
                <label for="timerMinutes">Minutos</label>
                <input id="timerMinutes" class="input" type="number" min="1" max="240" value="${Math.max(1, Math.round(timerState.targetSeconds / 60))}" />
              </div>`
            : ''}
        </div>

        <div class="timer-controls">
          <button type="button" class="btn btn-primary" data-timer-action="${timerState.running ? 'pause' : 'start'}">
            ${timerState.running ? 'Pausar' : timerState.elapsedSeconds > 0 ? 'Continuar' : 'Iniciar foco'}
          </button>
          <button type="button" class="btn btn-secondary" data-timer-action="reset">Reiniciar</button>
          <button type="button" class="btn btn-secondary" data-timer-action="finish">Salvar sessão</button>
        </div>
      </article>

      <article class="card">
        <div class="calendar-agenda-head mascot-heading">
          <img class="mascot-art mascot-thumb" src="./assets/mascote/mascote_02_foco_fones.png" alt="" />
          <div class="mascot-heading-copy">
            <h3>Sessões registradas</h3>
            <p class="muted">${data.sessions.length} sessão(ões)</p>
          </div>
          <button type="button" class="btn btn-secondary" data-manual-session>+ Manual</button>
        </div>
        ${recentSessions.length
          ? `<ul class="event-list">
              ${recentSessions
                .map(
                  (s) => `
                    <li class="event-item">
                      <strong>${escapeHtml(s.activity || 'Foco')}</strong>
                      <div class="muted">${escapeHtml(formatDisplayDate(s.date))} · ${escapeHtml(s.category || 'Outros')} · ${formatClock(s.durationSeconds || 0)}</div>
                    </li>
                  `
                )
                .join('')}
            </ul>`
          : '<p class="muted">Nenhuma sessão salva ainda.</p>'}
      </article>
    </div>
  `;

  container.querySelectorAll('[data-timer-mode]').forEach((btn) => {
    btn.addEventListener('click', () => onTimerAction('mode', btn.dataset.timerMode));
  });

  container.querySelectorAll('[data-timer-action]').forEach((btn) => {
    btn.addEventListener('click', () => onTimerAction(btn.dataset.timerAction));
  });

  container.querySelector('#timerActivity')?.addEventListener('input', (e) => {
    onTimerAction('activity', e.target.value);
  });

  container.querySelector('#timerCategory')?.addEventListener('change', (e) => {
    onTimerAction('category', e.target.value);
  });

  container.querySelector('#timerMinutes')?.addEventListener('change', (e) => {
    onTimerAction('minutes', Number(e.target.value));
  });

  container.querySelector('[data-manual-session]')?.addEventListener('click', onLogManualSession);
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
