// ══ Photos des logements — stockage Supabase « photos-logements » (privé) ══
// Partagé par l'intranet (index.html), l'espace co-hôte (cohote.html) et l'espace propriétaire (proprio.html).
// Rangement : <id du dossier>/<horodatage>-<nom>.jpg ; la photo de couverture est notée dans le dossier (champ « couverture »).
// Accès (règles du bucket, voir supabase/migrations) : l'administration ajoute et supprime ; la co-hôte et le
// propriétaire du logement voient ses photos. Les images sont réduites à 1600 px avant envoi pour rester dans le stockage gratuit.
(function () {
  const BUCKET = 'photos-logements';
  const MAX = 1600, QUALITE = 0.82, DUREE = 3600;
  const cacheUrls = new Map();          // chemin -> { url, expire }
  const client = () => (typeof sb !== 'undefined' ? sb : null);

  function compresser(fichier) {
    return new Promise((ok, ko) => {
      // Lecture en data: (la politique de sécurité des pages n'autorise pas les images blob:)
      const img = new Image(), lecteur = new FileReader();
      img.onload = () => {
        const r = Math.min(1, MAX / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(b => (b ? ok(b) : ko(new Error('Image illisible'))), 'image/jpeg', QUALITE);
      };
      img.onerror = () => ko(new Error('Image illisible'));
      lecteur.onload = () => { img.src = lecteur.result; };
      lecteur.onerror = () => ko(new Error('Image illisible'));
      lecteur.readAsDataURL(fichier);
    });
  }
  function nomPropre(n) {
    return String(n || 'photo').replace(/\.[^.]+$/, '').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-zA-Z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).toLowerCase() || 'photo';
  }

  async function lister(dosId) {
    const { data, error } = await client().storage.from(BUCKET).list(String(dosId), { limit: 100, sortBy: { column: 'name', order: 'asc' } });
    if (error) throw error;
    return (data || []).filter(o => o.name && !o.name.startsWith('.')).map(o => `${dosId}/${o.name}`);
  }
  async function envoyer(dosId, fichier) {
    const blob = await compresser(fichier);
    const chemin = `${dosId}/${Date.now()}-${nomPropre(fichier.name)}.jpg`;
    const { error } = await client().storage.from(BUCKET).upload(chemin, blob, { contentType: 'image/jpeg', upsert: false });
    if (error) throw error;
    return chemin;
  }
  async function supprimer(chemin) {
    const { error } = await client().storage.from(BUCKET).remove([chemin]);
    if (error) throw error;
    cacheUrls.delete(chemin);
  }
  async function urls(chemins) {
    const maintenant = Date.now(), manquants = [...new Set(chemins.filter(Boolean))].filter(c => !(cacheUrls.get(c)?.expire > maintenant));
    if (manquants.length) {
      const { data, error } = await client().storage.from(BUCKET).createSignedUrls(manquants, DUREE);
      if (error) throw error;
      (data || []).forEach(d => { if (d.signedUrl) cacheUrls.set(d.path, { url: d.signedUrl, expire: maintenant + (DUREE - 120) * 1000 }); });
    }
    const out = {}; chemins.forEach(c => { if (cacheUrls.get(c)) out[c] = cacheUrls.get(c).url; });
    return out;
  }
  // Remplit toutes les <img data-mj-photo="chemin"> d'une zone (vignettes, couvertures)
  async function hydrater(zone) {
    const imgs = [...(zone || document).querySelectorAll('img[data-mj-photo]:not([src])')];
    if (!imgs.length || !client()) return;
    try {
      const u = await urls(imgs.map(i => i.dataset.mjPhoto));
      imgs.forEach(i => { const s = u[i.dataset.mjPhoto]; if (s) { i.src = s; i.closest('.mj-couv')?.classList.add('mj-couv-ok'); } });
    } catch (e) { console.warn('Photos des logements indisponibles', e); }
  }
  // Vignette de couverture d'un dossier (rien si aucune couverture choisie)
  function vignette(dos, classe = 'mj-couv') {
    const c = dos && dos.couverture;
    if (!c) return '';
    const alt = String(dos.surnom || dos.type || 'Logement').replace(/[&<>"']/g, '');
    return `<span class="${classe}"><img data-mj-photo="${String(c).replace(/"/g, '')}" alt="${alt}" loading="lazy"></span>`;
  }
  window.mjPhotos = { BUCKET, lister, envoyer, supprimer, urls, hydrater, vignette };
})();
