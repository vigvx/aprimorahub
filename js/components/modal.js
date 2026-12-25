export function openModal({
  title,
  subtitle = '',
  fields = [],
  submitLabel = 'Salvar',
  cancelLabel = 'Cancelar',
}) {
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');

    const titleId = `modal-title-${crypto.randomUUID()}`;

    const fieldsHtml = fields
      .map((field) => {
        const inputId = `field-${field.name}`;
        const requiredAttr = field.required ? 'required' : '';
        const valueAttr = field.value ? `value="${escapeAttr(field.value)}"` : '';
        const placeholderAttr = field.placeholder
          ? `placeholder="${escapeAttr(field.placeholder)}"`
          : '';

        if (field.type === 'select') {
          const optionsHtml = (field.options || [])
            .map((opt) => {
              // aceita texto simples ou { value, label }
              const { value, label } = typeof opt === 'object' ? opt : { value: opt, label: opt };
              const selected = value === field.value ? 'selected' : '';
              return `<option value="${escapeAttr(value)}" ${selected}>${escapeHtml(label)}</option>`;
            })
            .join('');
          return `
            <div class="field-group">
              <label for="${inputId}">${escapeHtml(field.label)}</label>
              <select id="${inputId}" name="${escapeAttr(field.name)}" class="input">${optionsHtml}</select>
            </div>
          `;
        }

        return `
          <div class="field-group">
            <label for="${inputId}">${escapeHtml(field.label)}</label>
            <input
              id="${inputId}"
              name="${escapeAttr(field.name)}"
              type="${field.type || 'text'}"
              class="input"
              ${valueAttr}
              ${placeholderAttr}
              ${requiredAttr}
            />
            ${field.clearable ? `<button type="button" class="btn btn-secondary" data-clear="${inputId}">Sem data</button>` : ''}
          </div>
        `;
      })
      .join('');

    backdrop.innerHTML = `
      <div class="modal-card">
        <div class="modal-header">
          <div>
            <h2 id="${titleId}">${escapeHtml(title)}</h2>
            ${subtitle ? `<p class="muted">${escapeHtml(subtitle)}</p>` : ''}
          </div>
          <button type="button" class="icon-btn" data-action="close" aria-label="Fechar">✕</button>
        </div>
        <form class="modal-form" novalidate>
          ${fieldsHtml}
          <p class="modal-error" role="alert" hidden></p>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" data-action="cancel">${escapeHtml(cancelLabel)}</button>
            <button type="submit" class="btn btn-primary">${escapeHtml(submitLabel)}</button>
          </div>
        </form>
      </div>
    `;

    const form = backdrop.querySelector('.modal-form');
    const errorEl = backdrop.querySelector('.modal-error');
    const firstInput = backdrop.querySelector('input, select');

    const cleanup = (result) => {
      document.removeEventListener('keydown', onKeyDown);
      backdrop.remove();
      resolve(result);
    };

    const onKeyDown = (event) => {
      if (event.key === 'Escape') cleanup(null);
    };

    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) cleanup(null);
      const clear = event.target.closest('[data-clear]')?.dataset.clear;
      if (clear) backdrop.querySelector(`#${clear}`).value = '';
      const action = event.target.closest('[data-action]')?.dataset.action;
      if (action === 'close' || action === 'cancel') cleanup(null);
    });

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const formData = new FormData(form);
      const values = {};

      for (const field of fields) {
        const raw = String(formData.get(field.name) ?? '').trim();
        if (field.required && !raw) {
          errorEl.textContent = `Preencha o campo "${field.label}".`;
          errorEl.hidden = false;
          form.elements[field.name]?.focus();
          return;
        }
        values[field.name] = raw;
      }

      cleanup(values);
    });

    document.body.appendChild(backdrop);
    document.addEventListener('keydown', onKeyDown);
    requestAnimationFrame(() => {
      backdrop.classList.add('is-open');
      firstInput?.focus();
    });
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
