(() => {
  const tabs = [...document.querySelectorAll('.tabs a[id]')];
  const usMarket = document.getElementById('us-market');
  let active;

  function apply() {
    const view = tabs.find(tab => tab.hash === location.hash)?.hash.slice(1) ?? 'market';
    if (view === active) return;
    active = view;
    const showUsMarket = view !== 'market' && view !== 'position';
    document.body.classList.toggle('position-mode', view === 'position');
    document.body.classList.toggle('us-market-mode', showUsMarket);
    usMarket.hidden = !showUsMarket;

    for (const tab of tabs) {
      const selected = tab.hash === `#${view}`;
      tab.classList.toggle('on', selected);
      if (selected) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    }
    dispatchEvent(new CustomEvent('market:view', { detail: view }));
  }

  for (const tab of tabs) {
    tab.addEventListener('click', event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (active === tab.hash.slice(1)) return;
      history.pushState(null, '', tab.hash);
      apply();
      scrollTo({ top: 0, behavior: 'auto' });
    });
  }
  addEventListener('popstate', apply);
  addEventListener('hashchange', apply);
  apply();
})();
