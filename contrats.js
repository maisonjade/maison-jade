// ══ CONTRATS VOYAGEURS — module commun (index.html et cohote.html), 02/12 ══
// Liste des réservations directes (table reservations_directes, règles RLS : admin = tout, co-hôte = ses logements)
// et dépôt du contrat signé dans le coffre privé « contrats-voyageurs » (<dossier>/<réservation>-<horodatage>.<ext>).
// Le dépôt est enregistré par la fonction deposer_contrat(), qui prévient l'administration (cloche de l'intranet).
// Consultation par lien signé valable 60 secondes. Toutes les valeurs affichées passent par esc().
(function (g) {
  const SEAU = 'contrats-voyageurs';
  const TYPES = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' };
  const SYM = { EUR: '€', USD: '$', GBP: '£', AED: 'AED', TZS: 'TSh' };
  const STATUT = { a_etablir: ['À déposer', 'warn'], envoye: ['Envoyé au voyageur', 'warn'], depose: ['Reçu par Maison Jayla', 'ok'], signe: ['Signé', 'ok'] };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fr = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  let ctx = null;

  function style() {
    if (document.getElementById('ct-style')) return;
    const s = document.createElement('style'); s.id = 'ct-style';
    s.textContent = `.ct{display:flex;flex-direction:column;gap:12px}
.ct-carte{background:var(--surface,#FBF8F3);border:1px solid var(--border,#EAE1D6);border-radius:12px;padding:14px 16px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px 16px;align-items:center}
.ct-carte h3{margin:0;font-size:15px}.ct-carte p{margin:2px 0 0;font-size:13px;color:var(--ink3,#6E4E55)}
.ct-badge{display:inline-block;font-size:12px;padding:3px 10px;border-radius:20px;background:#FBF3DD;color:#7D6139}.ct-badge.ok{background:#E8F5EE;color:#2D6A4F}
.ct-act{display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:flex-end}
.ct-vide{color:var(--ink3,#6E4E55);font-size:13px;padding:8px}.ct-msg{font-size:13px}
@media (max-width:560px){.ct-carte{grid-template-columns:minmax(0,1fr)}.ct-act{justify-content:flex-start}}`;
    document.head.appendChild(s);
  }

  async function charger(sb, zoneId, nomBien) {
    const zone = document.getElementById(zoneId); if (!zone) return;
    style(); ctx = { sb, zoneId, nomBien };
    zone.innerHTML = '<div class="ct-vide">Chargement des réservations directes…</div>';
    const { data, error } = await sb.from('reservations_directes')
      .select('id, dossier_id, arrivee, depart, voyageur_prenom, voyageur_nom, prix_total, devise, paiement, paiement_note, contrat_statut, contrat_path, contrat_depose_le')
      .order('arrivee', { ascending: true });
    if (error) { zone.innerHTML = `<div class="ct-vide">Lecture impossible : ${esc(error.message)}</div>`; return; }
    if (!data || !data.length) { zone.innerHTML = '<div class="ct-vide">Aucune réservation directe pour le moment. Elles se créent depuis le Calendrier (« ＋ Réservation directe »).</div>'; return; }
    zone.innerHTML = '<div class="ct">' + data.map(r => {
      const [lib, cls] = STATUT[r.contrat_statut] || STATUT.a_etablir;
      const prix = Number(r.prix_total).toLocaleString('fr-FR') + ' ' + (SYM[r.devise] || r.devise || '€');
      const paiement = r.paiement === 'autre' ? 'Paiement : ' + (r.paiement_note || 'autre') : 'Paiement en une fois';
      return `<div class="ct-carte" data-ct="${r.id}">
        <div><h3>${esc(nomBien ? nomBien(r.dossier_id) : 'Logement')} · ${esc([r.voyageur_prenom, r.voyageur_nom].filter(Boolean).join(' '))}</h3>
          <p>Du ${esc(fr(r.arrivee))} au ${esc(fr(r.depart))} · ${esc(prix)} · ${esc(paiement)}</p>
          <p><span class="ct-badge ${cls}">${esc(lib)}</span>${r.contrat_depose_le ? ' le ' + esc(new Date(r.contrat_depose_le).toLocaleDateString('fr-FR')) : ''}</p>
          <p class="ct-msg" role="status" id="ct-msg-${r.id}"></p></div>
        <div class="ct-act">
          ${r.contrat_path ? `<button type="button" class="btn btn-ghost btn-sm" data-ct-voir="${r.id}" data-path="${esc(r.contrat_path)}">Voir le contrat</button>` : ''}
          <label class="btn btn-primary btn-sm" style="cursor:pointer">${r.contrat_path ? 'Remplacer' : 'Déposer le contrat signé'}
            <input type="file" accept="application/pdf,image/jpeg,image/png" data-ct-fichier="${r.id}" data-dos="${r.dossier_id}" style="display:none"></label>
        </div></div>`;
    }).join('') + '</div><p class="ct-vide">Formats acceptés : PDF, JPG ou PNG, 10 Mo maximum. Le contrat est rangé dans un coffre privé et Maison Jayla est prévenue à chaque dépôt.</p>';
  }

  async function deposer(input) {
    const id = Number(input.dataset.ctFichier), dos = input.dataset.dos, f = input.files && input.files[0];
    const msg = document.getElementById('ct-msg-' + id);
    if (!f) return;
    const ext = TYPES[f.type];
    if (!ext) { msg.textContent = 'Format refusé : PDF, JPG ou PNG.'; return; }
    if (f.size > 10 * 1024 * 1024) { msg.textContent = 'Fichier trop lourd (10 Mo maximum).'; return; }
    msg.textContent = 'Envoi du contrat…';
    const chemin = `${dos}/${id}-${Date.now()}.${ext}`;
    const up = await ctx.sb.storage.from(SEAU).upload(chemin, f, { contentType: f.type, upsert: false });
    if (up.error) { msg.textContent = 'Envoi impossible : ' + up.error.message; return; }
    const r = await ctx.sb.rpc('deposer_contrat', { p_id: id, p_path: chemin });
    if (r.error) { msg.textContent = 'Enregistrement impossible : ' + r.error.message; return; }
    if (typeof g.showToast === 'function') g.showToast('✅ Contrat déposé : Maison Jayla est prévenue');
    charger(ctx.sb, ctx.zoneId, ctx.nomBien);
  }

  async function voir(btn) {
    const { data, error } = await ctx.sb.storage.from(SEAU).createSignedUrl(btn.dataset.path, 60);
    if (error || !data) { alert('Ouverture impossible : ' + (error ? error.message : '')); return; }
    window.open(data.signedUrl, '_blank', 'noopener');
  }

  document.addEventListener('change', e => { if (e.target && e.target.matches && e.target.matches('[data-ct-fichier]')) deposer(e.target); });
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-ct-voir]'); if (b) voir(b); });

  g.MJContrats = { charger };
})(window);
