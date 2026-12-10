// Tests réels de bout en bout (plan de lancement, 10/12) : un robot se connecte sur le VRAI site avec les comptes TEST
// (propriétaire, co-hôte, prestataire), parcourt toutes les rubriques et vérifie les vraies données du « TEST Logement ».
// Lecture seule : aucun clic qui écrit dans la base.
// Lancement : E2E_MDP=<mot de passe du coffre Supabase « tests_mdp »> node tests/e2e-reel.js
// Le mot de passe n'est jamais écrit dans le dépôt.
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'https://app.maison-jayla.com/';
const MDP = process.env.E2E_MDP || '';
const SUPABASE = 'lvfncstosaaqgtfozthw.supabase.co';
const MESSAGES_ERREUR = /Erreur de connexion|Problème de connexion|impossible de charger|Chargement impossible|Session expirée/i;

const ESPACES = [
  { nom: 'Propriétaire', page: 'proprio.html', email: 'proprio.test@maisonjade.fr',
    connexion: async (p) => { await p.fill('#login-email', 'proprio.test@maisonjade.fr'); await p.fill('#login-pass', MDP); await p.click('button.login-btn'); },
    attendus: ['TEST Logement', 'Prix maximal d\'un ménage', '35 €'] },
  { nom: 'Co-hôte', page: 'cohote.html', email: 'cohote.test@maisonjade.fr',
    connexion: async (p) => { await p.fill('#login-email', 'cohote.test@maisonjade.fr'); await p.fill('#login-password', MDP); await p.click('button.btn-jade'); },
    attendus: ['TEST Logement'] },
  { nom: 'Prestataire', page: 'prestataire.html', email: 'prestataire.test@maisonjade.fr',
    connexion: async (p) => { await p.fill('#cx-email', 'prestataire.test@maisonjade.fr'); await p.fill('#cx-mdp', MDP); await p.locator('#cx-mdp').press('Enter'); },
    attendus: ['TEST Logement', 'Mes documents', 'Mon contrat'] },
];

(async () => {
  if (MDP.length < 16) { console.log('E2E_MDP manquant'); process.exit(2); }
  const navigateur = await chromium.launch();
  let echecs = 0;
  for (const e of ESPACES) for (const largeur of [390, 1280]) {
    const ctx = await navigateur.newContext({ viewport: { width: largeur, height: 844 } });
    const p = await ctx.newPage();
    const erreurs = [];
    p.on('pageerror', (x) => erreurs.push('JS : ' + x.message));
    p.on('response', (r) => { const u = r.url();
      // beds24-lecture : 403 attendu, le TEST Logement n'est pas relié à Beds24 (la page l'affiche comme tel).
      if (u.includes(SUPABASE) && r.status() >= 400 && !/\/auth\/v1\/token|\/functions\/v1\/beds24-lecture/.test(u)) erreurs.push(`base ${r.status()} : ${u.split('.co')[1].split('?')[0]}`); });
    try {
      await p.goto(BASE + e.page, { waitUntil: 'domcontentloaded' });
      await p.waitForTimeout(1500);
      await e.connexion(p);
      await p.waitForTimeout(7000);
      // Toutes les rubriques (même logique que tests/fumee.js), en lisant le texte affiché à chaque étape.
      const rubriques = await p.evaluate(() => [...new Set([...document.querySelectorAll('[onclick]')]
        .map((x) => (x.getAttribute('onclick').match(/\b(?:sv|svMobile|showSection)\('([a-z_-]+)'/) || [])[1]).filter(Boolean))]);
      let texte = await p.evaluate(() => document.body.innerText + ' ' + [...document.querySelectorAll('select option')].map((o) => o.textContent).join(' '));
      for (const r of rubriques) {
        await p.evaluate((r) => { const f = window.svMobile || window.sv || window.showSection; if (f) f(r, null); }, r).catch((x) => erreurs.push(`[${r}] ${x.message}`));
        await p.waitForTimeout(700);
        texte += ' ' + await p.evaluate(() => document.body.innerText);
      }
      for (const b of await p.locator('[data-vue]').all()) {
        await b.click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(700);
        texte += ' ' + await p.evaluate(() => document.body.innerText);
      }
      const m = texte.match(MESSAGES_ERREUR); if (m) erreurs.push('message affiché : « ' + m[0] + ' »');
      for (const a of e.attendus) if (!texte.toLowerCase().includes(a.toLowerCase())) erreurs.push('attendu absent : « ' + a + ' »');
      if (await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)) erreurs.push('la page déborde en largeur');
    } catch (x) { erreurs.push('robot : ' + x.message.split('\n')[0]); }
    const ok = !erreurs.length;
    if (!ok) echecs++;
    console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${e.nom} ${largeur}px${erreurs.length ? '\n      ' + [...new Set(erreurs)].join('\n      ') : ''}`);
    if (!ok) await p.screenshot({ path: `e2e-${e.page.replace('.html', '')}-${largeur}.png` }).catch(() => {});
    await ctx.close();
  }
  await navigateur.close();
  console.log(echecs ? `\n${echecs} échec(s)` : '\nTout est vert (site réel).');
  process.exit(echecs ? 1 : 0);
})();
