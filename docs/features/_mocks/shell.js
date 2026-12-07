// Draws the F044 shell around a mock page's <main>: sidebar (1200px+), icon rail (600-1199px),
// top bar and tab bar (below 600px). <body data-active="Ledger"> marks the current item;
// ?theme=light switches to light mode (dark is the default).
(function () {
  const theme = new URLSearchParams(location.search).get('theme');
  if (theme === 'light') document.documentElement.dataset.theme = 'light';

  const p = (d) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
  const icons = {
    home: p('M4 11l8-7 8 7v9H4z'),
    list: p('M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01'),
    bank: p('M3 9l9-5 9 5M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18'),
    pie: p('M12 3a9 9 0 1 0 9 9h-9z M15 3.5A9 9 0 0 1 20.5 9H15z'),
    repeat: p('M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4'),
    flag: p('M5 21V4h11l-2 4 2 4H5'),
    trend: p('M3 17l6-6 4 4 8-8M15 7h6v6'),
    build: p('M4 21V8l8-5 8 5v13M9 21v-6h6v6'),
    fuel: p('M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 8l3 2v7a1.5 1.5 0 0 0 3 0V8l-3-3'),
    doc: p('M6 3h8l4 4v14H6zM9 12h6M9 16h6'),
    clock: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/>' + p('M12 7.5V12l3 2'),
    gear: '<circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/>' + p('M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1'),
    moon: p('M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z'),
    out: p('M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10'),
    plus: p('M12 5v14M5 12h14'),
    search: '<circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="1.8"/>' + p('M16 16l4.5 4.5'),
    more: p('M5 12h.01M12 12h.01M19 12h.01'),
  };
  const icon = (k) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${icons[k]}</svg>`;
  const logo = (s) => `<svg width="${s}" height="${s}" viewBox="0 0 48 48" role="img" aria-label="My Finances"><rect width="48" height="48" rx="12" fill="#0F766E"/><mask id="lm${s}" maskUnits="userSpaceOnUse" x="0" y="0" width="48" height="48"><rect width="48" height="48" fill="#fff"/><rect x="22.9" y="0" width="2.2" height="48" fill="#000"/><rect x="22.9" y="0" width="2.2" height="24" fill="#000" transform="rotate(288 24 24)"/></mask><g mask="url(#lm${s})"><circle cx="24" cy="24" r="12.5" fill="none" stroke="#fff" stroke-width="6" pathLength="100" stroke-dasharray="50 50" transform="rotate(-90 24 24)"/><circle cx="24" cy="24" r="12.5" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="6" pathLength="100" stroke-dasharray="0 50 30 20" transform="rotate(-90 24 24)"/><circle cx="24" cy="24" r="12.5" fill="none" stroke="#FBBF24" stroke-width="6" pathLength="100" stroke-dasharray="0 80 20 0" transform="rotate(-90 24 24)"/></g></svg>`;
  window.mockLogo = logo;

  const groups = [
    ['Overview', [['home', 'Dashboard'], ['list', 'Ledger']]],
    ['Plan', [['bank', 'Accounts'], ['pie', 'Budgets'], ['repeat', 'Recurring'], ['flag', 'Goals']]],
    ['Invest', [['trend', 'Investments'], ['build', 'FII portfolio']]],
    ['Track', [['fuel', 'Fuel'], ['doc', 'Reports'], ['clock', 'Activity']]],
    ['', [['gear', 'Settings']]],
  ];
  const body = document.body;
  if (body.dataset.bare !== undefined) return;
  const active = body.dataset.active || 'Dashboard';
  const cur = (l) => (l === active ? ' aria-current="page"' : '');
  const foot = `<div class="nav-foot"><button class="icon-btn" aria-label="Switch to Portuguese">PT</button><button class="icon-btn" aria-label="Switch colour mode">${icon('moon')}</button><button class="icon-btn" aria-label="Log out" style="margin-left:auto">${icon('out')}</button></div>`;

  const sidebar = `<nav class="sidebar" aria-label="Main"><a class="brand" href="#">${logo(32)}<span class="brand-word">My Finances</span></a>${groups
    .map(([g, items]) => `<div class="nav-group">${g ? `<span class="nav-label">${g}</span>` : ''}${items
      .map(([i, l]) => `<a class="nav-item" href="#"${cur(l)}>${icon(i)}${l}</a>`).join('')}</div>`).join('')}${foot}</nav>`;
  const rail = `<nav class="rail" aria-label="Main">${logo(36)}<div class="sep"></div>${groups
    .map(([, items], gi) => items.map(([i, l]) => `<a class="nav-item" href="#" title="${l}" aria-label="${l}"${cur(l)}>${icon(i)}</a>`).join('') + (gi < groups.length - 1 ? '<div class="sep"></div>' : ''))
    .join('')}<div style="margin-top:auto">${foot}</div></nav>`;
  const tabs = [['home', 'Home', 'Dashboard'], ['list', 'Ledger', 'Ledger'], ['trend', 'Investments', 'Investments'], ['more', 'More', '']];
  const inTabs = ['Dashboard', 'Ledger', 'Investments'].includes(active);
  const tabbar = `<nav class="tabbar" aria-label="Main">${tabs
    .map(([i, l, k]) => `<a class="tab" href="#"${(k && k === active) || (l === 'More' && !inTabs) ? ' aria-current="page"' : ''}>${icon(i)}${l}</a>`).join('')}</nav>`;
  const topbar = `<header class="topbar">${logo(28)}<span class="title">${body.dataset.title || active}</span></header>`;

  const main = document.querySelector('main');
  // Clone from a template rather than inject markup built from the attribute (Semgrep's XSS rule).
  const iconTpl = document.createElement('template');
  iconTpl.innerHTML = Object.keys(icons).map((k) => icon(k).replace('<svg ', `<svg data-k="${k}" `)).join('');
  main.querySelectorAll('[data-icon]').forEach((el) => {
    const svg = iconTpl.content.querySelector(`[data-k="${el.dataset.icon}"]`);
    if (svg) el.prepend(svg.cloneNode(true));
  });
  const app = document.createElement('div');
  app.className = 'app';
  app.innerHTML = sidebar + rail;
  const col = document.createElement('div');
  col.innerHTML = topbar;
  col.appendChild(main);
  app.appendChild(col);
  body.prepend(app);
  body.insertAdjacentHTML('beforeend', tabbar);
})();
