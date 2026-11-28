// MATRICE — prototype : si le démarrage échoue, afficher l'erreur au lieu d'une page blanche.
// Chargé avant tous les autres scripts. Aucune donnée envoyée nulle part : le message reste à l'écran.
(() => {
  'use strict';
  const seen = [];
  function show(msg, src){
    seen.push(`${msg}${src ? ` — ${src}` : ''}`);
    let box = document.getElementById('boot-error');
    if (!box){ box = document.createElement('div'); box.id = 'boot-error'; box.setAttribute('role', 'alert'); document.body.appendChild(box); }
    box.textContent = '';
    const h = document.createElement('b'); h.textContent = 'Le prototype n’a pas pu démarrer dans ce navigateur.';
    const ul = document.createElement('ul'); seen.slice(-6).forEach(t => { const li = document.createElement('li'); li.textContent = t; ul.appendChild(li); });
    const ua = document.createElement('p'); ua.textContent = `Navigateur : ${navigator.userAgent} · fenêtre ${innerWidth} × ${innerHeight}`;
    box.append(h, ul, ua);
  }
  const where = e => e.filename ? `${e.filename.split('/').pop()}:${e.lineno}:${e.colno}` : '';
  window.addEventListener('error', e => { if (e.target && e.target !== window && e.target.src){ show('Fichier non chargé', e.target.src.split('/').pop()); return; } show(e.message || 'Erreur', where(e)); }, true);
  window.addEventListener('unhandledrejection', e => show(`Promesse rejetée : ${e.reason?.message || e.reason}`, ''));
  // filet : rien d'affiché 3 s après le chargement, sans erreur captée
  window.addEventListener('load', () => setTimeout(() => { if (!document.querySelector('#main')?.children.length && !seen.length) show('Aucun écran affiché après le chargement (aucune erreur JavaScript captée)', ''); }, 3000));
})();
