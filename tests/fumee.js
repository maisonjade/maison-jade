// Tests automatiques « de fumée » (06/12) : ouvrent chaque espace de l'app avec une base SIMULÉE (aucune donnée réelle,
// aucun appel réseau sauf la page locale), parcourent toutes les rubriques sur téléphone (390 px) et ordinateur (1 280 px),
// et échouent si une page plante (erreur JavaScript) ou déborde horizontalement.
// Lancement local : npx playwright install chromium ; python3 -m http.server 8765 & ; node tests/fumee.js
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:8765/';

// Base simulée : chaque table renvoie des lignes d'exemple ; toute écriture réussit sans rien faire.
function simuler(role) {
  const user = { id: 'u1', email: 'test@example.com', user_metadata: {} };
  const iso = d => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
  const T = {
    profiles: [{ id: 'u1', role, prenom: 'Test', nom: 'Compte', statut: 'actif' }],
    dossiers: [{ id: 1, data: { id: 1, surnom: 'Logement test', codeMJ: 'MJ-TEST', etape: 'online', devise: 'EUR', email: 'test@example.com' } }],
    cohote_biens: [{ dossier_id: 1, cohote_id: 'u1' }],
    reservations: [{ id: 1, dossier_id: 1, date_debut: iso(2), date_fin: iso(5), source: 'airbnb', bloque: false, statut: 'active', voyageur: 'Voyageur test' }],
    menages_proprio: [{ id: 'm1', dossier_id: '1', date: iso(5), statut: 'planifie', reponse: 'attente', prestataire_nom: 'Prestataire test' }],
    prestataires: [{ id: 'p1', nom: 'Prestataire test', email: 'p@example.com', statut: 'valide' }],
  };
  const qb = (t, r) => { r = r || { data: T[t] || [], error: null, count: 0 };
    const o = new Proxy({}, { get: (x, k) => k === 'then' ? (f, g) => Promise.resolve(r).then(f, g)
      : (k === 'single' || k === 'maybeSingle') ? () => Promise.resolve({ data: r.data[0] || null, error: null }) : () => o });
    return o; };
  window.supabase = { createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: 't', user } } }), getUser: async () => ({ data: { user } }),
      onAuthStateChange: cb => { setTimeout(() => cb('SIGNED_IN', { access_token: 't', user }), 50); return { data: { subscription: { unsubscribe() {} } } }; },
      signOut: async () => ({}), updateUser: async () => ({ error: null }) },
    from: t => qb(t), rpc: n => qb('', { data: n === 'lier_compte_prestataire' ? 'p1' : [], error: null }),
    storage: { from: () => ({ upload: async () => ({}), createSignedUrl: async () => ({ data: null }), list: async () => ({ data: [] }), getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
    functions: { invoke: async () => ({ data: {}, error: null }) },
    channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {} }) };
  window.emailjs = { init() {}, send: async () => {} };
  window.fetch = async () => new Response('{"resas":[],"logements":[]}', { status: 200, headers: { 'content-type': 'application/json' } });
}

const PAGES = [
  { page: 'index.html', role: 'admin' }, { page: 'cohote.html', role: 'cohote' }, { page: 'proprio.html', role: 'proprio' },
  { page: 'prestataire.html', role: 'prestataire' }, { page: 'facture.html?id=00000000-0000-0000-0000-000000000000', role: 'proprio' },
  { page: 'avis-valeur.html', role: 'cohote' }, { page: 'rapport-menage.html', role: 'cohote' }, { page: 'releve-frais.html', role: 'proprio' },
];

(async () => {
  const navigateur = await chromium.launch();
  let echecs = 0;
  for (const { page, role } of PAGES) for (const largeur of [390, 1280]) {
    const p = await navigateur.newPage({ viewport: { width: largeur, height: 844 } });
    const erreurs = [];
    p.on('pageerror', e => erreurs.push(e.message));
    await p.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    await p.addInitScript(simuler, role);
    await p.goto(BASE + page); await p.waitForTimeout(1500);
    // Toutes les rubriques accessibles par les menus (sv / svMobile / showSection / data-vue)
    const rubriques = await p.evaluate(() => [...new Set([...document.querySelectorAll('[onclick]')]
      .map(e => (e.getAttribute('onclick').match(/\b(?:sv|svMobile|showSection)\('([a-z_-]+)'/) || [])[1]).filter(Boolean))]);
    for (const r of rubriques) {
      await p.evaluate(r => { const f = window.svMobile || window.sv || window.showSection; if (f) f(r, null); }, r).catch(e => erreurs.push(`[${r}] ${e.message}`));
      await p.waitForTimeout(200);
    }
    for (const b of await p.locator('[data-vue]').all()) { await b.click({ timeout: 1000 }).catch(() => {}); await p.waitForTimeout(150); }
    const deborde = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    const ok = !erreurs.length && !deborde;
    if (!ok) echecs++;
    console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${page.split('?')[0]} ${largeur}px · ${rubriques.length} rubriques${deborde ? ' · déborde en largeur' : ''}${erreurs.length ? '\n      ' + [...new Set(erreurs)].join('\n      ') : ''}`);
    await p.close();
  }
  await navigateur.close();
  console.log(echecs ? `\n${echecs} échec(s)` : '\nTout est vert.');
  process.exit(echecs ? 1 : 0);
})();
