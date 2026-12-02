// Contrôle du Répertoire (V14) : débordements, textes coupés, onglets qui débordent, erreurs — 1440/1170/1024/901/390 px, barre ouverte et réduite, clair et sombre.
// Usage (dans prototype-ux, serveur sur :8765) : node outils/controle-repertoire.mjs <chemin playwright index.mjs> <chemin chrome>
const { chromium } = await import(process.argv[2]);
const b = await chromium.launch({ executablePath: process.argv[3], ignoreDefaultArgs: ['--hide-scrollbars'] }); let bad = 0, n = 0;
const OPEN = { projets: p => p.click('[data-act="pjOpen"][data-id="lune"]'), structures: p => p.locator('.stc-card-a', { hasText: 'Cale Sèche' }).first().click(), contacts: p => p.locator('.ct-name', { hasText: 'Lucie Fabre' }).first().click() };
const PJT = ['overview','dates','suivis','tasks','logs','links','fiche','drive','mails','admin','members'];
for (const w of [1440, 1170, 1024, 901, 390]) for (const mini of (w < 1000 ? [false] : [false, true])) for (const dark of [false, true]) {
  const ctx = await b.newContext({ viewport:{width:w,height:w<500?844:860}, colorScheme: dark?'dark':'light', hasTouch:w<500, isMobile:w<500 }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  for (const m of ['projets','structures','contacts']) {
    await p.goto(`http://localhost:8765/index.html?r=${Date.now()}#${m}`); await p.waitForTimeout(400);
    if (mini && await p.locator('[data-act="mini"]').isVisible()) { const l = await p.locator('[data-act="mini"]').getAttribute('aria-label'); if (/Réduire/.test(l)) { await p.click('[data-act="mini"]'); await p.waitForTimeout(200); } }
    const check = async lab => { n++; const r = await p.evaluate(() => { const main = document.querySelector('#main'), mr = main.getBoundingClientRect(), out = [];
      document.querySelectorAll('#main *').forEach(e => { if (!e.offsetParent || e.closest('.sr,.stc-tabs,.bk-tw,.pj-yw,.tw-wrap,select,option')) return; const bb = e.getBoundingClientRect(), cs = getComputedStyle(e);
        if (bb.width && bb.right > mr.right + 0.5) out.push('dépasse ' + e.className);
        if ((cs.textOverflow === 'ellipsis' || (cs.webkitLineClamp && cs.webkitLineClamp !== 'none')) && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)) out.push('tronqué ' + e.className);
        if (!e.matches('input,textarea') && cs.overflowX === 'hidden' && e.children.length === 0 && e.scrollWidth > e.clientWidth + 1 && e.textContent.trim()) out.push('coupé ' + e.className); });
      const tabs = [...document.querySelectorAll('#main .stc-tabs')].filter(t => t.scrollWidth > t.clientWidth + 1).length;
      return { doc: document.documentElement.scrollWidth > innerWidth, main: main.scrollWidth > main.clientWidth + 1, tabs, out: [...new Set(out)].slice(0, 5) }; });
      if (r.doc || r.main || r.tabs || r.out.length) { bad++; console.log('KO', w, mini ? 'réduite' : 'ouverte', dark ? 'sombre' : 'clair', m, lab, JSON.stringify(r)); } };
    await check('liste'); await OPEN[m](p); await p.waitForTimeout(250); await check('fiche');
    if (m === 'projets') for (const t of PJT.slice(1)) { await p.click(`.pj-tabs [data-act="pjTab"][data-tab="${t}"]`); await p.waitForTimeout(80); await check(t); }
  }
  if (errs.length) { bad++; console.log('erreurs', w, errs); }
  await ctx.close();
}
console.log(`${n} vues contrôlées — ${bad ? bad + ' KO' : 'aucun débordement ni texte coupé'}`); await b.close(); process.exit(bad ? 1 : 0);
