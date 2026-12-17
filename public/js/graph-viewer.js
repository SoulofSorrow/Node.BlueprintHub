// The only file that talks to the vendored viewer, so it can be replaced without touching pages.
(() => {
  const source = document.getElementById('graph-source');
  const holder = document.getElementById('graph');
  if (!source || !holder) return;

  const MIN = 300;
  const MAX = 2000;
  const clamp = (h) => Math.min(MAX, Math.max(MIN, Math.round(h)));
  // An embed fills its frame, and may not be allowed to use storage inside another site.
  const embedded = holder.hasAttribute('data-embed');
  let height = embedded
    ? Math.max(200, window.innerHeight - 40)
    : clamp(Number(localStorage.getItem('bh-graph-height')) || Number(holder.dataset.height) || 600);
  const frame = () => holder.querySelector('.frame');

  function setHeight(value) {
    height = clamp(value);
    if (frame()) frame().style.height = `${height}px`;
    localStorage.setItem('bh-graph-height', String(height));
  }

  // Our own viewer (docs/VIEWER_PLAN.md) is the default; ?viewer=old shows the one it is replacing.
  const failed = (error) => {
    console.error(error);
    holder.textContent = 'This graph could not be drawn. You can still copy the nodes.';
  };
  if (new URLSearchParams(window.location.search).get('viewer') !== 'old') {
    const image = document.getElementById('graph-image');
    if (image) image.hidden = true; // not built yet
    const fullscreen = document.getElementById('graph-fullscreen');
    if (fullscreen) fullscreen.hidden = true; // the viewer has its own, on the graph
    import('/static/js/viewer/main.js')
      .then((viewer) => viewer.mount(source.value, holder, { height: `${height}px`, replicated: holder.dataset.replicated, repnotify: holder.dataset.repnotify, type: holder.dataset.type,
        links: JSON.parse(holder.dataset.links || '{}'),
        edit: holder.dataset.edit ? { action: holder.dataset.edit, csrf: holder.dataset.csrf } : undefined,
        save: holder.dataset.base ? { action: holder.dataset.save, csrf: holder.dataset.csrf, base: holder.dataset.base } : undefined,
        // Copy nodes and the raw text card show the graph as it is being edited.
        onChange: (text) => {
          source.value = text;
          const card = document.querySelector('.raw-text textarea');
          if (card) card.value = text;
        } }))
      .catch(failed);
  } else {
    try {
      new window.blueprintUE.render.Main(source.value, holder, { height: `${height}px` }).start();
    } catch (error) {
      failed(error);
    }
  }

  // No browser menu over the graph, so a right-drag pans like in the editor.
  holder.addEventListener('contextmenu', (event) => {
    if (!event.target.closest('dialog')) event.preventDefault();
  });

  const handle = document.getElementById('graph-resize');
  handle?.addEventListener('pointerdown', (event) => {
    const startY = event.clientY;
    const startHeight = height;
    handle.setPointerCapture(event.pointerId);
    const move = (e) => setHeight(startHeight + e.clientY - startY);
    handle.addEventListener('pointermove', move);
    handle.addEventListener('lostpointercapture', () => handle.removeEventListener('pointermove', move), { once: true });
  });
  handle?.addEventListener('keydown', (event) => {
    const step = { ArrowUp: -40, ArrowDown: 40 }[event.key];
    if (!step) return;
    event.preventDefault();
    setHeight(height + step);
  });

  // The viewer's own export, also reachable from its gear menu.
  document.getElementById('graph-image')?.addEventListener('click',
    () => holder.querySelector('[data-feature-panel-name="generate-image"]')?.click());

  document.getElementById('graph-fullscreen')?.addEventListener('click', () => frame()?.requestFullscreen());
  document.addEventListener('fullscreenchange', () => {
    if (!frame()) return;
    frame().style.height = document.fullscreenElement === frame() ? '100%' : `${height}px`;
  });

  const copy = document.getElementById('copy-graph');
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(source.value);
    } catch {
      // Clipboard API needs HTTPS or localhost.
      source.hidden = false;
      source.select();
      document.execCommand('copy');
      source.hidden = true;
    }
    copy.textContent = 'Copied';
    setTimeout(() => { copy.textContent = 'Copy nodes'; }, 1500);
  });
})();
