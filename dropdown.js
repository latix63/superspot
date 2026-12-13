// =====================================================================
//  SUPERSPOT — listes déroulantes maison, toujours ouvertes vers le bas
//  (le <select> natif s'ouvre vers le haut quand la place manque en dessous).
//  Le <select> reste la source de vérité (valeur, options, événement change) : il est seulement masqué.
//  Toutes les listes de la page sont prises en charge, y compris celles ajoutées plus tard.
// =====================================================================
(function () {
  const done = new WeakSet();
  const valueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  const indexDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex');
  const escH = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function enhance(sel) {
    if (done.has(sel) || sel.multiple || sel.classList.contains('cp-native') || sel.closest('.cp')) return;
    done.add(sel);
    const wrap = document.createElement('div');
    wrap.className = 'cp dd';
    sel.parentNode.insertBefore(wrap, sel);
    wrap.appendChild(sel);
    sel.classList.add('cp-native', 'dd-native');
    sel.tabIndex = -1;
    sel.setAttribute('aria-hidden', 'true');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cp-btn dd-btn';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    const lab = sel.getAttribute('aria-label') || (sel.getAttribute('aria-labelledby') && (document.getElementById(sel.getAttribute('aria-labelledby')) || {}).textContent);
    if (lab) btn.setAttribute('aria-label', lab);
    const panel = document.createElement('div');
    panel.className = 'cp-panel dd-panel';
    panel.setAttribute('role', 'listbox');
    panel.hidden = true;
    wrap.append(btn, panel);

    const label = () => {
      const o = sel.options[sel.selectedIndex];
      btn.innerHTML = `<span class="cp-txt">${escH(o ? o.text : '')}</span><i class="cp-caret" aria-hidden="true"></i>`;
      btn.disabled = sel.disabled;
    };
    // valeur changée par le code (sans événement) : le bouton suit
    Object.defineProperty(sel, 'value', { configurable: true, get() { return valueDesc.get.call(this); }, set(v) { valueDesc.set.call(this, v); label(); } });
    Object.defineProperty(sel, 'selectedIndex', { configurable: true, get() { return indexDesc.get.call(this); }, set(v) { indexDesc.set.call(this, v); label(); } });
    new MutationObserver(label).observe(sel, { childList: true, subtree: true, attributes: true, characterData: true });

    const row = (o) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cp-opt dd-opt' + (o.selected ? ' on' : '');
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', o.selected ? 'true' : 'false');
      b.disabled = o.disabled;
      b.textContent = o.text;
      b.addEventListener('click', () => {
        if (sel.value !== o.value) { sel.value = o.value; sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true })); }
        close(); btn.focus();
      });
      return b;
    };
    const render = () => {
      panel.innerHTML = '';
      for (const node of sel.children) {
        if (node.tagName === 'OPTION') { if (!node.hidden) panel.appendChild(row(node)); continue; }
        if (node.tagName !== 'OPTGROUP') continue;
        const g = document.createElement('div');
        g.className = 'cp-group dd-group';
        g.innerHTML = `<span>${escH(node.label)}</span>`;
        panel.appendChild(g);
        for (const o of node.querySelectorAll('option')) if (!o.hidden) panel.appendChild(row(o));
      }
    };
    const open = () => {
      render();
      panel.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      // toujours vers le bas : la liste tient dans l'écran (hauteur limitée) et la page défile si besoin
      const room = innerHeight - btn.getBoundingClientRect().bottom - 16;
      panel.style.maxHeight = `${Math.max(180, Math.min(440, room))}px`;
      const on = panel.querySelector('.dd-opt.on');
      if (on) { panel.scrollTop = on.offsetTop - panel.clientHeight / 2; on.focus({ preventScroll: true }); }
      if (panel.getBoundingClientRect().bottom > innerHeight) panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    const close = () => { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    btn.addEventListener('click', () => (panel.hidden ? open() : close()));
    btn.addEventListener('keydown', (e) => { if ((e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') && panel.hidden) { e.preventDefault(); open(); } });
    document.addEventListener('pointerdown', (e) => { if (!panel.hidden && !wrap.contains(e.target)) close(); });
    wrap.addEventListener('keydown', (e) => {
      if (panel.hidden) return;
      if (e.key === 'Escape' || e.key === 'Tab') { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); btn.focus(); } close(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const opts = [...panel.querySelectorAll('.dd-opt:not(:disabled)')];
        const i = opts.indexOf(document.activeElement);
        const n = opts[Math.max(0, Math.min(opts.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
        if (n) n.focus();
      }
    });
    sel.addEventListener('change', label);
    label();
  }

  const scan = (root) => { if (root.querySelectorAll) root.querySelectorAll('select').forEach(enhance); if (root.tagName === 'SELECT') enhance(root); };
  document.addEventListener('DOMContentLoaded', () => {
    // après les autres scripts (listes remplies, liste des destinations déjà en version maison)
    setTimeout(() => {
      scan(document.body);
      new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) scan(n); }).observe(document.body, { childList: true, subtree: true });
    }, 0);
  });
  window.enhanceSelect = enhance;
})();
