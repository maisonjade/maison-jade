// ══ CHANNEL MANAGER (Beds24) — module commun (index.html et cohote.html) ══
// Affichage en LECTURE SEULE de ce que Beds24 renvoie pour le logement CDG Escale - Studio (371417) :
// fiche, réservations, calendrier des disponibilités et des prix.
// Les données passent par l'Edge Function « beds24-lecture » : le jeton Beds24 reste côté serveur
// (coffre Supabase), le navigateur n'envoie que la session de l'utilisateur connecté.
// Aucune écriture vers Beds24 depuis cette page. Toutes les valeurs affichées passent par esc().
(function (g) {
  const FONCTION = 'https://lvfncstosaaqgtfozthw.supabase.co/functions/v1/beds24-lecture';
  const CLE_PUBLIQUE = 'sb_publishable_UrB6X04fyAOhnN7aHropFQ_mwubBip2';
  const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  const STATUTS = { confirmed: 'Confirmée', new: 'Nouvelle', request: 'Demande', cancelled: 'Annulée', black: 'Bloquée', inquiry: 'Demande d\'info' };
  const TYPES = { studio: 'Studio', apartment: 'Appartement', house: 'Maison', villa: 'Villa', double: 'Chambre double' };

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => v != null && v !== '' && !isNaN(v);
  const prix = (v, dev) => num(v) && Number(v) > 0 ? Number(v).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + (dev === 'EUR' || !dev ? ' €' : ' ' + dev) : null;
  const dFr = s => { if (!s) return ''; const [y, m, d] = String(s).slice(0, 10).split('-'); return `${d}/${m}/${y}`; };
  const heure = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) + ' à ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h '); };
  const nuits = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

  let enCours = false;

  function style() {
    if (document.getElementById('cm-style')) return;
    const s = document.createElement('style');
    s.id = 'cm-style';
    s.textContent = `
.cm{--cm-card:#FFFDFA;--cm-line:#EAE1D6;--cm-ink:#2A2224;--cm-ink3:#6E6064;--cm-acc:#542C35;--cm-acc-bg:#F4EAE8;--cm-gold:#7D6139;--cm-ok:#2D6A4F;--cm-ok-bg:#E8F5EE;--cm-warn:#8A6D1F;--cm-warn-bg:#FBF3DD;--cm-off:#6E6064;--cm-off-bg:#EFEAE4;display:flex;flex-direction:column;gap:16px;color:var(--cm-ink)}
.cm-bandeau{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;background:var(--cm-card);border:1px solid var(--cm-line);border-radius:12px;padding:12px 16px}
.cm-bandeau .cm-sync{font-size:13px;color:var(--cm-ink3)}
.cm-bandeau .cm-sync b{color:var(--cm-ink)}
.cm-pills{display:flex;gap:6px;flex-wrap:wrap}
.cm-pill{display:inline-block;font-size:12px;font-weight:700;border-radius:999px;padding:3px 10px;background:var(--cm-acc-bg);color:var(--cm-acc);white-space:nowrap}
.cm-pill.ok{background:var(--cm-ok-bg);color:var(--cm-ok)} .cm-pill.warn{background:var(--cm-warn-bg);color:var(--cm-warn)} .cm-pill.off{background:var(--cm-off-bg);color:var(--cm-off)}
.cm-grille{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:16px}
.cm-carte{background:var(--cm-card);border:1px solid var(--cm-line);border-radius:12px;padding:16px 18px;min-width:0}
.cm-carte h2{font-family:'Cormorant Garamond',Georgia,serif;font-size:22px;font-weight:600;color:var(--cm-acc);margin:0 0 10px}
.cm-dl{display:grid;grid-template-columns:minmax(120px,auto) minmax(0,1fr);gap:6px 14px;margin:0;font-size:14px}
.cm-dl dt{color:var(--cm-ink3)} .cm-dl dd{margin:0;font-weight:600;overflow-wrap:anywhere}
.cm-dl dd.vide{font-weight:400;color:var(--cm-warn);font-style:italic}
.cm-vide{padding:18px;text-align:center;color:var(--cm-ink3);background:var(--cm-off-bg);border-radius:10px;font-size:14px}
.cm-manques{margin:10px 0 0;padding:10px 12px 10px 28px;background:var(--cm-warn-bg);border-radius:10px;font-size:13px;color:var(--cm-ink)}
.cm-manques li{margin:2px 0}
.cm-table{overflow-x:auto} .cm-table table{border-collapse:collapse;width:100%;font-size:14px}
.cm-table th{text-align:left;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--cm-ink3);padding:8px 10px;border-bottom:1px solid var(--cm-line);white-space:nowrap}
.cm-table td{padding:9px 10px;border-top:1px solid var(--cm-line);vertical-align:top}
.cm-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}
.cm-cal .cm-jt{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--cm-ink3);text-align:center;padding-bottom:2px}
.cm-j{border-radius:8px;padding:5px 4px;text-align:center;font-size:12px;line-height:1.25;min-height:50px;border:1px solid transparent}
.cm-j .n{font-weight:700;font-size:13px}
.cm-j .p{font-size:11px;font-variant-numeric:tabular-nums}
.cm-j.libre{background:var(--cm-ok-bg);color:var(--cm-ok)}
.cm-j.ferme{background:var(--cm-off-bg);color:var(--cm-off)}
.cm-j.resa{background:var(--cm-acc);color:#fff}
.cm-j.auj{border-color:var(--cm-gold)}
.cm-j.hors{visibility:hidden}
.cm-mois{font-weight:700;margin:14px 0 6px;font-size:14px;text-transform:capitalize}
.cm-legende{display:flex;gap:12px;flex-wrap:wrap;font-size:12px;color:var(--cm-ink3);margin-top:10px}
.cm-legende span::before{content:'';display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;vertical-align:-1px;background:var(--c)}
.cm-note{font-size:13px;color:var(--cm-ink3);margin:0}
.cm-erreur{padding:14px 16px;border-radius:10px;background:#FDF0F0;color:#8B2020;font-size:14px}
@media (max-width:560px){.cm-carte{padding:14px}.cm-j{min-height:44px;padding:4px 2px}.cm-j .p{font-size:10px}.cm-dl{grid-template-columns:minmax(0,1fr)}.cm-dl dt{margin-top:4px}}
`;
    document.head.appendChild(s);
  }

  async function appeler(sb, forcer) {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) throw new Error('Session expirée : reconnectez-vous.');
    const r = await fetch(FONCTION, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CLE_PUBLIQUE, Authorization: 'Bearer ' + session.access_token },
      body: JSON.stringify({ forcer: !!forcer }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.erreur || 'Beds24 ne répond pas pour le moment (HTTP ' + r.status + ').');
    return j;
  }

  // Jour par jour (90 jours) à partir des plages renvoyées par Beds24
  function jours(d) {
    const plages = (d.cal && d.cal[0] && d.cal[0].plages) || [];
    const resas = (d.resas || []).filter(r => r.status !== 'cancelled');
    const out = [];
    const t0 = new Date(); t0.setHours(12, 0, 0, 0);
    for (let i = 0; i < 90; i++) {
      const t = new Date(t0.getTime() + i * 864e5);
      const iso = t.toISOString().slice(0, 10);
      const p = plages.find(x => x.from <= iso && iso <= (x.to || x.from));
      const r = resas.find(x => x.arrival <= iso && iso < x.departure);
      out.push({ iso, t, prix: p && p.price1, min: p && p.minStay, dispo: p ? Number(p.numAvail) > 0 : null, resa: r || null });
    }
    return out;
  }

  function carteFiche(d) {
    const f = d.fiche;
    if (!f) return `<section class="cm-carte"><h2>Fiche du logement</h2><div class="cm-vide">Beds24 n'a renvoyé aucune fiche pour le logement ${esc(d.propriete)}.</div></section>`;
    const ch = (f.chambres || [])[0] || {};
    const dev = f.currency;
    const adr = [f.address, [f.postcode, f.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    const ligne = (lbl, val, manque) => `<dt>${esc(lbl)}</dt>${val ? `<dd>${esc(val)}</dd>` : `<dd class="vide">${esc(manque || 'Non renseigné dans Beds24')}</dd>`}`;
    const minStay = num(ch.minStay) && Number(ch.minStay) > 0 ? ch.minStay : null;
    const manques = [];
    if (!adr) manques.push('Adresse complète');
    if (!num(ch.maxPeople) || !Number(ch.maxPeople)) manques.push('Capacité (nombre de voyageurs)');
    if (!prix(ch.rackRate, dev)) manques.push('Prix de base par nuit');
    if (!prix(ch.cleaningFee, dev)) manques.push('Frais de ménage');
    if (!minStay || Number(minStay) < 2) manques.push('Durée minimale de séjour (2 nuits à confirmer)');
    if (!f.permit) manques.push('Numéro d\'enregistrement (mairie)');
    if (dev && dev !== 'EUR') manques.push(`Devise du compte : ${dev} au lieu de l'euro`);
    return `<section class="cm-carte"><h2>Fiche du logement</h2>
      <dl class="cm-dl">
        ${ligne('Nom', f.name)}
        ${ligne('Type', TYPES[f.propertyType] || f.propertyType)}
        ${ligne('Adresse', adr)}
        ${ligne('Capacité', num(ch.maxPeople) && Number(ch.maxPeople) ? ch.maxPeople + ' voyageur' + (ch.maxPeople > 1 ? 's' : '') : null)}
        ${ligne('Arrivée', f.checkInStart ? 'de ' + f.checkInStart + (f.checkInEnd ? ' à ' + f.checkInEnd : '') : null)}
        ${ligne('Départ', f.checkOutEnd ? 'avant ' + f.checkOutEnd : null)}
        ${ligne('Prix de base', prix(ch.rackRate, dev))}
        ${ligne('Frais de ménage', prix(ch.cleaningFee, dev))}
        ${ligne('Séjour minimum', minStay ? minStay + ' nuit' + (minStay > 1 ? 's' : '') : null)}
        ${ligne('N° d\'enregistrement', f.permit)}
        ${ligne('Devise', dev ? (dev === 'EUR' ? 'Euro (EUR)' : dev) : null)}
        ${ligne('Identifiant Beds24', String(f.id || d.propriete))}
      </dl>
      ${manques.length ? `<p class="cm-note" style="margin-top:12px"><b>À compléter avant la mise en ligne :</b></p><ul class="cm-manques">${manques.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}
    </section>`;
  }

  function carteResas(d) {
    const l = d.resas || [];
    const dev = d.fiche && d.fiche.currency;
    const admin = d.role === 'admin';
    const corps = l.length ? `<div class="cm-table"><table><thead><tr><th>Arrivée</th><th>Départ</th><th>Nuits</th><th>Voyageur</th><th>Personnes</th><th>Canal</th><th>Statut</th>${admin ? '<th>Montant</th>' : ''}</tr></thead><tbody>
      ${l.map(r => `<tr><td>${esc(dFr(r.arrival))}</td><td>${esc(dFr(r.departure))}</td><td>${esc(nuits(r.arrival, r.departure))}</td>
        <td>${esc(r.voyageur || '—')}</td><td>${esc((r.numAdult || 0) + (r.numChild ? ' + ' + r.numChild + ' enf.' : ''))}</td>
        <td>${esc(r.referer || r.channel || r.apiSource || 'Direct')}</td><td>${esc(STATUTS[r.status] || r.status || '')}</td>${admin ? `<td>${esc(prix(r.price, dev) || '—')}</td>` : ''}</tr>`).join('')}
      </tbody></table></div>`
      : `<div class="cm-vide">Aucune réservation dans Beds24 pour l'instant.</div>`;
    return `<section class="cm-carte"><h2>Réservations</h2>${corps}
      <p class="cm-note" style="margin-top:10px">Séjours des 30 derniers jours et à venir.${admin ? '' : ' Les montants sont visibles par l\'administration uniquement.'}</p></section>`;
  }

  function carteCalendrier(d) {
    if (!d.cal || !d.cal.length || !(d.cal[0].plages || []).length)
      return `<section class="cm-carte"><h2>Disponibilités et prix</h2><div class="cm-vide">Aucun calendrier dans Beds24 pour l'instant.</div></section>`;
    const js = jours(d);
    const dev = d.fiche && d.fiche.currency;
    const nbLibres = js.filter(j => j.dispo && !j.resa).length;
    const nbResa = js.filter(j => j.resa).length;
    const auj = js[0].iso;
    let html = '', mois = '';
    js.forEach((j, i) => {
      const m = j.t.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
      if (m !== mois) {
        if (mois) html += '</div>';
        mois = m;
        html += `<div class="cm-mois">${esc(m)}</div><div class="cm-cal" role="list">${JOURS.slice(1).concat(JOURS[0]).map(x => `<div class="cm-jt" aria-hidden="true">${x}</div>`).join('')}`;
        const decal = (j.t.getDay() + 6) % 7;
        for (let k = 0; k < decal; k++) html += '<div class="cm-j hors" aria-hidden="true"></div>';
      }
      const cls = j.resa ? 'resa' : j.dispo ? 'libre' : 'ferme';
      const etat = j.resa ? 'réservé' : j.dispo ? 'disponible' : 'fermé';
      const p = prix(j.prix, dev);
      html += `<div class="cm-j ${cls}${j.iso === auj ? ' auj' : ''}" role="listitem" aria-label="${esc(j.t.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }))} : ${etat}${p ? ', ' + esc(p) : ''}${j.min ? ', ' + j.min + ' nuit(s) minimum' : ''}">
        <div class="n">${j.t.getDate()}</div><div class="p">${j.resa ? 'Réservé' : p ? esc(p) : '—'}</div></div>`;
    });
    html += '</div>';
    const resume = nbLibres ? `${nbLibres} nuit${nbLibres > 1 ? 's' : ''} ouverte${nbLibres > 1 ? 's' : ''} à la réservation sur 90 jours${nbResa ? `, ${nbResa} réservée${nbResa > 1 ? 's' : ''}` : ''}.`
      : `Aucune nuit ouverte à la réservation sur les 90 prochains jours${nbResa ? ` (${nbResa} réservée${nbResa > 1 ? 's' : ''})` : ''} : le calendrier Beds24 n'a ni disponibilité ni prix pour l'instant.`;
    return `<section class="cm-carte" style="grid-column:1/-1"><h2>Disponibilités et prix</h2>
      <p class="cm-note">${esc(resume)}</p>
      ${html}
      <div class="cm-legende"><span style="--c:var(--cm-ok-bg)">Disponible (prix par nuit)</span><span style="--c:var(--cm-acc)">Réservé</span><span style="--c:var(--cm-off-bg)">Fermé à la réservation</span></div>
    </section>`;
  }

  function rendre(zone, d) {
    const nbResa = (d.resas || []).filter(r => r.status !== 'cancelled').length;
    const err = (d.erreurs || []).length ? `<div class="cm-erreur">Lecture partielle : ${esc(d.erreurs.join(', '))}. Les autres blocs sont à jour.</div>` : '';
    zone.innerHTML = `<div class="cm">
      <div class="cm-bandeau">
        <div class="cm-pills"><span class="cm-pill">Beds24</span><span class="cm-pill off">Lecture seule</span><span class="cm-pill ${nbResa ? 'ok' : 'off'}">${nbResa} réservation${nbResa > 1 ? 's' : ''}</span><span class="cm-pill warn">Aucun canal connecté</span></div>
        <div class="cm-sync">Dernière synchronisation : <b>${esc(heure(d.lu_le))}</b></div>
      </div>
      ${err}
      <div class="cm-grille">${carteFiche(d)}${carteResas(d)}${carteCalendrier(d)}</div>
      <p class="cm-note">Données lues dans Beds24 pour le logement ${esc(d.propriete)}, sans aucune modification de votre compte. Elles sont gardées 10 minutes pour économiser les crédits de l'API${num(d.credits) ? ` (crédits restants sur 5 minutes : ${esc(Math.round(d.credits))})` : ''}. Aucun canal (Airbnb, Booking) n'est connecté.</p>
    </div>`;
  }

  async function charger(sb, zoneId, forcer) {
    const zone = document.getElementById(zoneId);
    if (!zone || enCours) return;
    style();
    enCours = true;
    const btns = document.querySelectorAll('[data-cm-actualiser]');
    btns.forEach(b => { b.disabled = true; });
    if (!zone.querySelector('.cm')) zone.innerHTML = '<div class="cm"><div class="cm-vide">Lecture de Beds24…</div></div>';
    try {
      rendre(zone, await appeler(sb, forcer));
    } catch (e) {
      zone.innerHTML = `<div class="cm"><div class="cm-erreur">${esc(e.message || e)}</div></div>`;
    } finally {
      enCours = false;
      btns.forEach(b => { b.disabled = false; });
    }
  }

  g.MJChannel = { charger, _rendre: (zoneId, d) => { style(); rendre(document.getElementById(zoneId), d); } };
})(window);
