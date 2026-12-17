(() => {
  const theme = window.bhTheme;
  document.getElementById('mode-toggle')?.addEventListener('click', () => {
    theme.set({ mode: theme.get().mode === 'dark' ? 'light' : 'dark' });
    const select = document.getElementById('theme-mode');
    if (select) select.value = theme.get().mode;
  });

  for (const [id, key] of [['accent-pick', 'accent'], ['theme-accent', 'accent'], ['theme-mode', 'mode'], ['theme-icon', 'icon']]) {
    const input = document.getElementById(id);
    if (!input) continue;
    input.value = theme.get()[key];
    input.addEventListener('input', () => theme.set({ [key]: input.value }));
  }

  // Puts an image's Markdown into the description where the cursor is.
  document.querySelectorAll('[data-insert]').forEach((button) => button.addEventListener('click', () => {
    const field = document.querySelector('textarea[name="description"]');
    field.setRangeText(button.dataset.insert, field.selectionStart, field.selectionEnd, 'end');
    field.focus();
  }));

  document.querySelectorAll('[data-select]').forEach((field) => field.addEventListener('focus', () => field.select()));

  // A second click confirms. Not confirm(): some embedded browsers answer it "Cancel" without showing it.
  document.querySelectorAll('form[data-confirm]').forEach((form) => {
    const button = form.querySelector('button');
    const label = button.textContent;
    let timer;
    const disarm = () => { delete form.dataset.armed; button.textContent = label; };
    form.addEventListener('submit', (event) => {
      if (form.dataset.armed) return;
      event.preventDefault();
      form.dataset.armed = '1';
      button.textContent = `${form.dataset.confirm} Click again`;
      clearTimeout(timer);
      timer = setTimeout(disarm, 5000);
    });
  });
})();
