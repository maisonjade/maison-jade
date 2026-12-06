// ══ ANNONCES — vue d'ensemble des annonces logement (index.html) ══
// Rubrique « Annonces » de l'intranet Maison Jayla.
// Principe : 1 annonce = 1 bien = 1 dossier de l'intranet, pilotable individuellement.
// Cadre juridique (loi Hoguet, pas de carte professionnelle) : l'annonce reste sur le compte
// du propriétaire ; Maison Jayla pilote et voit tout depuis cette page mais ne publie pas à
// sa place.
//
// Données :
//   - table « dossiers » : nom, adresse, couverture photo, liens Airbnb/Booking/…
//   - table « reservations » : réservations à venir (= calendrier synchronisé), plus récente
//     « updated_at » (= date de la dernière synchro réussie).
//   - champ « dos.data.statutAnnonce » (optionnel) pour forcer manuellement
//     « en pause » / « retirée » / « publiée ».
//
// Statut (dérivé si non forcé) :
//   - brouillon : dossier avant mise en ligne (etape ∈ prospect, visite, proposition, signe, annonce)
//   - publiée  : etape = online
//   - en pause : statutAnnonce = 'pause'
//   - retirée  : statutAnnonce = 'retiree'
//
// Lecture seule pour les co-hôtes, actions de pilotage réservées à l'administration.

