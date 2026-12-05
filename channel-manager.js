// ══ CHANNEL MANAGER (Beds24) — module commun (index.html et cohote.html) ══
// Affichage en LECTURE SEULE de ce que Beds24 renvoie pour chaque logement relié (table beds24_liens ;
// sélecteur quand il y en a plusieurs, choix gardé dans le navigateur) :
// fiche, réservations, calendrier des disponibilités et des prix.
// Les données passent par l'Edge Function « beds24-lecture » : le jeton Beds24 reste côté serveur
// (coffre Supabase), le navigateur n'envoie que la session de l'utilisateur connecté.
// Écriture : uniquement par la carte « Synchroniser depuis l'intranet » (administration seulement), via la fonction
// Carte « Annonce » : titre, description, photos, capacité, règles et état par plateforme, lus dans le dossier.
// « beds24-sync » : aperçu champ par champ, puis envoi après un clic de confirmation, seulement si l'étape 3
// du parcours (validation du propriétaire en visio) est enregistrée. Toutes les valeurs affichées passent par esc().
(function (g) {
  const FONCTION = 'https://lvfncstosaaqgtfozthw.supabase.co/functions/v1/beds24-lecture';
  const FONCTION_SYNC = 'https://lvfncstosaaqgtfozthw.supabase.co/functions/v1/beds24-sync';
  const FONCTION_PRIX = 'https://lvfncstosaaqgtfozthw.supabase.co/functions/v1/beds24-prix';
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
  let ctx = { sb: null, zoneId: null };
  const SYNC = { liens: null, journal: [], dossier: null, apercu: null, message: null, occupe: false, etapes: {} };

  function style() {
    if (document.getElementById('cm-style')) return;
    const s = document.createElement('style');
    s.id = 'cm-style';
    s.textContent = `.cm-prix-f{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px 14px;align-items:end;margin:10px 0}
.cm-prix-f label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--ink3,#6E4E55)}
.cm-prix-f input,.cm-prix-f select{min-height:44px;padding:8px 10px;border:1px solid var(--border,#EAE1D6);border-radius:8px;font:inherit;font-size:15px;background:#fff;color:inherit;width:100%;box-sizing:border-box}
.cm-prix-f button{min-height:44px}
.cm-sous{font-size:13px;margin:14px 0 6px}
.cm-journal{list-style:none;margin:0;padding:0;font-size:13px}.cm-journal li{padding:6px 0;border-bottom:1px solid var(--border,#EAE1D6)}.cm-journal span{color:var(--ink3,#6E4E55);font-size:12px;margin-left:4px}

.cm{--cm-card:#FBF8F3;--cm-line:#EAE1D6;--cm-ink:#43222A;--cm-ink3:#6E4E55;--cm-acc:#542C35;--cm-acc-bg:#F3E8E6;--cm-gold:#7D6139;--cm-ok:#2D6A4F;--cm-ok-bg:#E8F5EE;--cm-warn:#7D6139;--cm-warn-bg:#FBF3DD;--cm-off:#6E4E55;--cm-off-bg:#F3E8E6;display:flex;flex-direction:column;gap:16px;color:var(--cm-ink)}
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
.cm-sync-tete{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:10px}
.cm-sync-tete select{font:inherit;font-size:14px;padding:7px 10px;border:1px solid var(--cm-line);border-radius:8px;background:#fff;color:var(--cm-ink);max-width:100%}
.cm-btn{font:inherit;font-size:14px;font-weight:700;border:1px solid var(--cm-acc);border-radius:8px;padding:8px 14px;background:var(--cm-acc);color:#fff;cursor:pointer}
.cm-btn.ghost{background:transparent;color:var(--cm-acc)}
.cm-btn[disabled]{opacity:.5;cursor:default}
.cm-diff td.v{overflow-wrap:anywhere}
.cm-diff tr.identique td{color:var(--cm-ink3)}
.cm-diff tr.a_completer td.v.i{color:var(--cm-warn);font-style:italic}
.cm-diff input{width:18px;height:18px;accent-color:var(--cm-acc);cursor:pointer}
.cm-ok{padding:12px 14px;border-radius:10px;background:var(--cm-ok-bg);color:var(--cm-ok);font-size:14px}
.cm-choix{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:var(--cm-ink3);max-width:100%}.cm-choix select{font:inherit;font-size:14px;padding:5px 8px;border:1px solid var(--cm-line);border-radius:8px;background:#fff;color:var(--cm-ink);max-width:100%;min-width:0}
.cm-actions{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-top:12px}
.cm-lien{all:unset;cursor:pointer;color:var(--cm-gold);font-weight:700;font-size:12px}
.cm-lien:hover{text-decoration:underline}
.cm-photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:6px;margin:4px 0 12px}
.cm-photos img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:8px;background:var(--cm-off-bg);display:block}
.cm-desc{font-size:14px;white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 12px}
.cm-plats{display:flex;flex-direction:column;gap:6px;margin-top:12px}
.cm-plat{display:flex;justify-content:space-between;gap:10px;align-items:center;font-size:14px;border-top:1px solid var(--cm-line);padding-top:6px}
.cm-plat .cm-pill{white-space:normal;text-align:right;min-width:0}
.cm-etapes{list-style:none;margin:0 0 14px;padding:0;display:flex;flex-direction:column;gap:8px}
.cm-etape{border:1px solid var(--cm-line);border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:6px}
.cm-etape-t{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}
.cm-etape-t b{font-size:14px}
.cm-etape small{color:var(--cm-ink3);font-size:12px}
.cm-etape-f{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.cm-etape-f input{font:inherit;font-size:14px;padding:6px 9px;border:1px solid var(--cm-line);border-radius:8px;background:#fff;color:var(--cm-ink);min-width:0;max-width:100%}
.cm-etape-f input[type=text]{flex:1 1 180px}
@media (max-width:640px){.cm-diff thead{display:none}.cm-diff,.cm-diff tbody{display:block}.cm-diff tr{display:grid;grid-template-columns:28px minmax(0,1fr);gap:2px 8px;padding:10px 0;border-top:1px solid var(--cm-line)}
.cm-diff td{border:0;padding:0}.cm-diff td:first-child{grid-row:span 4}.cm-diff td[data-l]::before{content:attr(data-l) ' : ';color:var(--cm-ink3);font-size:12px;font-style:normal}}
@media (max-width:560px){.cm-carte{padding:14px}.cm-j{min-height:44px;padding:4px 2px}.cm-j .p{font-size:10px}.cm-dl{grid-template-columns:minmax(0,1fr)}.cm-dl dt{margin-top:4px}}
`;
    document.head.appendChild(s);
  }

  // Logement choisi (identifiant Beds24). Null : le premier logement relié, choisi par le serveur.
  let choix = null;
  try { choix = Number(localStorage.getItem('mj-cm-logement')) || null; } catch (_) {}
  const nomLogement = d => { const l = (d.logements || []).find(x => x.propriete === d.propriete); return l ? l.nom : 'le logement ' + d.propriete; };
  function selecteur(d) {
    const ls = d.logements || [];
    if (ls.length < 2) return ls.length ? `<span class="cm-pill">${esc(ls[0].nom)}</span>` : '';
    return `<label class="cm-choix"><span>Logement</span><select id="cm-logement">${ls.map(l => `<option value="${esc(l.propriete)}"${l.propriete === d.propriete ? ' selected' : ''}>${esc(l.nom)}</option>`).join('')}</select></label>`;
  }

  async function appeler(sb, forcer) {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) throw new Error('Session expirée : reconnectez-vous.');
    const r = await fetch(FONCTION, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CLE_PUBLIQUE, Authorization: 'Bearer ' + session.access_token },
      body: JSON.stringify(choix ? { forcer: !!forcer, propriete: choix } : { forcer: !!forcer }),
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


  // ══ ANNONCE (étape c de cm-integration-complete-3011) ══
  // Ce que voient les voyageurs, lu dans le dossier de l'intranet (la fiche unique) : titre, description,
  // photos, capacité, règles, et l'état du logement sur chaque plateforme. Lecture seule, aucun appel à Beds24.
  const PLATEFORMES = [
    { cle: 'airbnb', nom: 'Airbnb', ical: 'ical_airbnb' },
    { cle: 'booking', nom: 'Booking.com', ical: 'ical_booking' },
    { cle: 'abritel', nom: 'Abritel', ical: 'ical_abritel' },
  ];
  function etatPlateforme(dos, pl, canaux) {
    if (canaux && canaux[pl.cle]) return { cls: 'ok', txt: 'Reliée au channel manager' };
    if (dos[pl.ical]) return { cls: 'warn', txt: 'En ligne, non reliée (calendrier importé)' };
    let liste = dos.plateformes;
    if (typeof liste === 'string') { try { liste = JSON.parse(liste); } catch (_) { liste = []; } }
    if (Array.isArray(liste) && liste.some(x => String(x).toLowerCase().includes(pl.cle))) return { cls: 'warn', txt: 'Prévue, non reliée' };
    return { cls: 'off', txt: 'Non publiée' };
  }
  function carteAnnonceHtml(dos, d, photos) {
    const f = d.fiche || {};
    const ch = (f.chambres || [])[0] || {};
    const titre = dos.nomAnnonce || f.name || '';
    const desc = String(dos.noteAnn || '').trim();
    const voy = parseInt(dos.voy, 10) || (Number(ch.maxPeople) || null);
    const regles = [
      dos.checkin ? 'Arrivée : ' + dos.checkin : (f.checkInStart ? 'Arrivée : de ' + f.checkInStart + (f.checkInEnd ? ' à ' + f.checkInEnd : '') : ''),
      dos.checkout ? 'Départ : ' + dos.checkout : (f.checkOutEnd ? 'Départ : avant ' + f.checkOutEnd : ''),
      dos.duree ? 'Séjour minimum : ' + dos.duree : '',
      dos.reglesComment || '',
    ].filter(Boolean);
    const ligne = (lbl, val, manque) => `<dt>${esc(lbl)}</dt>${val ? `<dd>${esc(val)}</dd>` : `<dd class="vide">${esc(manque)}</dd>`}`;
    const canaux = d.canaux || null; // fourni par beds24-lecture quand un canal sera relié
    return `<h2>Annonce</h2>
      ${photos.length ? `<div class="cm-photos">${photos.slice(0, 8).map(c => `<img data-mj-photo="${esc(c)}" alt="Photo du logement" loading="lazy">`).join('')}</div>`
        : '<div class="cm-vide" style="margin-bottom:12px">Aucune photo : à ajouter dans le dossier, Galerie photos.</div>'}
      <dl class="cm-dl">
        ${ligne('Titre', titre, 'Nom de l\'annonce à saisir dans le dossier')}
        ${ligne('Capacité', voy ? voy + ' voyageur' + (voy > 1 ? 's' : '') : '', 'À saisir dans le dossier')}
        ${ligne('Règles', regles.join(' · '), 'À saisir dans le dossier')}
      </dl>
      <p class="cm-note" style="margin:12px 0 4px"><b>Description</b></p>
      ${desc ? `<p class="cm-desc">${esc(desc)}</p>` : '<p class="cm-desc cm-note"><i>Pas encore de description : à saisir dans le dossier, Notes annonce.</i></p>'}
      <div class="cm-plats">${PLATEFORMES.map(pl => { const e = etatPlateforme(dos, pl, canaux); return `<div class="cm-plat"><span>${esc(pl.nom)}</span><span class="cm-pill ${e.cls}">${esc(e.txt)}</span></div>`; }).join('')}</div>`;
  }
  // ══ PRIX (03/12, priorité de Mélanie) : prix par nuit, durée minimale, ouverture des dates, envoyés à Beds24 ══
  // Fourchette du propriétaire = emin à emax de la fiche du logement (refus hors fourchette, côté serveur aussi).
  // Chaque envoi est inscrit dans beds24_journal ; les 10 derniers sont affichés sous le formulaire.
  let prixCtx = null;
  const SYMB = { EUR: '€', USD: '$', GBP: '£', AED: 'AED', TZS: 'TSh' };
  async function prixCharger(sb, d) {
    const zone = document.getElementById('cm-prix');
    if (!zone) return;
    try {
      const { data: liens, error: e1 } = await sb.from('beds24_liens').select('dossier_id').eq('property_id', Number(d.propriete)).limit(1);
      if (e1) throw e1;
      const id = liens && liens[0] && liens[0].dossier_id;
      if (!id) { zone.innerHTML = '<h2>Modifier les prix</h2><div class="cm-vide">Logement relié à aucun dossier de l\'intranet.</div>'; return; }
      const { data: ds, error: e2 } = await sb.from('dossiers').select('data').eq('id', id).limit(1);
      if (e2) throw e2;
      const f = (ds && ds[0] && ds[0].data) || {};
      const min = Number(f.emin), max = Number(f.emax), dev = f.devise || (d.fiche && d.fiche.currency) || 'EUR';
      prixCtx = { sb, d, id, min, max, dev };
      // Règle de Mélanie (04/12) : les 3 biens existants gardent leurs prix dans Airbnb (Tarification intelligente,
      // réductions) ; seuls les nouveaux biens ont leurs prix gérés via Beds24. Fiche : prix_source = 'airbnb'.
      if (f.prix_source === 'airbnb') {
        zone.innerHTML = `<h2>Prix</h2><p class="cm-note"><b>Prix gérés dans Airbnb</b> pour ce logement (Tarification intelligente et réductions d'Airbnb), sur décision de Maison Jayla. Ils ne se modifient pas ici, et Beds24 n'envoie aucun prix vers Airbnb.</p><p class="cm-note">Fourchette validée par le propriétaire : ${min > 0 ? esc(min) + ' à ' + esc(max) + ' ' + esc(SYMB[dev] || dev) : 'non renseignée'} par nuit.</p>`;
        return;
      }
      const auj = new Date().toISOString().slice(0, 10);
      const fourchette = min > 0 && max >= min;
      zone.innerHTML = `<h2>Modifier les prix</h2>
        <p class="cm-note">${fourchette ? `Fourchette validée par le propriétaire : <b>${esc(min)} à ${esc(max)} ${esc(SYMB[dev] || dev)}</b> par nuit. Un prix en dehors est refusé.` : 'Fourchette du propriétaire non renseignée dans la fiche du logement : les prix ne peuvent pas être modifiés.'}</p>
        <form class="cm-prix-f" id="cm-prix-f" novalidate>
          <label>Du<input type="date" id="cm-p-debut" min="${auj}" value="${auj}" required></label>
          <label>Au (dernière nuit)<input type="date" id="cm-p-fin" min="${auj}" value="${auj}" required></label>
          <label>Prix par nuit (${esc(SYMB[dev] || dev)})<input type="number" id="cm-p-prix" inputmode="decimal" step="1" ${fourchette ? `min="${esc(min)}" max="${esc(max)}" placeholder="${esc(min)} à ${esc(max)}"` : 'disabled'}></label>
          <label>Nuits minimum<input type="number" id="cm-p-min" inputmode="numeric" min="1" max="30" step="1" placeholder="inchangé"></label>
          <label>Réservation<select id="cm-p-ouvert"><option value="">inchangée</option><option value="1">ouvrir ces dates</option><option value="0">fermer ces dates</option></select></label>
          <button type="submit" class="btn btn-primary btn-sm" id="cm-p-envoyer">Envoyer à Beds24</button>
        </form>
        <p class="cm-note" id="cm-p-msg" role="status"></p>
        <p class="cm-note">Tant qu'Airbnb et Booking ne sont pas reliés en direct à Beds24, ces prix restent dans Beds24 et ne changent pas les annonces.</p>
        <div id="cm-p-journal"></div>`;
      document.getElementById('cm-prix-f').addEventListener('submit', e => { e.preventDefault(); prixEnvoyer(); });
      prixJournal();
    } catch (e) {
      zone.innerHTML = `<h2>Modifier les prix</h2><div class="cm-erreur">Indisponible : ${esc(e.message || e)}</div>`;
    }
  }
  async function prixJournal() {
    const z = document.getElementById('cm-p-journal'); if (!z || !prixCtx) return;
    const { data } = await prixCtx.sb.from('beds24_journal').select('cree_le,user_email,champs,statut').eq('dossier_id', prixCtx.id).order('cree_le', { ascending: false }).limit(10);
    const ls = (data || []).filter(x => x.champs && x.champs.type === 'calendrier');
    if (!ls.length) { z.innerHTML = '<div class="cm-vide">Aucune modification pour l\'instant.</div>'; return; }
    const fr = s => new Date(s + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
    z.innerHTML = '<h3 class="cm-sous">Dernières modifications</h3><ul class="cm-journal">' + ls.map(x => {
      const c = x.champs, quoi = [c.prix != null ? `${c.prix} ${SYMB[c.devise] || c.devise || ''}` : '', c.min_nuits ? `${c.min_nuits} nuit(s) min.` : '', c.ouvert === true ? 'ouvert' : c.ouvert === false ? 'fermé' : ''].filter(Boolean).join(' · ');
      return `<li><b>${esc(fr(c.debut))}${c.fin !== c.debut ? ' → ' + esc(fr(c.fin)) : ''}</b> : ${esc(quoi)} <span>${x.statut === 'ok' ? '✅' : '❌'} ${esc(new Date(x.cree_le).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))} · ${esc((x.user_email || '').split('@')[0])}</span></li>`;
    }).join('') + '</ul>';
  }
  async function prixEnvoyer() {
    const v = id => document.getElementById(id).value.trim();
    const msg = document.getElementById('cm-p-msg'), btn = document.getElementById('cm-p-envoyer');
    const corps = { dossier_id: prixCtx.id, debut: v('cm-p-debut'), fin: v('cm-p-fin') };
    if (v('cm-p-prix')) corps.prix = Number(v('cm-p-prix'));
    if (v('cm-p-min')) corps.min_nuits = Number(v('cm-p-min'));
    if (v('cm-p-ouvert')) corps.ouvert = v('cm-p-ouvert') === '1';
    if (!corps.debut || !corps.fin || corps.fin < corps.debut) { msg.textContent = 'Vérifiez les dates : la dernière nuit doit être après la première.'; return; }
    if (corps.prix === undefined && corps.min_nuits === undefined && corps.ouvert === undefined) { msg.textContent = 'Indiquez un prix, une durée minimale ou l\'ouverture.'; return; }
    if (corps.prix !== undefined && (corps.prix < prixCtx.min || corps.prix > prixCtx.max)) { msg.textContent = `Prix hors de la fourchette du propriétaire (${prixCtx.min} à ${prixCtx.max}).`; return; }
    btn.disabled = true; msg.textContent = 'Envoi à Beds24…';
    try {
      const { data: { session } } = await prixCtx.sb.auth.getSession();
      if (!session) throw new Error('Session expirée : reconnectez-vous.');
      const r = await fetch(FONCTION_PRIX, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CLE_PUBLIQUE, Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify(corps) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.erreur || 'Beds24 ne répond pas (HTTP ' + r.status + ').');
      msg.textContent = `✅ Enregistré dans Beds24 (${j.nuits} nuit${j.nuits > 1 ? 's' : ''}). Le calendrier se met à jour…`;
      if (ctx) setTimeout(() => charger(ctx.sb, ctx.zoneId, true), 600);
    } catch (e) {
      msg.textContent = '❌ ' + (e.message || e);
      prixJournal();
    } finally { btn.disabled = false; }
  }

  // ══ LIAISON DES CALENDRIERS (iCal, dates seulement) — administration, lecture seule ══
  // Pour chaque logement relié : dernière date importée par Beds24 (lignes « b24-… » de la table reservations,
  // copiées par sync-planning), séjours et blocages à venir, blocages en double (même période importée deux fois).
  // But : voir tout de suite un import arrêté (constat du 4/12 : studio sans nouvelle date depuis le 2/12).
  const ICAL_ALERTE_H = 24;
  function icalResume(lignes, maintenant) {
    const auj = new Date(maintenant).toISOString().slice(0, 10);
    const b24 = lignes.filter(r => String(r.uid_ical || '').startsWith('b24-'));
    const avenir = lignes.filter(r => r.statut !== 'annulee' && String(r.date_fin) > auj);
    const blocs = avenir.filter(r => r.bloque).sort((a, b) => String(a.date_debut).localeCompare(String(b.date_debut)));
    let doubles = 0;
    for (let i = 1; i < blocs.length; i++) if (blocs.slice(0, i).some(x => x.date_debut < blocs[i].date_fin && blocs[i].date_debut < x.date_fin)) doubles++;
    const dernier = b24.reduce((m, r) => (r.created_at > m ? r.created_at : m), '');
    const heures = dernier ? (maintenant - Date.parse(dernier)) / 36e5 : null;
    return { sejours: avenir.filter(r => !r.bloque).length, blocs: blocs.length, doubles, dernier, alerte: heures == null || heures > ICAL_ALERTE_H };
  }
  async function icalCharger(sb) {
    const zone = document.getElementById('cm-ical');
    if (!zone) return;
    try {
      const { data: liens, error: e1 } = await sb.from('beds24_liens').select('dossier_id,property_id,note').order('property_id');
      if (e1) throw e1;
      const ids = (liens || []).map(l => l.dossier_id);
      const { data: resas, error: e2 } = ids.length
        ? await sb.from('reservations').select('dossier_id,uid_ical,statut,date_debut,date_fin,bloque,created_at').in('dossier_id', ids)
        : { data: [], error: null };
      if (e2) throw e2;
      const maintenant = Date.now();
      const lignes = (liens || []).map(l => {
        const r = icalResume((resas || []).filter(x => String(x.dossier_id) === String(l.dossier_id)), maintenant);
        const nom = (l.note || ('Logement ' + l.property_id)).split(',')[0];
        return `<tr><td>${esc(nom)}<br><span class="cm-note">n° ${esc(l.property_id)}</span></td>
          <td>${r.dernier ? esc(heure(r.dernier)) : '—'}${r.alerte ? '<br><span class="cm-pill warn">À vérifier</span>' : ''}</td>
          <td>${esc(r.sejours)}</td><td>${esc(r.blocs)}${r.doubles ? ` <span class="cm-note">(${esc(r.doubles)} en double)</span>` : ''}</td></tr>`;
      }).join('');
      zone.innerHTML = `<h2>Liaison des calendriers</h2>
        <p class="cm-note" style="margin-bottom:10px">Mode actuel : iCal, dates et réservations seulement. Beds24 lit le calendrier Airbnb (et Booking pour le studio) ; Airbnb lit celui de Beds24. Aucun prix ni contenu ne part vers les plateformes.</p>
        ${lignes ? `<div class="cm-table"><table><thead><tr><th>Logement</th><th>Dernière date importée</th><th>Séjours à venir</th><th>Blocages à venir</th></tr></thead><tbody>${lignes}</tbody></table></div>`
          : '<div class="cm-vide">Aucun logement relié à Beds24.</div>'}
        <p class="cm-note" style="margin-top:10px">« À vérifier » : aucune nouvelle date importée depuis plus de ${ICAL_ALERTE_H} heures. Ce n'est pas forcément une panne (calendrier calme), mais si une réservation récente manque, regarder dans Beds24 le mode de l'import (Settings, Channel manager, iCal import) et les disponibilités du logement. Les blocages « en double » viennent de la façon dont Airbnb décale chaque jour ses périodes bloquées : sans effet sur les dates, ils se recouvrent.</p>`;
    } catch (e) {
      zone.innerHTML = `<h2>Liaison des calendriers</h2><div class="cm-erreur">Lecture impossible : ${esc(e.message || e)}</div>`;
    }
  }

  async function annonceCharger(sb, d) {
    const zone = document.getElementById('cm-annonce');
    if (!zone) return;
    try {
      const { data: liens, error: e1 } = await sb.from('beds24_liens').select('dossier_id').eq('property_id', Number(d.propriete || (d.fiche && d.fiche.id))).limit(1);
      if (e1) throw e1;
      const id = liens && liens[0] && liens[0].dossier_id;
      if (!id) { zone.innerHTML = '<h2>Annonce</h2><div class="cm-vide">Ce logement Beds24 n\'est relié à aucun dossier de l\'intranet.</div>'; return; }
      const { data: ds, error: e2 } = await sb.from('dossiers').select('id,data').eq('id', id).limit(1);
      if (e2) throw e2;
      const dos = (ds && ds[0] && ds[0].data) || {};
      let photos = [];
      if (g.mjPhotos) photos = await g.mjPhotos.lister(id).catch(() => []);
      if (dos.couverture) photos = [dos.couverture].concat(photos.filter(c => c !== dos.couverture));
      zone.innerHTML = carteAnnonceHtml(dos, d, photos);
      if (g.mjPhotos) g.mjPhotos.hydrater(zone);
    } catch (e) {
      zone.innerHTML = `<h2>Annonce</h2><div class="cm-erreur">Annonce indisponible : ${esc(e.message || e)}</div>`;
    }
  }

  function rendre(zone, d) {
    const nbResa = (d.resas || []).filter(r => r.status !== 'cancelled').length;
    const err = (d.erreurs || []).length ? `<div class="cm-erreur">Lecture partielle : ${esc(d.erreurs.join(', '))}. Les autres blocs sont à jour.</div>` : '';
    zone.innerHTML = `<div class="cm">
      <div class="cm-bandeau">
        <div class="cm-pills">${selecteur(d)}<span class="cm-pill">Beds24</span><span class="cm-pill off">${d.role === 'admin' ? 'Envoi depuis l\'intranet uniquement' : 'Lecture seule'}</span><span class="cm-pill ${nbResa ? 'ok' : 'off'}">${nbResa} réservation${nbResa > 1 ? 's' : ''}</span><span class="cm-pill warn">Aucun canal connecté</span></div>
        <div class="cm-sync">Dernière synchronisation : <b>${esc(heure(d.lu_le))}</b></div>
      </div>
      ${err}
      ${d.role === 'admin' ? '<div id="cm-sync-zone"></div>' : ''}
      <div class="cm-grille"><section class="cm-carte" id="cm-annonce"><h2>Annonce</h2><div class="cm-vide">Lecture du dossier…</div></section>${carteFiche(d)}${carteResas(d)}${carteCalendrier(d)}<section class="cm-carte" id="cm-prix" style="grid-column:1/-1"><h2>Modifier les prix</h2><div class="cm-vide">Lecture de la fiche…</div></section>${d.role === 'admin' ? '<section class="cm-carte" id="cm-ical" style="grid-column:1/-1"><h2>Liaison des calendriers</h2><div class="cm-vide">Lecture des imports…</div></section>' : ''}</div>
      <p class="cm-note">Données lues dans Beds24 pour ${esc(nomLogement(d))} (n° ${esc(d.propriete)}). Elles sont gardées 10 minutes pour économiser les crédits de l'API${num(d.credits) ? ` (crédits restants sur 5 minutes : ${esc(Math.round(d.credits))})` : ''}. Aucun canal (Airbnb, Booking) n'est connecté.</p>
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
    ctx = { sb, zoneId };
    try {
      let d;
      try { d = await appeler(sb, forcer); }
      catch (e) {
        // Logement mémorisé qui n'est plus relié (ou plus à cette co-hôte) : on revient au premier logement.
        if (!choix) throw e;
        choix = null; try { localStorage.removeItem('mj-cm-logement'); } catch (_) {}
        d = await appeler(sb, forcer);
      }
      rendre(zone, d);
      annonceCharger(sb, d);
      prixCharger(sb, d);
      if (d.role === 'admin') { syncDemarrer(); icalCharger(sb); }
    } catch (e) {
      zone.innerHTML = `<div class="cm"><div class="cm-erreur">${esc(e.message || e)}</div></div>`;
    } finally {
      enCours = false;
      btns.forEach(b => { b.disabled = false; });
    }
  }


  // ══ SYNCHRONISATION « Dossier de l'intranet → Beds24 » (administration) ══
  async function appelerSync(body) {
    const { data: { session } } = await ctx.sb.auth.getSession();
    if (!session) throw new Error('Session expirée : reconnectez-vous.');
    const r = await fetch(FONCTION_SYNC, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CLE_PUBLIQUE, Authorization: 'Bearer ' + session.access_token },
      body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.erreur || 'La synchronisation ne répond pas (HTTP ' + r.status + ').'); e.donnees = j; throw e; }
    return j;
  }

  const valeur = (c, v) => {
    if (v == null || v === '') return null;
    if (c.cle === 'prixBase' || c.cle === 'menage') return prix(v, 'EUR');
    if (c.cle === 'sejourMin') return v + ' nuit' + (Number(v) > 1 ? 's' : '');
    if (c.cle === 'capacite') return v + ' voyageur' + (Number(v) > 1 ? 's' : '');
    if (c.cle === 'type') return TYPES[v] || v;
    if (c.cle === 'devise') return v === 'EUR' ? 'Euro (EUR)' : v;
    return String(v);
  };
  const libelleEnvoi = n => 'Envoyer vers Beds24' + (n ? ` (${n} champ${n > 1 ? 's' : ''})` : '');
  const ETATS = { changer: 'Va changer', identique: 'Déjà à jour', a_completer: 'À compléter' };

  // ── Parcours unique avant diffusion (étapes 3 et 4) ──
  // Trace dans la table validations_proprio (ajout seulement, jamais modifiée par une co-hôte) :
  //   objet « annonce_et_prix »   = étape 3, le propriétaire a validé l'annonce et les prix en visio ;
  //   objet « connexion_airbnb » / « connexion_booking » = étape 4 (et 7), le propriétaire a connecté
  //   LUI-MÊME son compte au channel manager (il saisit ses identifiants, personne d'autre ne les connaît).
  // Sans étape 3, rien ne part vers Beds24. Sans étape 4, aucune diffusion vers une plateforme.
  const OBJETS = { validation: 'annonce_et_prix', airbnb: 'connexion_airbnb', booking: 'connexion_booking' };
  const auj = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const derniere = (lignes, objet) => (lignes || []).find(l => l.objet === objet) || null;
  const etapeValidee = id => !!derniere(SYNC.etapes[id], OBJETS.validation);

  async function etapesCharger(id) {
    if (!ctx.sb || !id) return;
    const { data, error } = await ctx.sb.from('validations_proprio').select('id, dossier_id, valide_le, par, objet, cree_le').eq('dossier_id', Number(id)).order('cree_le', { ascending: false });
    SYNC.etapes[id] = error ? (SYNC.etapes[id] || []) : (data || []);
    if (error) SYNC.message = { ok: false, texte: 'Étapes du parcours illisibles : ' + error.message };
  }

  function etapesRendre(id) {
    const lignes = SYNC.etapes[id];
    if (lignes === undefined) return '<div class="cm-vide" style="margin-bottom:14px">Lecture des étapes du parcours…</div>';
    const v = derniere(lignes, OBJETS.validation);
    const etat = (l, faite) => l ? `<span class="cm-pill ok">${esc(faite)} le ${esc(dFr(l.valide_le))}</span>` : '<span class="cm-pill warn">À faire</span>';
    const e3 = `<li class="cm-etape"><div class="cm-etape-t"><b>Étape 3 · Validation par le propriétaire en visio</b>${etat(v, 'Validé')}</div>
      ${v ? `<small>Annonce et prix relus et validés par le propriétaire le ${esc(dFr(v.valide_le))}, visio menée par ${esc(v.par)}. Trace définitive.</small>`
        : `<small>Le propriétaire relit l'annonce et les prix avec vous en visio. Tant que cette case n'est pas remplie, rien ne part vers Beds24.</small>
      <div class="cm-etape-f"><label class="cm-note" for="cm-e3-date">Validé le</label><input type="date" id="cm-e3-date" max="${auj()}" value="${auj()}">
        <input type="text" id="cm-e3-par" maxlength="80" placeholder="Visio menée par (prénom nom)" aria-label="Visio menée par">
        <button type="button" class="cm-btn ghost" data-cm-e3${SYNC.occupe ? ' disabled' : ''}>Enregistrer la validation</button></div>`}</li>`;
    const ligneCompte = (nom, objet) => {
      const l = derniere(lignes, objet);
      return `<div class="cm-etape-t"><span>${nom}</span>${l ? etat(l, 'Faite') : `<span class="cm-pill ${v ? 'warn' : 'off'}">${v ? 'À faire' : 'Après l\'étape 3'}</span>`}</div>`;
    };
    const e4 = `<li class="cm-etape"><div class="cm-etape-t"><b>Étape 4 · Connexion du compte par le propriétaire</b></div>
      ${ligneCompte('Compte Airbnb', OBJETS.airbnb)}${ligneCompte('Compte Booking.com (correspondance des chambres réglée par l\'admin)', OBJETS.booking)}
      <small>Pendant la visio, le propriétaire autorise lui-même la connexion de son compte : il saisit ses identifiants, ni la co-hôte ni Maison Jayla ne les connaissent. Si une annonce existe déjà, elle est importée et reliée, pas recréée. Mode de connexion depuis l'intranet en cours de cadrage avec Beds24 : aucune connexion réelle pour l'instant.</small></li>`;
    const e5 = `<li class="cm-etape"><div class="cm-etape-t"><b>Étapes 5 et suivantes · Diffusion sur les plateformes</b><span class="cm-pill off">Verrouillée</span></div>
      <small>L'annonce sera créée sur le compte du propriétaire à partir de cette fiche, puis il cliquera lui-même sur Publier. Possible seulement après les étapes 3 et 4. Personne ne saisit l'annonce à la main.</small></li>`;
    return `<p class="cm-note" style="margin:0 0 6px"><b>Parcours avant diffusion</b></p><ol class="cm-etapes">${e3}${e4}${e5}</ol>`;
  }

  async function etapeValider() {
    const id = SYNC.dossier;
    if (SYNC.occupe || !id || etapeValidee(id)) return;
    const date = (document.getElementById('cm-e3-date') || {}).value || '';
    const par = ((document.getElementById('cm-e3-par') || {}).value || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > auj()) { SYNC.message = { ok: false, texte: 'Indiquez la date de la visio (aujourd\'hui ou avant).' }; syncRendre(); return; }
    if (par.length < 2) { SYNC.message = { ok: false, texte: 'Indiquez qui a mené la visio.' }; syncRendre(); return; }
    if (!confirm(`Enregistrer : « annonce et prix validés par le propriétaire le ${dFr(date)} », visio menée par ${par} ?\n\nCette trace ne pourra plus être modifiée.`)) return;
    SYNC.occupe = true; syncRendre();
    const { error } = await ctx.sb.from('validations_proprio').insert({ dossier_id: Number(id), valide_le: date, par, objet: OBJETS.validation });
    SYNC.message = error ? { ok: false, texte: 'Validation non enregistrée : ' + error.message } : { ok: true, texte: `Étape 3 enregistrée : validé par le propriétaire le ${dFr(date)}.` };
    await etapesCharger(id);
    SYNC.occupe = false; syncRendre();
  }

  function syncRendre() {
    const z = document.getElementById('cm-sync-zone');
    if (!z) return;
    const S = SYNC;
    const liens = S.liens || [];
    const opts = liens.map(l => `<option value="${esc(l.dossier_id)}"${String(l.dossier_id) === String(S.dossier) ? ' selected' : ''}>${esc([l.codeMJ, l.surnom].filter(Boolean).join(' · ') || 'Dossier ' + l.dossier_id)} → Beds24 ${esc(l.property_id)}</option>`).join('');
    const a = S.apercu;
    let corps = '';
    if (S.liens === null) corps = '<div class="cm-vide">Chargement des logements reliés…</div>';
    else if (!liens.length) corps = '<div class="cm-vide">Aucun dossier de l\'intranet n\'est encore relié à un logement Beds24.</div>';
    else if (a && a.champs) {
      const nb = a.champs.filter(c => c.statut === 'changer').length;
      const ok3 = etapeValidee(S.dossier);
      const manques = a.champs.filter(c => c.statut === 'a_completer');
      corps = `<div class="cm-table"><table class="cm-diff"><thead><tr><th scope="col">Envoyer</th><th scope="col">Champ</th><th scope="col">Dans l'intranet</th><th scope="col">Dans Beds24 aujourd'hui</th><th scope="col">Changement</th></tr></thead><tbody>
        ${a.champs.map(c => {
          const vi = valeur(c, c.intranet), vb = valeur(c, c.beds24);
          return `<tr class="${esc(c.statut)}">
            <td>${c.statut === 'changer' ? `<input type="checkbox" data-cm-champ="${esc(c.cle)}" checked aria-label="Envoyer ${esc(c.libelle)}">` : ''}</td>
            <td><b>${esc(c.libelle)}</b></td>
            <td class="v i" data-l="Intranet">${vi ? esc(vi) : esc(c.manque || 'À compléter')}${c.statut === 'a_completer' && c.ouSaisir ? `<br><small>${esc(c.ouSaisir)}</small>` : ''}</td>
            <td class="v" data-l="Beds24 aujourd'hui">${vb ? esc(vb) : '<span style="color:var(--cm-ink3)">vide</span>'}</td>
            <td><span class="cm-pill ${c.statut === 'changer' ? 'warn' : c.statut === 'identique' ? 'ok' : 'off'}">${ETATS[c.statut]}</span></td></tr>`;
        }).join('')}</tbody></table></div>
        ${manques.length ? `<p class="cm-note" style="margin-top:10px"><b>À compléter dans le dossier, une seule fois :</b> ${esc(manques.map(c => c.libelle).join(', '))}. Ces champs ne sont pas envoyés tant qu'ils sont vides. <button type="button" class="cm-lien" data-cm-ouvrir="${esc(a.dossier.id)}">Ouvrir le dossier</button></p>` : ''}
        <div class="cm-actions">
          <button type="button" class="cm-btn" data-cm-envoyer${nb && ok3 && !S.occupe ? '' : ' disabled'}>${libelleEnvoi(nb)}</button>
          <button type="button" class="cm-btn ghost" data-cm-apercu${S.occupe ? ' disabled' : ''}>Refaire l'aperçu</button>
          <span class="cm-note">${!nb ? 'Beds24 est déjà à jour pour les champs remplis.' : ok3 ? 'Rien ne part avant votre confirmation.' : 'Envoi bloqué : enregistrez d\'abord l\'étape 3 (validation du propriétaire en visio).'}</span>
        </div>`;
    } else corps = `<div class="cm-actions" style="margin-top:0"><button type="button" class="cm-btn" data-cm-apercu${S.occupe ? ' disabled' : ''}>Voir l'aperçu avant envoi</button><span class="cm-note">Compare le dossier et Beds24, champ par champ. Rien n'est envoyé.</span></div>`;
    const msg = S.message ? `<div class="${S.message.ok ? 'cm-ok' : 'cm-erreur'}" role="status" style="margin-bottom:10px">${esc(S.message.texte)}</div>` : '';
    const jr = (S.journal || []).slice(0, 5);
    const journal = jr.length ? `<details style="margin-top:12px"><summary class="cm-note" style="cursor:pointer">Journal des envois (${jr.length} dernier${jr.length > 1 ? 's' : ''})</summary><div class="cm-table"><table><thead><tr><th>Quand</th><th>Qui</th><th>Résultat</th><th>Champs</th></tr></thead><tbody>
      ${jr.map(j => `<tr><td>${esc(heure(j.cree_le))}</td><td>${esc(j.user_email || '—')}</td><td>${esc({ envoye: 'Envoyé', refuse: 'Refusé', erreur: 'Erreur Beds24' }[j.statut] || j.statut)}</td><td>${esc(Object.values(j.champs || {}).map(c => c.libelle).join(', ') || '—')}</td></tr>`).join('')}
      </tbody></table></div></details>` : '';
    z.innerHTML = `<section class="cm-carte" aria-labelledby="cm-sync-t"><h2 id="cm-sync-t">Synchroniser depuis l'intranet</h2>
      <p class="cm-note" style="margin-bottom:10px">Le dossier de l'intranet est la fiche unique du logement. Ici, ses valeurs partent vers Beds24 (fiche et chambre du logement relié uniquement). Aucun canal (Airbnb, Booking) n'est touché.</p>
      ${liens.length > 0 ? `<div class="cm-sync-tete"><label class="cm-note" for="cm-sync-dos">Logement</label><select id="cm-sync-dos">${opts}</select></div>` : ''}
      ${msg}${liens.length && S.dossier ? etapesRendre(S.dossier) : ''}${corps}${journal}</section>`;
  }

  async function syncDemarrer() {
    syncRendre();
    try {
      const r = await appelerSync({ action: 'liens' });
      SYNC.liens = r.liens || []; SYNC.journal = r.journal || [];
      if (!SYNC.dossier && SYNC.liens[0]) SYNC.dossier = SYNC.liens[0].dossier_id;
      if (SYNC.dossier) await etapesCharger(SYNC.dossier);
    } catch (e) { SYNC.liens = SYNC.liens || []; SYNC.message = { ok: false, texte: e.message }; }
    syncRendre();
  }

  async function syncApercu() {
    if (SYNC.occupe || !SYNC.dossier) return;
    SYNC.occupe = true; SYNC.message = null; syncRendre();
    try { SYNC.apercu = await appelerSync({ action: 'apercu', dossier_id: Number(SYNC.dossier) }); }
    catch (e) { SYNC.apercu = null; SYNC.message = { ok: false, texte: e.message }; }
    SYNC.occupe = false; syncRendre();
  }

  async function syncEnvoyer() {
    const a = SYNC.apercu;
    if (SYNC.occupe || !a) return;
    if (!etapeValidee(SYNC.dossier)) { SYNC.message = { ok: false, texte: 'Envoi bloqué : la validation du propriétaire en visio (étape 3) n\'est pas enregistrée.' }; syncRendre(); return; }
    const coches = [...document.querySelectorAll('#cm-sync-zone [data-cm-champ]:checked')].map(x => x.dataset.cmChamp);
    if (!coches.length) { SYNC.message = { ok: false, texte: 'Cochez au moins un champ à envoyer.' }; syncRendre(); return; }
    const lignes = a.champs.filter(c => coches.includes(c.cle)).map(c => `• ${c.libelle} : ${valeur(c, c.beds24) || 'vide'} → ${valeur(c, c.intranet)}`);
    if (!confirm(`Envoyer vers Beds24 (logement ${a.logement.id}) ?\n\n${lignes.join('\n')}\n\nAucun canal n'est touché. L'envoi est noté dans le journal.`)) return;
    SYNC.occupe = true; syncRendre();
    try {
      const r = await appelerSync({ action: 'envoyer', dossier_id: Number(SYNC.dossier), empreinte: a.empreinte, champs: coches });
      SYNC.apercu = r.champs ? r : null;
      SYNC.message = { ok: true, texte: `Envoyé vers Beds24 : ${a.champs.filter(c => (r.envoye || []).includes(c.cle)).map(c => c.libelle).join(', ')}.${(r.avertissements || []).length ? ' Avertissement de Beds24 : ' + r.avertissements.map(w => w.message || JSON.stringify(w)).join(' ; ') : ''}` };
    } catch (e) {
      if (e.donnees && e.donnees.champs) SYNC.apercu = e.donnees;
      SYNC.message = { ok: false, texte: e.message };
    }
    SYNC.occupe = false;
    try { const l = await appelerSync({ action: 'liens' }); SYNC.journal = l.journal || []; } catch (_) {}
    if (SYNC.message.ok && ctx.sb) { const garde = { ...SYNC }; await charger(ctx.sb, ctx.zoneId, false); Object.assign(SYNC, garde); }
    syncRendre();
  }

  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('#cm-sync-zone [data-cm-apercu], #cm-sync-zone [data-cm-envoyer], #cm-sync-zone [data-cm-ouvrir], #cm-sync-zone [data-cm-e3]');
    if (!t) return;
    if (t.hasAttribute('data-cm-apercu')) syncApercu();
    else if (t.hasAttribute('data-cm-envoyer')) syncEnvoyer();
    else if (t.hasAttribute('data-cm-e3')) etapeValider();
    else if (typeof g.openDos === 'function') g.openDos(Number(t.dataset.cmOuvrir));
  });
  document.addEventListener('change', e => {
    if (e.target && e.target.matches && e.target.matches('#cm-sync-zone [data-cm-champ]')) {
      const n = document.querySelectorAll('#cm-sync-zone [data-cm-champ]:checked').length;
      const b = document.querySelector('#cm-sync-zone [data-cm-envoyer]');
      if (b) { b.textContent = libelleEnvoi(n); b.disabled = !n || SYNC.occupe || !etapeValidee(SYNC.dossier); }
      return;
    }
    if (e.target && e.target.id === 'cm-logement') {
      choix = Number(e.target.value) || null;
      try { choix ? localStorage.setItem('mj-cm-logement', String(choix)) : localStorage.removeItem('mj-cm-logement'); } catch (_) {}
      if (ctx.sb) charger(ctx.sb, ctx.zoneId, false);
      return;
    }
    if (e.target && e.target.id === 'cm-sync-dos') { SYNC.dossier = e.target.value; SYNC.apercu = null; SYNC.message = null; syncRendre(); etapesCharger(SYNC.dossier).then(syncRendre); }
  });

  g.MJChannel = { charger, _rendre: (zoneId, d) => { style(); rendre(document.getElementById(zoneId), d); }, _sync: SYNC, _syncRendre: syncRendre, _ctx: c => { ctx = c; }, _etapesCharger: etapesCharger, _annonce: annonceCharger, _icalResume: icalResume, _ical: icalCharger };
})(window);
