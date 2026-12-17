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

  document.querySelectorAll('[data-select]').forEach((field) => field.addEventListener('focus', () => field.select()));

  document.querySelectorAll('form[data-confirm]').forEach((form) => {
    form.addEventListener('submit', (event) => {
      if (!confirm(form.dataset.confirm)) event.preventDefault();
    });
  });
})();
