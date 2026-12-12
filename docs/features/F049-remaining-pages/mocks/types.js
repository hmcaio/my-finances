// Account type tiles shared by the onboarding step and the Add account dialog mocks.
(function () {
  const p = (d) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
  const types = [
    ['Checking', p('M3 9l9-5 9 5M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18')],
    ['Savings', p('M5 11a7 6 0 0 1 13-2h2v5h-2l-1 4h-3v-2h-4v2H7l-1-3a6 6 0 0 1-1-4zM14 8h.01')],
    ['Cash', p('M3 7h18v10H3zM12 12h.01M6 10v4M18 10v4')],
    ['Credit card', p('M3 6h18v12H3zM3 10h18M7 15h4')],
    ['Investment', p('M3 17l6-6 4 4 8-8M15 7h6v6')],
  ];
  window.accountTypes = (on) => types
    .map(([l, d]) => `<span role="radio" aria-checked="${l === on}"${l === on ? ' class="on"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>${l}</span>`)
    .join('');
})();
