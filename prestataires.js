// ══ PRESTATAIRES MÉNAGE — module commun (cohote.html et index.html), 05/12 ══
// Co-hôte : prestataire attitré par logement, suivi des ménages (accepté / refusé / sans réponse) et réattribution,
//           inscription d'un prestataire (fiche « en attente » jusqu'à validation par la direction), annuaire partagé.
// Admin   : en plus, validation des fiches et des documents (SIRET, URSSAF, RC pro, RIB) déposés dans le coffre privé.
// Règles d'accès en base (RLS + fonctions) ; ici toutes les valeurs affichées passent par esc().
// Règle « sans réponse » (Mélanie, 05/12) : 24 h pour répondre ; si le ménage a lieu dans moins de 48 h, l'alerte est immédiate.
(function (g) {
  const SEAU = 'prestataires-docs';
  const DOCS = { siret: 'SIRET', urssaf: 'URSSAF', rc_pro: 'RC pro' }; // RIB retiré le 7/12 (minimisation : Stripe le recueille)
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fr = d => d ? new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
  const H = 3600e3;
  let ctx = null;

  function style() {
    if (document.getElementById('pr-style')) return;
    const s = document.createElement('style'); s.id = 'pr-style';
    s.textContent = `.pr{display:flex;flex-direction:column;gap:10px}
.pr h2{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--ink3,#6E4E55);margin:18px 0 4px;font-weight:600}
.pr-c{background:var(--surface,#FBF8F3);border:1px solid var(--border,#EAE1D6);border-radius:12px;padding:12px 14px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px 12px;align-items:center}
.pr-c.alerte{border-color:#A33A2E;box-shadow:0 0 0 1px #A33A2E inset}
.pr-c h3{margin:0;font-size:15px}.pr-c p{margin:2px 0 0;font-size:13px;color:var(--ink3,#6E4E55)}
.pr-b{display:inline-block;font-size:12px;padding:3px 10px;border-radius:20px;background:#FBF3DD;color:#7D6139;white-space:nowrap}
.pr-b.ok{background:#E8F5EE;color:#2D6A4F}.pr-b.ko{background:#FBEDEB;color:#A33A2E}
.pr-a{display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:flex-end}
.pr select,.pr input{padding:9px 10px;border:1px solid var(--border,#EAE1D6);border-radius:8px;background:#fff;font:inherit;font-size:14px;min-height:42px;max-width:100%}
.pr-f{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px}
.pr-v{color:var(--ink3,#6E4E55);font-size:13px;padding:6px 2px}.pr-m{font-size:13px;min-height:18px}
.pr-docs{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px}
@media (max-width:560px){.pr-c{grid-template-columns:minmax(0,1fr)}.pr-a{justify-content:flex-start}}`;
    document.head.appendChild(s);
  }

  // Ménage sans réponse : plus de 24 h après la proposition, ou ménage dans moins de 48 h.
  function enAlerte(m) {
    if (m.annule || m.statut !== 'planifie') return false;
    if (m.reponse === 'refusee') return true;
    if (m.reponse !== 'attente') return false;
    const maintenant = Date.now();
    const prop = m.propose_le ? Date.parse(m.propose_le) : maintenant;
    const quand = Date.parse(m.date + 'T11:00:00');
    return maintenant - prop > 24 * H || quand - maintenant < 48 * H;
  }
  function badge(m) {
    if (m.reponse === 'acceptee') return '<span class="pr-b ok">Accepté</span>';
    if (m.reponse === 'refusee') return '<span class="pr-b ko">Refusé</span>';
    if (enAlerte(m)) return '<span class="pr-b ko">Sans réponse</span>';
    return '<span class="pr-b">En attente</span>';
  }

  async function charger(sb, zoneId, biens, opts) {
    const zone = document.getElementById(zoneId); if (!zone) return;
    style(); ctx = { sb, zoneId, biens, admin: !!(opts && opts.admin), espace: (opts && opts.espace) || ((opts && opts.admin) ? 'admin' : 'cohote') };
    try { const { data } = await sb.auth.getUser(); ctx.moi = data && data.user && data.user.id; } catch (e) {}
    zone.innerHTML = '<div class="pr-v">Chargement…</div>';
    const liste = (biens() || []).filter(b => b.id);
    const ids = liste.map(b => String(b.id));
    const auj = new Date().toISOString().slice(0, 10);
    const [p, a, m, d, pl, prel, reg, fa] = await Promise.all([
      sb.from('prestataires').select('id, nom, entreprise, email, telephone, siret, statut, motif, cree_par, user_id, created_at').order('nom'),
      sb.from('logement_prestataire').select('dossier_id, prestataire_id, prix'),
      ids.length ? sb.from('menages_proprio').select('id, dossier_id, date, heure, statut, reponse, motif_refus, propose_le, prestataire_uuid, prestataire_nom, annule, source, cout')
        .in('dossier_id', ids).gte('date', auj).order('date') : Promise.resolve({ data: [] }),
      ctx.admin ? sb.from('prestataire_documents').select('id, prestataire_id, type, chemin, statut, motif, created_at, date_document, expire_le, verifie_le').order('created_at', { ascending: false }) : Promise.resolve({ data: [] }),
      sb.from('plafonds_menage').select('dossier_id, plafond, devise'),
      ctx.admin ? sb.from('prelevements').select('id, dossier_id, prestataire_nom, montant_menage, frais, total, devise, statut, erreur').order('avis_le', { ascending: false }).limit(30) : Promise.resolve({ data: [] }),
      ctx.admin ? sb.from('paiement_reglages').select('frais_taux, frais_min, delai_jours, actif').maybeSingle() : Promise.resolve({ data: null }),
      sb.from('factures_prestataire').select('id, numero, dossier_id, date_prestation, montant_ttc, devise, statut, emetteur, contestation, acceptation').order('date_emission', { ascending: false }).limit(30),
    ]);
    if (p.error || a.error || m.error) { zone.innerHTML = '<div class="pr-v">Prestataires indisponibles pour le moment (mise à jour de la base en attente).</div>'; return; }
    Object.assign(ctx, { prest: p.data || [], attitres: a.data || [], menages: (m.data || []).filter(x => !x.annule), docs: d.data || [], liste, plafonds: pl.data || [], factures: fa.data || [], prelevements: prel.data || [], reglages: reg.data || {} });
    rendre();
  }

  const SYM = { EUR: '€', USD: '$', GBP: '£' };
  const euros = (v, dev) => v == null || v === '' ? '' : Number(v).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' ' + (SYM[dev] || dev || '€');
  const plafondDe = id => (ctx.plafonds || []).find(x => String(x.dossier_id) === String(id));
  function nomBien(id) { const b = ctx.liste.find(x => String(x.id) === String(id)); return b ? b.nom : 'Logement'; }
  function optionsValides(sel) {
    return '<option value="">Choisir…</option>' + ctx.prest.filter(p => p.statut === 'valide')
      .map(p => `<option value="${esc(p.id)}"${p.id === sel ? ' selected' : ''}>${esc(p.entreprise || p.nom)}</option>`).join('');
  }

  function rendre() {
    const z = document.getElementById(ctx.zoneId); if (!z) return;
    const alertes = ctx.menages.filter(enAlerte);
    let h = '<div class="pr">';
    if (alertes.length) h += `<div class="pr-b ko" style="white-space:normal;padding:10px 12px;border-radius:10px">${alertes.length} ménage${alertes.length > 1 ? 's' : ''} à réattribuer : refusé ou sans réponse.</div>`;

    h += '<h2>Ménages à venir</h2>';
    h += ctx.menages.length ? ctx.menages.map(m => `<div class="pr-c${enAlerte(m) ? ' alerte' : ''}">
        <div><h3>${esc(fr(m.date))} · ${esc(nomBien(m.dossier_id))}</h3>
        <p>${esc(m.prestataire_nom || 'Aucun prestataire')}${m.cout != null ? ' · ' + esc(euros(m.cout, (plafondDe(m.dossier_id) || {}).devise)) : ''} ${badge(m)}${m.motif_refus ? ' · ' + esc(m.motif_refus) : ''}</p></div>
        <div class="pr-a">${m.statut === 'planifie' && m.reponse !== 'acceptee' ? `<select aria-label="Autre prestataire" data-pr-re="${esc(m.id)}">${optionsValides(null)}</select>` : ''}</div>
      </div>`).join('') : '<div class="pr-v">Aucun ménage à venir. Ils se créent tout seuls après chaque départ, dès qu\'un prestataire attitré est choisi.</div>';

    // Décision de Mélanie du 3/12 : la co-hôte ajoute elle-même un ménage (hors départ automatique), sous le plafond.
    h += `<h2>Ajouter un ménage</h2>
      <form class="pr-c" id="pr-ajout" style="grid-template-columns:1fr" novalidate>
        <div class="pr-f">
          <select name="dossier" required aria-label="Logement"><option value="">Logement…</option>${ctx.liste.map(b => `<option value="${esc(b.id)}">${esc(b.nom)}</option>`).join('')}</select>
          <input name="date" type="date" required aria-label="Date" min="${new Date().toISOString().slice(0, 10)}">
          <input name="heure" type="time" value="11:00" aria-label="Heure">
          <select name="prestataire" aria-label="Prestataire">${optionsValides(null)}</select>
          <input name="prix" type="number" min="1" step="0.5" placeholder="Prix" aria-label="Prix">
          <input name="notes" maxlength="300" placeholder="Note (facultatif)" aria-label="Note">
        </div>
        <div class="pr-a" style="justify-content:space-between"><span class="pr-m" id="pr-ajout-msg" role="status"></span><button class="btn btn-primary btn-sm" type="submit">Ajouter</button></div>
      </form>`;

    h += '<h2>Prestataire attitré, prix et plafond</h2>';
    h += ctx.liste.length ? ctx.liste.map(b => {
      const at = ctx.attitres.find(x => String(x.dossier_id) === String(b.id));
      const pf = plafondDe(b.id), dev = (pf && pf.devise) || b.devise || 'EUR';
      const plaf = ctx.admin
        ? `<label style="display:flex;align-items:center;gap:6px;font-size:13px">Plafond propriétaire <input type="number" min="1" max="5000" step="0.5" style="width:90px" value="${pf ? esc(pf.plafond) : ''}" data-pr-plaf="${esc(b.id)}" aria-label="Plafond du ménage pour ${esc(b.nom)}"> ${esc(SYM[dev] || dev)}</label>`
        : `<span class="pr-b${pf ? '' : ' ko'}">${pf ? 'Plafond propriétaire : ' + esc(euros(pf.plafond, dev)) : 'Plafond à saisir par la direction'}</span>`;
      return `<div class="pr-c"><div><h3>${esc(b.nom)}</h3><p>Reçoit automatiquement le ménage après chaque départ, au prix convenu (jamais au-dessus du plafond).</p></div>
        <div class="pr-a" style="flex-direction:column;align-items:flex-end">${plaf}
          <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">
          <select aria-label="Prestataire attitré de ${esc(b.nom)}" data-pr-at="${esc(b.id)}">${optionsValides(at && at.prestataire_id)}</select>
          <input type="number" min="1" step="0.5" style="width:90px" placeholder="Prix" value="${at && at.prix != null ? esc(at.prix) : ''}" data-pr-prix="${esc(b.id)}" aria-label="Prix du ménage pour ${esc(b.nom)}" ${pf ? `max="${esc(pf.plafond)}"` : 'disabled title="Plafond à saisir d\'abord"'}>
          <button class="btn btn-primary btn-sm" data-pr-at-ok="${esc(b.id)}">Enregistrer</button></div></div></div>`;
    }).join('') : '<div class="pr-v">Aucun logement.</div>';

    const enAtt = ctx.prest.filter(p => p.statut === 'en_attente');
    if (ctx.admin && enAtt.length) {
      h += '<h2>À valider par la direction</h2>';
      h += enAtt.map(p => {
        const ds = ctx.docs.filter(d => d.prestataire_id === p.id);
        const parType = Object.keys(DOCS).map(t => { const d = ds.find(x => x.type === t); return { t, d }; });
        const complet = parType.every(x => x.d && x.d.statut === 'valide');
        return `<div class="pr-c"><div><h3>${esc(p.entreprise || p.nom)}</h3><p>${esc(p.nom)} · ${esc(p.email)}${p.telephone ? ' · ' + esc(p.telephone) : ''}${p.siret ? ' · SIRET ' + esc(p.siret) : ''}</p></div>
          <div class="pr-a"><button class="btn btn-primary btn-sm" data-pr-val="${esc(p.id)}" ${complet ? '' : 'disabled title="Validez d\'abord les 3 documents"'}>Valider</button>
          <button class="btn btn-outline btn-sm" data-pr-ref="${esc(p.id)}">Refuser</button></div>
          <div class="pr-docs">${parType.map(({ t, d }) => !d ? `<span class="pr-b ko">${DOCS[t]} manquant</span>`
            : `<span class="pr-b ${d.statut === 'valide' ? 'ok' : d.statut === 'refuse' ? 'ko' : ''}">${DOCS[t]}</span>
               <button class="btn btn-outline btn-sm" data-pr-voir="${esc(d.chemin)}">Voir</button>
               ${d.statut === 'depose' ? `<button class="btn btn-outline btn-sm" data-pr-dok="${esc(d.id)}" data-pr-type="${esc(d.type)}">OK</button><button class="btn btn-outline btn-sm" data-pr-dko="${esc(d.id)}">Refuser</button>` : ''}`).join(' ')}</div></div>`;
      }).join('');
    }

    // Nouveaux dépôts (attestation Urssaf tous les six mois, assurance à l'échéance) des prestataires déjà validés.
    const aVerifier = ctx.admin ? ctx.docs.filter(d => d.statut === 'depose' && DOCS[d.type] && ctx.prest.some(p => p.id === d.prestataire_id && p.statut !== 'en_attente')) : [];
    if (aVerifier.length) {
      h += '<h2>Documents à vérifier</h2>';
      h += aVerifier.map(d => { const p = ctx.prest.find(x => x.id === d.prestataire_id);
        return `<div class="pr-c"><div><h3>${esc(p.entreprise || p.nom)} · ${DOCS[d.type]}</h3><p>Déposé le ${esc(fr(d.created_at.slice(0, 10)))}${d.date_document ? ' · attestation du ' + esc(fr(d.date_document)) : ''}</p></div>
          <div class="pr-a"><button class="btn btn-outline btn-sm" data-pr-voir="${esc(d.chemin)}">Voir</button>
          <button class="btn btn-outline btn-sm" data-pr-dok="${esc(d.id)}" data-pr-type="${esc(d.type)}">OK</button><button class="btn btn-outline btn-sm" data-pr-dko="${esc(d.id)}">Refuser</button></div></div>`; }).join('');
    }

    // Prélèvements des ménages (MODE TEST) : direction seulement ; remboursement = frais Maison Jayla remboursés aussi.
    if (ctx.admin) {
      const ST = { prevu: 'Prévu', envoye: 'En cours', reussi: 'Prélevé', echoue: 'Échec', rembourse: 'Remboursé', conteste: 'Contesté' };
      const rg = ctx.reglages || {};
      h += `<h2>Prélèvements des ménages <span class="pr-b">Mode test</span></h2>
        <div class="pr-v">Frais d'intermédiation : ${esc(String(rg.frais_taux ?? '—'))} % du prix du ménage, minimum ${esc(String(rg.frais_min ?? '—'))} · prélèvement au plus tôt ${esc(String(rg.delai_jours ?? 2))} jours après l'avis · ${rg.actif ? 'lancement automatique ACTIF' : 'lancement automatique désactivé'}</div>`;
      h += (ctx.prelevements || []).length ? ctx.prelevements.map(x => `<div class="pr-c"><div><h3>${esc(nomBien(x.dossier_id))} · ${esc(euros(x.total, x.devise))}</h3>
          <p>Ménage ${esc(euros(x.montant_menage, x.devise))} (${esc(x.prestataire_nom || '')}) + frais ${esc(euros(x.frais, x.devise))} · <span class="pr-b ${x.statut === 'reussi' ? 'ok' : /echoue|conteste/.test(x.statut) ? 'ko' : ''}">${ST[x.statut] || esc(x.statut)}</span>${x.erreur ? ' · ' + esc(x.erreur) : ''}</p></div>
          <div class="pr-a">${x.statut === 'reussi' ? `<button class="btn btn-outline btn-sm" data-pr-rembourser="${esc(x.id)}">Rembourser</button>` : ''}</div></div>`).join('')
        : '<div class="pr-v">Aucun prélèvement. Il est créé quand le prestataire accepte sa facture.</div>';
    }

    h += '<h2>Factures des prestataires</h2>';
    h += ctx.factures.length ? ctx.factures.map(f => `<div class="pr-c"><div><h3>${esc(f.numero)} · ${esc(euros(f.montant_ttc, f.devise))}</h3>
        <p>${esc((f.emetteur || {}).entreprise || (f.emetteur || {}).nom || '')} · ${esc(nomBien(f.dossier_id))} · ménage du ${esc(fr(f.date_prestation))}
          · <span class="pr-b ${{ a_accepter: '', emise: 'ok', payee: 'ok', contestee: 'ko', annulee: 'ko' }[f.statut] || ''}">${{ a_accepter: 'À accepter par le prestataire', emise: 'Acceptée' + (f.acceptation === 'tacite' ? ' (tacite)' : ''), payee: 'Payée', contestee: 'Contestée', annulee: 'Annulée' }[f.statut] || esc(f.statut)}</span></p>
        ${f.statut === 'contestee' && f.contestation ? `<p>Motif du prestataire : ${esc(f.contestation)}</p>` : ''}</div>
        <div class="pr-a"><a class="btn btn-outline btn-sm" href="facture.html?id=${encodeURIComponent(f.id)}&espace=${ctx.espace}" target="_blank" rel="noopener">Voir</a>
        ${ctx.admin && f.statut === 'contestee' ? `<button class="btn btn-outline btn-sm" data-pr-fannule="${esc(f.id)}">Annuler la facture</button>` : ''}</div></div>`).join('')
      : '<div class="pr-v">Aucune facture. Elle est éditée automatiquement au nom du prestataire quand le rapport de ménage est validé.</div>';

    h += '<h2>Annuaire des prestataires</h2>';
    h += ctx.prest.length ? ctx.prest.filter(p => ctx.admin || p.statut === 'valide' || p.statut === 'en_attente').map(p => `<div class="pr-c">
        <div><h3>${esc(p.entreprise || p.nom)}</h3><p>${esc(p.nom)}${p.telephone ? ' · ' + esc(p.telephone) : ''}</p></div>
        <div class="pr-a"><span class="pr-b ${p.statut === 'valide' ? 'ok' : p.statut === 'en_attente' ? '' : 'ko'}">${{ valide: 'Validé', en_attente: 'En vérification', refuse: 'Refusé', suspendu: 'Suspendu' }[p.statut]}</span>
        ${!p.user_id && p.statut === 'en_attente' ? '<span class="pr-b">Compte non activé</span>' : ''}
        ${!p.user_id && ['en_attente', 'valide'].includes(p.statut) && (ctx.admin || p.cree_par === ctx.moi) ? `<button class="btn btn-outline btn-sm" data-pr-inv="${esc(p.id)}">Renvoyer l'invitation</button>` : ''}
        ${ctx.admin && p.statut === 'valide' ? `<button class="btn btn-outline btn-sm" data-pr-sus="${esc(p.id)}">Suspendre</button>` : ''}</div></div>`).join('')
      : '<div class="pr-v">Aucun prestataire pour le moment.</div>';

    h += `<h2>Inscrire un prestataire</h2>
      <form class="pr-c" id="pr-form" style="grid-template-columns:1fr" novalidate>
        <div class="pr-f">
          <input name="nom" placeholder="Nom et prénom" required maxlength="120" aria-label="Nom et prénom">
          <input name="entreprise" placeholder="Entreprise (facultatif)" maxlength="160" aria-label="Entreprise">
          <input name="email" type="email" placeholder="E-mail" required aria-label="E-mail">
          <input name="telephone" type="tel" placeholder="Téléphone" maxlength="30" aria-label="Téléphone">
          <input name="siret" inputmode="numeric" placeholder="SIRET (14 chiffres)" maxlength="17" aria-label="SIRET">
        </div>
        <div class="pr-a" style="justify-content:space-between"><span class="pr-m" id="pr-msg" role="status"></span><button class="btn btn-primary btn-sm" type="submit">Inscrire</button></div>
        <p>Le prestataire reçoit aussitôt un e-mail d'invitation : il choisit son mot de passe puis dépose ses 3 documents et accepte son contrat. La direction valide, puis il apparaît dans l'annuaire.</p>
      </form>`;
    z.innerHTML = h + '</div>';
  }

  async function inviter(id) {
    const { data, error } = await ctx.sb.functions.invoke('inviter-prestataire', { body: { prestataire_id: id } });
    if (data && data.ok) return 'Invitation envoyée par e-mail au prestataire.';
    let m = data && data.erreur;
    if (!m && error && error.context && error.context.json) { try { m = (await error.context.json()).erreur; } catch (e) {} }
    return m || 'L\'invitation n\'a pas pu être envoyée. Réessayez avec « Renvoyer l\'invitation ».';
  }

  async function agir(fn, ok) {
    const { error } = await fn();
    if (error) { alert(String(error.message || 'Action impossible').replace(/^.*?:\s*/, '')); return; }
    if (ok) ok();
    charger(ctx.sb, ctx.zoneId, ctx.biens, { admin: ctx.admin });
  }

  document.addEventListener('change', e => {
    if (!ctx) return;
    const pf = e.target.closest('[data-pr-plaf]');
    if (pf) {
      const v = Number(pf.value), d = Number(pf.dataset.prPlaf);
      if (!(v > 0) || !ctx.liste || Number((plafondDe(d) || {}).plafond) === v) return;
      const dev = ((plafondDe(d) || {}).devise) || (ctx.liste.find(b => String(b.id) === String(d)) || {}).devise || 'EUR';
      return agir(() => ctx.sb.from('plafonds_menage').upsert({ dossier_id: d, plafond: v, devise: dev, maj: new Date().toISOString() }));
    }
    const re = e.target.closest('[data-pr-re]');
    if (re && re.value) {
      const m = ctx.menages.find(x => x.id === re.dataset.prRe) || {};
      const at = ctx.attitres.find(x => String(x.dossier_id) === String(m.dossier_id) && x.prestataire_id === re.value);
      const pfm = plafondDe(m.dossier_id);
      const saisi = prompt(`Prix convenu avec ce prestataire${pfm ? ' (plafond ' + euros(pfm.plafond, pfm.devise) + ')' : ''} :`, at && at.prix != null ? at.prix : (m.cout ?? ''));
      if (saisi === null) { re.value = ''; return; }
      const prix = saisi === '' ? null : Number(String(saisi).replace(',', '.'));
      return agir(() => ctx.sb.rpc('reattribuer_menage', { p_id: re.dataset.prRe, p_prestataire: re.value, p_prix: prix }));
    }
  });

  document.addEventListener('click', async e => {
    if (!ctx) return;
    const b = e.target.closest('[data-pr-val],[data-pr-ref],[data-pr-sus],[data-pr-dok],[data-pr-dko],[data-pr-voir],[data-pr-inv],[data-pr-at-ok]');
    if (!b) return;
    const sb = ctx.sb;
    if (b.dataset.prAtOk) {
      const d = Number(b.dataset.prAtOk), z = document.getElementById(ctx.zoneId);
      const sel = z.querySelector(`[data-pr-at="${d}"]`), px = z.querySelector(`[data-pr-prix="${d}"]`);
      if (!sel.value) return agir(() => sb.from('logement_prestataire').delete().eq('dossier_id', d));
      const prix = px.value === '' ? null : Number(px.value);
      const pfd = plafondDe(d);
      if (prix != null && pfd && prix > Number(pfd.plafond)) { alert('Prix au-dessus du plafond fixé par le propriétaire (' + euros(pfd.plafond, pfd.devise) + ' maximum).'); return; }
      return agir(() => sb.from('logement_prestataire').upsert({ dossier_id: d, prestataire_id: sel.value, prix, maj: new Date().toISOString() }), () => alert('Enregistré. Les ménages à venir sont mis à jour.'));
    }
    if (b.dataset.prInv) {
      b.disabled = true;
      const r = await inviter(b.dataset.prInv);
      b.disabled = false; alert(r); return;
    }
    if (b.dataset.prVoir) {
      const { data } = await sb.storage.from(SEAU).createSignedUrl(b.dataset.prVoir, 60);
      if (data && data.signedUrl) window.open(data.signedUrl, '_blank', 'noopener'); else alert('Document introuvable.');
      return;
    }
    if (b.dataset.prVal) return agir(() => sb.from('prestataires').update({ statut: 'valide', motif: null, valide_le: new Date().toISOString() }).eq('id', b.dataset.prVal));
    if (b.dataset.prSus) { if (!confirm('Suspendre ce prestataire ? Il ne recevra plus de ménages.')) return; return agir(() => sb.from('prestataires').update({ statut: 'suspendu' }).eq('id', b.dataset.prSus)); }
    if (b.dataset.prRef) { const m = prompt('Motif du refus (visible par le prestataire) :'); if (m === null) return; return agir(() => sb.from('prestataires').update({ statut: 'refuse', motif: m.slice(0, 500) }).eq('id', b.dataset.prRef)); }
    // Contrat, article 7.5 : une facture contestée est corrigée ou annulée par Maison Jayla.
    if (b.dataset.prRembourser) {
      if (!confirm('Rembourser ce ménage au propriétaire ? Les frais d\'intermédiation de Maison Jayla sont remboursés aussi.')) return;
      return agir(async () => { const { data, error } = await sb.functions.invoke('paiement-menage', { body: { action: 'rembourser', prelevement_id: b.dataset.prRembourser } });
        return { error: error || (data && data.erreur ? { message: data.erreur } : null) }; });
    }
    if (b.dataset.prFannule) { if (!confirm('Annuler cette facture ? Le numéro reste dans la série, marqué « annulée ».')) return;
      return agir(() => sb.from('factures_prestataire').update({ statut: 'annulee' }).eq('id', b.dataset.prFannule)); }
    if (b.dataset.prDok) {
      // Attestation Urssaf : authenticité contrôlée avec le code de vérification imprimé, sur urssaf.fr (date du contrôle gardée).
      if (b.dataset.prType === 'urssaf' && !confirm("Avez-vous contrôlé l'authenticité de l'attestation avec son code de vérification sur urssaf.fr ?")) return;
      return agir(() => sb.from('prestataire_documents').update({ statut: 'valide', motif: null, verifie_le: new Date().toISOString() }).eq('id', b.dataset.prDok));
    }
    if (b.dataset.prDko) { const m = prompt('Motif (visible par le prestataire) :'); if (m === null) return; return agir(() => sb.from('prestataire_documents').update({ statut: 'refuse', motif: m.slice(0, 500) }).eq('id', b.dataset.prDko)); }
  });

  document.addEventListener('submit', async e => {
    if (ctx && e.target.id === 'pr-ajout') {
      e.preventDefault();
      const f = new FormData(e.target), msg = document.getElementById('pr-ajout-msg');
      const dos = String(f.get('dossier') || ''), date = String(f.get('date') || ''), pres = String(f.get('prestataire') || '');
      const prix = f.get('prix') === '' ? null : Number(f.get('prix'));
      if (!dos || !date) { msg.textContent = 'Logement et date obligatoires.'; return; }
      const pfd = plafondDe(dos);
      if (prix != null && pfd && prix > Number(pfd.plafond)) { msg.textContent = 'Au-dessus du plafond (' + euros(pfd.plafond, pfd.devise) + ').'; return; }
      const p = ctx.prest.find(x => x.id === pres);
      const { error } = await ctx.sb.from('menages_proprio').insert({ dossier_id: dos, date, heure: String(f.get('heure') || '11:00'), statut: 'planifie', type: 'menage', source: 'manuel',
        prestataire_uuid: p ? p.id : null, prestataire_id: p ? p.id : null, prestataire_nom: p ? (p.entreprise || p.nom) : null,
        reponse: p ? 'attente' : null, propose_le: p ? new Date().toISOString() : null, cout: prix, notes: String(f.get('notes') || '').trim() || null });
      if (error) { msg.textContent = String(error.message || 'Ajout impossible.').replace(/^.*?:\s*/, ''); return; }
      charger(ctx.sb, ctx.zoneId, ctx.biens, { admin: ctx.admin, espace: ctx.espace });
      return;
    }
    if (!ctx || e.target.id !== 'pr-form') return;
    e.preventDefault();
    const f = new FormData(e.target), msg = document.getElementById('pr-msg');
    const v = k => String(f.get(k) || '').trim();
    const siret = v('siret').replace(/\s/g, '');
    if (v('nom').length < 2 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v('email'))) { msg.textContent = 'Nom et e-mail obligatoires.'; return; }
    if (siret && !/^\d{14}$/.test(siret)) { msg.textContent = 'Le SIRET compte 14 chiffres.'; return; }
    const { data: { user } } = await ctx.sb.auth.getUser();
    const id = crypto.randomUUID();
    const { error } = await ctx.sb.from('prestataires').insert({ id, nom: v('nom'), entreprise: v('entreprise') || null, email: v('email').toLowerCase(),
      telephone: v('telephone') || null, siret: siret || null, cree_par: user && user.id });
    if (error) { msg.textContent = /duplicate|unique/i.test(error.message) ? 'Ce prestataire est déjà inscrit.' : 'Inscription impossible.'; return; }
    msg.textContent = 'Inscrit. Envoi de l\'invitation…';
    alert(await inviter(id));
    charger(ctx.sb, ctx.zoneId, ctx.biens, { admin: ctx.admin });
  });

  g.MJPrestataires = { charger, enAlerte };
})(window);