(function (g) {
  const PLATEFORMES = [
    { id: 'airbnb',  label: 'Airbnb',   icon: '🏠', champIcal: 'ical_airbnb',  champUrl: 'lien' },
    { id: 'booking', label: 'Booking',  icon: '🅱️', champIcal: 'ical_booking', champUrl: 'lien_booking' },
    { id: 'abritel', label: 'Abritel',  icon: '🏡', champIcal: 'ical_abritel', champUrl: 'lien_abritel' },
    { id: 'autre',   label: 'Autre',    icon: '🔗', champIcal: 'ical_autre',   champUrl: 'lien_autre' },
  ];

  const STATUTS = {
    brouillon: { label: 'Brouillon', cls: 'an-br',  texte: 'Pas encore publiée' },
    publiee:   { label: 'Publiée',   cls: 'an-pub', texte: 'En ligne sur les plateformes' },
    pause:     { label: 'En pause',  cls: 'an-pau', texte: 'Visible mais non réservable' },
    retiree:   { label: 'Retirée',   cls: 'an-ret', texte: 'Désactivée sur les plateformes' },
  };

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dFr = d => {
    if (!d) return '—';
    const t = new Date(d);
    if (isNaN(t)) return '—';
    const jMs = Date.now() - t.getTime();
    if (jMs < 60 * 60 * 1000) return 'il y a moins d\'une heure';
    if (jMs < 24 * 60 * 60 * 1000) return 'aujourd\'hui à ' + t.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    if (jMs < 48 * 60 * 60 * 1000) return 'hier';
    if (jMs < 7 * 24 * 60 * 60 * 1000) return 'il y a ' + Math.round(jMs / (24 * 60 * 60 * 1000)) + ' jours';
    return t.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  function style() {
    if (document.getElementById('an-style')) return;
    const s = document.createElement('style');
    s.id = 'an-style';
    s.textContent = `
.an-wrap{display:flex;flex-direction:column;gap:14px;color:var(--ink,#43222A)}
.an-note{background:var(--surface,#FBF8F3);border:1px solid var(--border,#EAE1D6);border-radius:12px;padding:12px 16px;font-size:13px;color:var(--ink3,#6E4E55);line-height:1.5}
.an-note b{color:var(--ink,#43222A)}
.an-bandeau{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;background:var(--surface,#FBF8F3);border:1px solid var(--border,#EAE1D6);border-radius:12px;padding:10px 16px;font-size:13px}
.an-kpis{display:flex;gap:18px;flex-wrap:wrap}
.an-kpi{display:flex;flex-direction:column}
.an-kpi b{font-size:20px;font-weight:700;color:var(--ink,#43222A);line-height:1.1}
.an-kpi small{color:var(--ink3,#6E4E55);font-size:11px;text-transform:uppercase;letter-spacing:.05em}
.an-vide{padding:30px;text-align:center;color:var(--ink3,#6E4E55);background:var(--surface,#FBF8F3);border:1px dashed var(--border,#EAE1D6);border-radius:12px}
.an-grille{display:flex;flex-direction:column;gap:12px}
.an-ligne{display:grid;grid-template-columns:72px minmax(0,1.4fr) auto minmax(0,1fr) auto;gap:14px;align-items:center;background:#fff;border:1px solid var(--border,#EAE1D6);border-radius:12px;padding:12px 14px;min-width:0}
.an-vign{width:72px;height:72px;border-radius:10px;overflow:hidden;background:var(--surface2,#F3E8E6);display:flex;align-items:center;justify-content:center;font-size:24px;color:var(--ink3,#6E4E55)}
.an-vign img{width:100%;height:100%;object-fit:cover;display:block}
.an-nom{min-width:0}
.an-nom .nom{font-size:15px;font-weight:600;color:var(--ink,#43222A);margin:0 0 2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.an-nom .nom small{color:var(--ink3,#6E4E55);font-weight:400;margin-right:6px}
.an-nom .adr{font-size:12px;color:var(--ink3,#6E4E55);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.an-badge{display:inline-block;font-size:11px;font-weight:700;border-radius:999px;padding:3px 10px;text-transform:uppercase;letter-spacing:.04em;white-space:nowrap}
.an-badge.an-br{background:#F3E8E6;color:#6E4E55}
.an-badge.an-pub{background:#E8F5EE;color:#2D6A4F}
.an-badge.an-pau{background:#FBF3DD;color:#7D6139}
.an-badge.an-ret{background:#F8E6E6;color:#8B2020}
.an-synch{font-size:12px;color:var(--ink3,#6E4E55);min-width:0}
.an-synch b{color:var(--ink,#43222A);font-weight:600;display:block;font-size:13px}
.an-liens{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.an-lien{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:600;padding:4px 8px;border-radius:999px;background:var(--surface,#FBF8F3);border:1px solid var(--border,#EAE1D6);color:var(--ink,#43222A);text-decoration:none;white-space:nowrap}
.an-lien:hover{background:var(--surface2,#F3E8E6)}
.an-lien.off{color:var(--ink3,#6E4E55);opacity:.5;cursor:default}
.an-actions{display:flex;gap:6px;align-items:center;justify-content:flex-end;flex-wrap:wrap}
.an-btn{font:inherit;font-size:12px;font-weight:600;border:1px solid var(--border,#EAE1D6);background:#fff;color:var(--ink,#43222A);border-radius:8px;padding:6px 10px;cursor:pointer}
.an-btn:hover{background:var(--surface,#FBF8F3)}
.an-btn.primary{background:var(--jade,#542C35);border-color:var(--jade,#542C35);color:#fff}
.an-btn.primary:hover{opacity:.9}
.an-menu{position:relative;display:inline-block}
.an-menu-pop{position:absolute;right:0;top:100%;margin-top:4px;background:#fff;border:1px solid var(--border,#EAE1D6);border-radius:10px;box-shadow:0 8px 24px rgba(26,23,16,.12);padding:4px;min-width:170px;z-index:10;display:none}
.an-menu-pop.open{display:block}
.an-menu-pop button{display:block;width:100%;text-align:left;border:0;background:transparent;font:inherit;font-size:13px;padding:7px 10px;border-radius:7px;cursor:pointer;color:var(--ink,#43222A)}
.an-menu-pop button:hover{background:var(--surface,#FBF8F3)}
.an-menu-pop button.danger{color:#8B2020}
.an-filtres{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.an-filtre{font:inherit;font-size:12px;font-weight:600;padding:5px 11px;border-radius:999px;border:1px solid var(--border,#EAE1D6);background:#fff;color:var(--ink,#43222A);cursor:pointer;white-space:nowrap}
.an-filtre.on{background:var(--jade,#542C35);color:#fff;border-color:var(--jade,#542C35)}
.an-msg{padding:10px 14px;border-radius:10px;font-size:13px;margin:0}
.an-msg.ok{background:#E8F5EE;color:#2D6A4F}
.an-msg.err{background:#FDF0F0;color:#8B2020}
@media (max-width:900px){
  .an-ligne{grid-template-columns:60px minmax(0,1fr);grid-auto-rows:auto;gap:10px 12px;padding:12px}
  .an-ligne > .an-badge{grid-column:2;justify-self:start}
  .an-ligne > .an-synch{grid-column:1/-1}
  .an-ligne > .an-actions{grid-column:1/-1;justify-content:flex-start}
  .an-vign{width:60px;height:60px}
  .an-bandeau{padding:12px}
}
`;
    document.head.appendChild(s);
  }

  // Dérive le statut d'une annonce (manuel si présent, sinon à partir de l'étape).
  function statutAnnonce(dos) {
    const forcee = dos.data?.statutAnnonce;
    if (forcee && STATUTS[forcee]) return forcee;
    if ((dos.etape || dos.data?.etape) === 'online') return 'publiee';
    return 'brouillon';
  }

  // Données d'une ligne (nom, adresse, plateformes, couverture).
  function infosDossier(dos) {
    const d = dos.data || {};
    const nom = d.nomAnnonce || d.surnom || d.codeMJ || ('Dossier ' + dos.id);
    const codeMJ = d.codeMJ || '';
    const adrArr = [d.rue, d.complement, d.cp, d.ville].filter(Boolean);
    const adresse = adrArr.length ? adrArr.join(' ').replace(/\s+/g, ' ').trim() : (d.adresse || '');
    return { nom, codeMJ, adresse, couverture: d.couverture || null };
  }

  // HTML d'un bloc plateforme : actif si un lien ou un iCal est rempli, désactivé sinon.
  function lienPlateforme(dos, p) {
    const d = dos.data || {};
    const url = (p.champUrl && d[p.champUrl]) || '';
    const ical = d[p.champIcal] || '';
    if (url) return `<a class="an-lien" href="${esc(url)}" target="_blank" rel="noopener" title="Voir l'annonce ${p.label}">${p.label}</a>`;
    // Lien iCal privé : jamais affiché ni cliquable (02/12), on indique seulement que le calendrier est suivi.
    if (ical) return `<span class="an-lien" title="Calendrier ${p.label} suivi par Beds24">${p.label}</span>`;
    return `<span class="an-lien off" title="Pas de lien ${p.label}">${p.label}</span>`;
  }

  function lienBeds24(syncInfo) {
    if (!syncInfo || !syncInfo.property_id) {
      return `<span class="an-lien off" title="Pas encore connecté à Beds24">Beds24</span>`;
    }
    const url = 'https://beds24.com/control3.php?pagetype=availcal&propid=' + encodeURIComponent(syncInfo.property_id);
    return `<a class="an-lien" href="${esc(url)}" target="_blank" rel="noopener" title="Ouvrir sur Beds24 (property ${syncInfo.property_id})">Beds24</a>`;
  }

  // Charge toutes les données en parallèle.
  async function charger(sb) {
    const zone = document.getElementById('an-zone');
    if (!zone) return;
    style();
    zone.innerHTML = `<div class="an-note">Chargement des annonces…</div>`;

    const [dosR, resR, liensR] = await Promise.all([
      sb.from('dossiers').select('id, data, updated_at').order('created_at', { ascending: true }),
      sb.from('reservations').select('dossier_id, source, statut, date_debut, updated_at').neq('statut', 'annulee'),
      // Table des liens Beds24 : si elle n'existe pas encore (compte pas encore connecté), on l'ignore proprement.
      sb.from('beds24_liens').select('dossier_id, property_id, synchro_le').then(
        r => r,
        () => ({ data: [], error: null })
      ),
    ]);

    if (dosR.error) {
      zone.innerHTML = `<div class="an-msg err">Impossible de charger les dossiers : ${esc(dosR.error.message)}</div>`;
      return;
    }

    const aujourd = new Date().toISOString().slice(0, 10);
    const statsParDos = {};
    (resR.data || []).forEach(r => {
      const s = (statsParDos[r.dossier_id] ||= { futures: 0, sources: new Set(), maj: null });
      if (r.date_debut >= aujourd) s.futures++;
      if (r.source) s.sources.add(r.source);
      if (r.updated_at && (!s.maj || r.updated_at > s.maj)) s.maj = r.updated_at;
    });
    const liensParDos = {};
    (liensR.data || []).forEach(l => { liensParDos[l.dossier_id] = l; });

    rendre(sb, zone, dosR.data || [], statsParDos, liensParDos);
  }

  function rendre(sb, zone, dossiers, stats, liens) {
    const filtre = zone.dataset.filtre || 'tous';
    const compte = { tous: dossiers.length, publiee: 0, brouillon: 0, pause: 0, retiree: 0 };
    const lignes = dossiers.map(d => ({ d, s: statutAnnonce(d) }));
    lignes.forEach(l => { compte[l.s]++; });
    const visibles = filtre === 'tous' ? lignes : lignes.filter(l => l.s === filtre);

    const bouton = (id, lbl, n) => `<button type="button" class="an-filtre${filtre === id ? ' on' : ''}" data-an-filtre="${id}">${esc(lbl)}<span style="opacity:.6;margin-left:4px">${n}</span></button>`;

    const nbPub = compte.publiee, nbBr = compte.brouillon;
    const nbCal = Object.keys(stats).length;
    const nbSync = Object.values(stats).filter(s => s.maj).length;

    const html = `
<div class="an-wrap">
  <div class="an-note">
    <b>Une annonce par bien.</b> Chaque bien de l'intranet correspond à une annonce individuelle, pilotable séparément.
    L'annonce reste sur le compte du propriétaire (cadre juridique loi Hoguet) — Maison Jayla pilote et voit tout
    depuis cette page mais ne publie pas à sa place. Les liens ci-dessous mènent à chaque plateforme pour vérifier
    ou modifier l'annonce.
  </div>
  <div class="an-bandeau">
    <div class="an-kpis">
      <div class="an-kpi"><b>${dossiers.length}</b><small>Biens au total</small></div>
      <div class="an-kpi"><b>${nbPub}</b><small>Publiées</small></div>
      <div class="an-kpi"><b>${nbBr}</b><small>En préparation</small></div>
      <div class="an-kpi"><b>${nbCal}</b><small>Calendriers reçus</small></div>
      <div class="an-kpi"><b>${nbSync}</b><small>Déjà synchronisés</small></div>
    </div>
    <div class="an-filtres">
      ${bouton('tous', 'Tous', compte.tous)}
      ${bouton('publiee', 'Publiées', compte.publiee)}
      ${bouton('brouillon', 'En préparation', compte.brouillon)}
      ${bouton('pause', 'En pause', compte.pause)}
      ${bouton('retiree', 'Retirées', compte.retiree)}
    </div>
  </div>
  ${visibles.length === 0
    ? `<div class="an-vide">Aucune annonce dans la catégorie « ${esc(STATUTS[filtre]?.label || 'Tous')} ».</div>`
    : `<div class="an-grille">${visibles.map(({ d, s }) => ligneHtml(d, s, stats[d.id], liens[d.id])).join('')}</div>`}
  <div id="an-msg"></div>
</div>`;

    zone.innerHTML = html;

    // Hydratation des vignettes
    if (g.mjPhotos) g.mjPhotos.hydrater(zone);

    // Filtres
    zone.querySelectorAll('[data-an-filtre]').forEach(b => {
      b.addEventListener('click', () => {
        zone.dataset.filtre = b.dataset.anFiltre;
        rendre(sb, zone, dossiers, stats, liens);
      });
    });

    // Menus par ligne
    zone.querySelectorAll('[data-an-menu]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const pop = btn.nextElementSibling;
        zone.querySelectorAll('.an-menu-pop.open').forEach(x => { if (x !== pop) x.classList.remove('open'); });
        pop.classList.toggle('open');
      });
    });
    document.addEventListener('click', () => {
      zone.querySelectorAll('.an-menu-pop.open').forEach(x => x.classList.remove('open'));
    }, { once: true });

    // Changement de statut + ouverture fiche + synchro à la demande
    zone.querySelectorAll('[data-an-statut]').forEach(b => {
      b.addEventListener('click', async () => {
        const dosId = Number(b.dataset.anStatut.split(':')[0]);
        const nouveau = b.dataset.anStatut.split(':')[1];
        await changerStatut(sb, dosId, nouveau, zone);
      });
    });
    zone.querySelectorAll('[data-an-ouvrir]').forEach(b => {
      b.addEventListener('click', () => {
        const dosId = Number(b.dataset.anOuvrir);
        if (typeof g.openDos === 'function') g.openDos(dosId);
      });
    });
    zone.querySelectorAll('[data-an-sync]').forEach(b => {
      b.addEventListener('click', async () => {
        const dosId = Number(b.dataset.anSync);
        await synchroniser(sb, dosId, zone);
      });
    });
  }

  function ligneHtml(dos, s, stats, syncInfo) {
    const info = infosDossier(dos);
    const st = STATUTS[s];
    const vignette = info.couverture
      ? `<img data-mj-photo="${esc(info.couverture)}" alt="${esc(info.nom)}" loading="lazy">`
      : `<span data-ico="maison" aria-hidden="true"></span>`;
    const nbFutures = stats?.futures || 0;
    const nbSources = stats?.sources?.size || 0;
    const majDate = stats?.maj || syncInfo?.synchro_le || null;
    const synchTxt = majDate
      ? `<b>${nbFutures} réservation${nbFutures > 1 ? 's' : ''} à venir</b>Dernière synchro : ${esc(dFr(majDate))}`
      : `<b>Pas encore synchronisé</b>Aucun calendrier reçu`;
    const plateformes = PLATEFORMES.map(p => lienPlateforme(dos, p)).join('');
    const beds24 = lienBeds24(syncInfo);

    // Menu actions selon statut actuel
    const items = [];
    if (s !== 'publiee') items.push(`<button data-an-statut="${dos.id}:publiee">Marquer publiée</button>`);
    if (s !== 'pause')   items.push(`<button data-an-statut="${dos.id}:pause">Mettre en pause</button>`);
    if (s !== 'retiree') items.push(`<button data-an-statut="${dos.id}:retiree" class="danger">Retirer l'annonce</button>`);
    if (s !== 'brouillon') items.push(`<button data-an-statut="${dos.id}:brouillon">Revenir en brouillon</button>`);
    items.push(`<button data-an-sync="${dos.id}">Forcer une synchro</button>`);

    return `
<article class="an-ligne" data-dos="${dos.id}">
  <div class="an-vign">${vignette}</div>
  <div class="an-nom">
    <h3 class="nom"><small>${esc(info.codeMJ)}</small>${esc(info.nom)}</h3>
    <p class="adr">${esc(info.adresse || 'Adresse non renseignée')}</p>
    <div class="an-liens" style="margin-top:6px">${plateformes}${beds24}</div>
  </div>
  <span class="an-badge ${st.cls}" title="${esc(st.texte)}">${esc(st.label)}</span>
  <div class="an-synch">${synchTxt}${nbSources ? `<br><span style="font-size:11px">Sources : ${esc([...stats.sources].join(', '))}</span>` : ''}</div>
  <div class="an-actions">
    <button type="button" class="an-btn" data-an-ouvrir="${dos.id}">Ouvrir la fiche</button>
    <span class="an-menu">
      <button type="button" class="an-btn" data-an-menu="${dos.id}" aria-haspopup="menu" aria-label="Actions sur ${esc(info.nom)}">⋯</button>
      <span class="an-menu-pop">${items.join('')}</span>
    </span>
  </div>
</article>`;
  }

  async function changerStatut(sb, dosId, nouveau, zone) {
    const msg = zone.querySelector('#an-msg');
    msg.innerHTML = '';
    try {
      const { data: d, error: eR } = await sb.from('dossiers').select('data').eq('id', dosId).single();
      if (eR) throw eR;
      const data = { ...(d.data || {}), statutAnnonce: nouveau };
      const { error: eW } = await sb.from('dossiers').update({ data }).eq('id', dosId);
      if (eW) throw eW;
      msg.innerHTML = `<div class="an-msg ok">Statut mis à jour : ${esc(STATUTS[nouveau].label)}.</div>`;
      // Recharge la vue
      await charger(sb);
    } catch (e) {
      msg.innerHTML = `<div class="an-msg err">Impossible de changer le statut : ${esc(e.message || e)}</div>`;
    }
  }

  async function synchroniser(sb, dosId, zone) {
    const msg = zone.querySelector('#an-msg');
    msg.innerHTML = '<div class="an-msg">Synchronisation en cours…</div>';
    try {
      // Si la fonction de synchro iCal maison existe (refreshCal), on la déclenche
      if (typeof g.refreshCal === 'function') {
        await g.refreshCal(dosId);
      }
      msg.innerHTML = `<div class="an-msg ok">Synchronisation déclenchée.</div>`;
      await charger(sb);
    } catch (e) {
      msg.innerHTML = `<div class="an-msg err">Synchronisation impossible : ${esc(e.message || e)}</div>`;
    }
  }

  g.MJAnnonces = { charger };
})(window);
