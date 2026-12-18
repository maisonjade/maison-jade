// ══ CALENDRIER EN BANDES — module commun, 06/12 ══
// Modèle du Directeur marketing validé par Mélanie (action it-cal-cohote-detail-0612, maquette v8) :
// un mois par logement (plusieurs à la suite avec l'option nbMois, 11/12), une bande bordeaux par réservation, du milieu du jour d'arrivée au milieu du jour de départ ;
// prénom et prix sur la bande quand Beds24 les fournit (sinon la plateforme) ; dates fermées hachurées ;
// ligne « Aujourd'hui » ; toucher une bande ouvre la fiche de la réservation ; liste des séjours repliée dans la carte.
// Écrit une fois, réglé par espace (option « espace ») : co-hôte aujourd'hui ; direction, propriétaire, prestataire ensuite.
// Données attendues par logement : { nom, heures: { arrivee: '15:00', depart: '11:00' }, resas: [
//   { id, arrivee: 'AAAA-MM-JJ', depart: 'AAAA-MM-JJ', plateforme: 'Airbnb'|'Booking'|..., ferme: bool, nom?, prix?, devise? } ] }
// Toutes les valeurs affichées passent par esc().
(function (g) {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SYM = { EUR: '€', USD: '$', GBP: '£' };
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dt = s => new Date(s + 'T12:00:00');
  const long = s => dt(s).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const court = s => dt(s).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  const nuits = r => Math.round((dt(r.depart) - dt(r.arrivee)) / 864e5);
  const heure = h => h ? String(h).replace(/^0/, '').replace(/:00$/, ' h').replace(':', ' h ') : '';
  const montant = (v, dev) => v > 0 ? Math.round(v).toLocaleString('fr-FR') + ' ' + (SYM[dev] || dev || '€') : '';
  // Montant de la bande : le versement d'abord pour le propriétaire (maquette v8), le prix voyageur sinon.
  const prix = r => etat && etat.espace === 'proprio' ? (montant(r.versement, r.devise) || montant(r.prix, r.devise)) : montant(r.prix, r.devise);
  const libelle = r => r.nom || r.plateforme || 'Réservation';
  const balai = '<svg viewBox="0 0 24 24" aria-hidden="true" style="width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;flex:none"><path d="M14 3l-4 9M6 13h9l3 8H4zM9 13v8M13 13v8"/></svg>';
  const chev = gauche => `<svg viewBox="0 0 24 24" aria-hidden="true" style="width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round"><path d="${gauche ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}"/></svg>`;
  let etat = null;

  function style() {
    if (document.getElementById('cb-style')) return;
    const s = document.createElement('style'); s.id = 'cb-style';
    s.textContent = `.cb{display:grid;gap:14px;--cb-b:#542C35;--cb-d:#7D6139;--cb-dc:#D9C29A;--cb-f:#EAE1D6;--cb-t:#B9A99A;--cb-e:#43222A;--cb-e2:#6E4E55;--cb-i:#FBF8F3}
.cb-mois{display:grid;grid-template-columns:44px 1fr 44px;align-items:center}
.cb-mois b{font-family:var(--mj-font-titre,Georgia,serif);font-weight:600;font-size:24px;text-align:center;text-transform:capitalize}
.cb-mois button{width:44px;height:44px;border-radius:50%;border:1px solid var(--cb-f);background:#fff;color:var(--cb-b);cursor:pointer;display:grid;place-items:center;padding:0}
.cb-logs{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:14px}
@media(max-width:560px){.cb-logs{grid-template-columns:minmax(0,1fr)}}
.cb-log{background:#fff;border:1px solid var(--cb-f);border-radius:14px;padding:12px;display:grid;gap:10px;min-width:0;align-content:start}
.cb-mt{font-family:var(--mj-font-titre,Georgia,serif);font-weight:600;font-size:18px;text-transform:capitalize;color:var(--cb-e);margin:8px 0 2px}
.cb-ajout{min-height:44px;border-radius:999px;border:1px solid var(--cb-b);background:#fff;color:var(--cb-b);font-weight:600;font-size:14px;cursor:pointer;padding:0 18px}
.cb-ajout.plein{background:var(--cb-b);color:#F5EFE7}
.cb-log header{display:flex!important;justify-content:space-between;align-items:flex-start;gap:8px}
.cb-agr{flex:none;min-height:36px;border:1px solid var(--cb-f);border-radius:999px;background:#fff;color:var(--cb-b);font-size:12px;font-weight:600;padding:0 12px;cursor:pointer}
.cb-log.cb-grand{position:fixed;inset:0;z-index:2000;border-radius:0;overflow:auto;padding:16px max(16px,calc((100vw - 1100px)/2));align-content:start}
.cb-log.cb-grand .cb-c{height:92px;font-size:14px}.cb-log.cb-grand .cb-b{height:30px;line-height:30px;font-size:13px}
.cb-log.cb-grand header b{font-size:20px}
.cb-sv{display:grid;gap:6px;font-size:13px;border-top:1px solid var(--cb-f);padding-top:10px}
.cb-sv p{margin:0;display:flex;justify-content:space-between;gap:10px}.cb-sv p b{font-weight:600;text-align:right}
.cb-sv .cb-notes{display:block;white-space:pre-wrap;background:#fff;border:1px solid var(--cb-f);border-radius:8px;padding:8px 10px;color:var(--cb-e)}
.cb-svf{display:grid;gap:10px;font-size:13px;border-top:1px solid var(--cb-f);padding-top:10px}
.cb-svf label{display:grid;gap:4px;font-weight:600;color:var(--cb-e)}
.cb-svf input,.cb-svf select,.cb-svf textarea{font:inherit;font-weight:400;font-size:16px;padding:8px 10px;border:1px solid var(--cb-f);border-radius:8px;background:#fff;min-width:0}
.cb-svf .cb-2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.cb-svf .cb-ok{display:flex;gap:8px;align-items:center;font-weight:500}.cb-svf .cb-ok input{width:20px;height:20px}
.cb-svf .cb-msg{margin:0;font-size:12px;color:#8A2D2D}
.cb-ajout.cb-discret{min-height:40px;border:0;background:none;text-decoration:underline;text-underline-offset:3px;font-weight:500;font-size:13px;justify-self:start;padding:0 4px}
.cb-liste li[data-cb-aller]{cursor:pointer}.cb-liste li[data-cb-aller]:hover span:first-child{text-decoration:underline}
.cb-log header{position:static;display:block;background:none;padding:0;margin:0;color:inherit;box-shadow:none}
.cb-log header b{font-size:15px;display:block;color:var(--cb-e)}
.cb-log header span{font-size:12px;color:var(--cb-e2)}
.cb-auj{display:flex;gap:8px;align-items:flex-start;background:var(--cb-i);border-radius:8px;padding:8px 10px;font-size:13px;margin:0;color:var(--cb-e)}
.cb-auj b{color:var(--cb-d);font-size:11px;letter-spacing:.12em;text-transform:uppercase;padding-top:2px;flex:none}
.cb-jt{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));text-align:center;font-size:11px;font-weight:600;color:var(--cb-e2)}
.cb-sem{position:relative;display:grid;grid-template-columns:repeat(7,minmax(0,1fr));border-top:1px solid var(--cb-f)}
.cb-c{height:58px;padding:5px 0 0 6px;font-size:12px;font-variant-numeric:tabular-nums;color:var(--cb-e);border-left:1px solid var(--cb-f)}
.cb-c:first-child{border-left:0}
.cb-c.passe{color:var(--cb-t)}
.cb-c.fer{background:repeating-linear-gradient(45deg,var(--cb-f) 0 3px,#fff 3px 7px)}
.cb-c.fer span{background:#fff;border-radius:4px;padding:0 3px;margin-left:-3px}
.cb-c.auj span{display:inline-grid;place-items:center;min-width:22px;height:22px;border-radius:50%;background:var(--cb-b);color:#F5EFE7;font-weight:700;margin:-3px 0 0 -4px}
.cb-b{position:absolute;bottom:7px;height:26px;border:0;border-radius:13px;background:var(--cb-b);color:#fff;font:600 11px/26px var(--mj-font-texte,sans-serif);padding:0 6px 0 8px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;text-align:left;cursor:pointer}
.cb-b.sg{border-top-left-radius:0;border-bottom-left-radius:0}.cb-b.sd{border-top-right-radius:0;border-bottom-right-radius:0}
.cb-b.passe{background:var(--cb-t)}
.cb-b.sel{box-shadow:0 0 0 2px #fff,0 0 0 4px var(--cb-d)}
.cb-b:focus-visible{outline:2px solid var(--cb-d);outline-offset:2px}
.cb-leg{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:12px;color:var(--cb-e2);margin:0;padding:0;list-style:none}
.cb-leg li{display:flex;align-items:center;gap:6px}
.cb-leg i{display:block;flex:none;width:26px;height:12px;border-radius:6px;background:var(--cb-b)}
.cb-leg i.f{border-radius:3px;width:18px;background:repeating-linear-gradient(45deg,var(--cb-t) 0 3px,#fff 3px 7px)}
.cb-fiche{background:var(--cb-i);border:1px solid var(--cb-f);border-radius:12px;padding:14px;display:grid;gap:12px;color:var(--cb-e)}
.cb-fiche .vide{font-size:13px;color:var(--cb-e2);margin:0}
.cb-haut{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.cb-haut h3{font-family:var(--mj-font-titre,Georgia,serif);font-weight:600;font-size:26px;line-height:1.05;margin:4px 0 0}
.cb-plat{font-size:11px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--cb-d)}
.cb-prix{font-family:var(--mj-font-titre,Georgia,serif);font-weight:600;font-size:28px;line-height:1;white-space:nowrap;text-align:right}
.cb-prix small{display:block;font-family:var(--mj-font-texte,sans-serif);font-weight:400;font-size:11px;color:var(--cb-e2);margin-top:4px}
.cb-io{display:grid;grid-template-columns:1fr 1fr;border-top:1px solid var(--cb-f);border-bottom:1px solid var(--cb-f)}
.cb-io div{padding:10px 0}.cb-io div+div{border-left:1px solid var(--cb-f);padding-left:14px}
.cb-io small{display:block;font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--cb-e2)}
.cb-io b{display:block;font-size:15px;font-weight:600}.cb-io em{font-style:normal;font-size:13px;color:var(--cb-e2)}
.cb-men{display:flex;gap:8px;align-items:center;font-size:13px;font-weight:500;margin:0}.cb-men svg{color:var(--cb-d)}
.cb-petit{font-size:12px;color:var(--cb-e2);margin:0}
.cb-vers{display:flex;justify-content:space-between;gap:12px;margin:-4px 0 0;font-size:13px;color:var(--cb-e2)}.cb-vers b{color:var(--cb-e);font-weight:600}
.cb-liste summary{cursor:pointer;font-size:13px;font-weight:600;color:var(--cb-e);min-height:32px;display:flex;align-items:center}
.cb-liste ul{list-style:none;margin:6px 0 0;padding:0}
.cb-liste li{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid var(--cb-f);font-size:13px}
.cb-liste li span:last-child{color:var(--cb-e2);text-align:right}
.cb-note{font-size:12px;color:var(--cb-e2);margin:0}
.cb-b.occ{background:var(--cb-t);cursor:default;pointer-events:none}
.cb-m{position:absolute;bottom:5px;width:30px;height:30px;margin-left:-15px;border-radius:50%;border:2px solid #fff;background:var(--cb-b);color:#F5EFE7;display:grid;place-items:center;cursor:pointer;padding:0;z-index:2}
.cb-m svg{width:16px;height:16px}.cb-m.att{background:var(--cb-dc);color:var(--cb-e)}.cb-m.sel{box-shadow:0 0 0 2px var(--cb-d)}
.cb-leg i.r{width:14px;height:14px;border-radius:50%}.cb-leg i.att{background:var(--cb-dc)}.cb-leg i.occ{background:var(--cb-t)}
.cb-mission{min-height:46px;border-radius:999px;border:0;background:var(--cb-b);color:#F5EFE7;font-weight:600;font-size:14px;cursor:pointer}`;
    document.head.appendChild(s);
  }

  // Ligne « Aujourd'hui » : départs et arrivées du jour, avec les heures du logement.
  function ligneAuj(l, auj) {
    if (etat.espace === 'presta') {
      const m = (l.menages || []).find(x => x.date === auj);
      return `<p class="cb-auj"><b>Aujourd'hui</b><span>${m ? `Ménage à faire${m.heure ? ' à partir de ' + esc(heure(m.heure)) : ''}${m.arriveeMeme ? ', terminé avant l\'arrivée suivante' : ''}${m.ok ? '' : ' (à confirmer)'}.` : 'Aucun ménage aujourd\'hui.'}</span></p>`;
    }
    const dep = l.resas.filter(r => !r.ferme && r.depart === auj), arr = l.resas.filter(r => !r.ferme && r.arrivee === auj);
    const hd = heure(l.heures?.depart), ha = heure(l.heures?.arrivee);
    const p = [];
    dep.forEach(r => p.push(`${esc(libelle(r))} part${hd ? ' avant ' + hd : ''}. Ménage.`));
    arr.forEach(r => p.push(`${esc(libelle(r))} arrive${ha ? ' dès ' + ha : ''}.`));
    if (!p.length) {
      const enCours = l.resas.find(r => !r.ferme && r.arrivee < auj && r.depart > auj);
      p.push(enCours ? `Séjour en cours, départ ${court(enCours.depart).replace(/\.$/, '')}.` : 'Aucune arrivée ni départ.');
    }
    return `<p class="cb-auj"><b>Aujourd'hui</b><span>${p.join(' ')}</span></p>`;
  }

  function grille(l, li, an, mois) {
    const auj = iso(new Date());
    const nb = new Date(an, mois + 1, 0).getDate(), decal = (new Date(an, mois, 1).getDay() + 6) % 7, rangs = Math.ceil((decal + nb) / 7);
    const j = d => `${an}-${String(mois + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const premier = j(1), dernier = j(nb);
    const ferme = d => l.resas.some(r => r.ferme && j(d) >= r.arrivee && j(d) < r.depart);
    // Position continue dans la grille du mois : case (decal + jour - 1), + 0,5 pour le milieu du jour.
    const x = s => decal + Number(s.slice(8)) - 1 + 0.5;
    const bandes = l.resas.map((s, i) => {
      if (s.ferme || s.depart <= premier || s.arrivee > dernier) return null;
      const debutDansMois = s.arrivee >= premier, finDansMois = s.depart <= dernier;
      const deb = debutDansMois ? x(s.arrivee) : decal, fin = finDansMois ? x(s.depart) : decal + nb;
      const morceaux = [];
      for (let r = Math.floor(deb / 7); r * 7 < fin; r++) {
        const a = Math.max(deb, r * 7), z = Math.min(fin, r * 7 + 7);
        if (z - a > 0.01) morceaux.push({ r, a: a - r * 7, z: z - r * 7, rondG: a === deb && debutDansMois, rondD: z === fin && finDansMois });
      }
      const plusLong = morceaux.reduce((m, k) => (k.z - k.a > m.z - m.a ? k : m), morceaux[0] || { a: 0, z: 0 });
      return { s, i, morceaux, plusLong };
    }).filter(Boolean);
    let h = '<div class="cb-jt" aria-hidden="true">' + ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(x => `<div>${x}</div>`).join('') + '</div>';
    for (let r = 0; r < rangs; r++) {
      h += '<div class="cb-sem">';
      for (let c = 0; c < 7; c++) {
        const d = r * 7 + c - decal + 1;
        if (d < 1 || d > nb) { h += '<div class="cb-c" aria-hidden="true"></div>'; continue; }
        const cl = ['cb-c']; if (j(d) < auj) cl.push('passe'); if (j(d) === auj) cl.push('auj'); if (ferme(d)) cl.push('fer');
        h += `<div class="${cl.join(' ')}"><span>${d}</span></div>`;
      }
      bandes.forEach(({ s, i, morceaux, plusLong }) => {
        morceaux.filter(k => k.r === r).forEach(k => {
          const larg = k.z - k.a, p = prix(s);
          if (etat.espace === 'presta') {   // logement occupé : bande taupe, ni nom ni prix, non cliquable
            h += `<span class="cb-b occ${k.rondG ? '' : ' sg'}${k.rondD ? '' : ' sd'}" aria-hidden="true" style="left:calc(${k.a / 7 * 100}% + 2px);width:calc(${(k.z - k.a) / 7 * 100}% - 4px)"></span>`;
            return;
          }
          const cl = ['cb-b']; if (!k.rondG) cl.push('sg'); if (!k.rondD) cl.push('sd');
          if (s.depart <= auj) cl.push('passe'); if (etat.sel === li + ':' + i) cl.push('sel');
          const txt = k === plusLong ? (larg >= 2 && p ? `${libelle(s)} · ${p}` : libelle(s)) : '';
          h += `<button type="button" class="${cl.join(' ')}" data-cb="${li}:${i}" style="left:calc(${k.a / 7 * 100}% + 2px);width:calc(${larg / 7 * 100}% - 4px)" aria-label="${esc(libelle(s))}, ${esc(s.plateforme || '')}, du ${esc(long(s.arrivee))} au ${esc(court(s.depart))}${p ? ', ' + esc(p) : ''}">${esc(txt)}</button>`;
        });
      });
      if (etat.espace === 'presta' || etat.espace === 'cohote') (l.menages || []).forEach((m, i) => {
        if (m.date < premier || m.date > dernier) return;
        const xm = x(m.date); if (Math.floor(xm / 7) !== r) return;
        h += `<button type="button" class="cb-m${m.ok ? '' : ' att'}${etat.sel === 'm' + li + ':' + i ? ' sel' : ''}" data-cbm="${li}:${i}" style="left:${(xm - r * 7) / 7 * 100}%" aria-label="Ménage ${esc(long(m.date))}, ${m.ok ? 'accepté' : 'à confirmer'}">${balai}</button>`;
      });
      h += '</div>';
    }
    return h;
  }

  function fiche(l, s) {
    if (!s) return '<p class="vide">Touchez une réservation pour voir sa fiche.</p>';
    const sv = s.suivi || {};
    const ha = heure(sv.heure_arrivee || l.heures?.arrivee), hd = heure(sv.heure_depart || l.heures?.depart);
    const nom = s.nom || `Voyageur ${s.plateforme || ''}`.trim();
    const pv = montant(s.prix, s.devise), vs = montant(s.versement, s.devise), proprio = etat.espace === 'proprio';
    const p = proprio ? (vs || pv) : pv;
    const legende = proprio && vs ? `versé par ${s.plateforme || 'la plateforme'}` : 'payé par le voyageur';
    const ligne = proprio ? (vs && pv ? ['Payé par le voyageur', pv] : null) : (vs ? ['Versement au propriétaire', vs] : null);
    return `<div class="cb-haut"><div><span class="cb-plat">${esc(s.plateforme || 'Réservation')} · ${nuits(s)} nuit${nuits(s) > 1 ? 's' : ''}</span><h3>${esc(nom)}</h3></div>
      ${p ? `<div class="cb-prix">${esc(p)}<small>${esc(legende)}</small></div>` : ''}</div>
      ${ligne ? `<p class="cb-vers"><span>${esc(ligne[0])}</span><b>${esc(ligne[1])}</b></p>` : ''}
      <div class="cb-io"><div><small>Arrivée</small><b>${esc(court(s.arrivee))}</b>${ha ? `<em>dès ${ha}</em>` : ''}</div><div><small>Départ</small><b>${esc(court(s.depart))}</b>${hd ? `<em>avant ${hd}</em>` : ''}</div></div>
      ${s.voyageurs ? `<p class="cb-men"><span>${esc(s.voyageurs)}</span></p>` : ''}
      ${blocSuivi(l, s)}
      ${ligneMenage(l, s, hd)}
      ${!s.nom && !p && etat.espace !== 'proprio' ? `<p class="cb-petit">${s.plateforme === 'Booking' ? 'Booking ne transmet ni nom ni prix par calendrier, et ne distingue pas un séjour d\'une date fermée.' : 'Nom et prix : transmis par la plateforme une fois reliée en direct à Beds24.'}</p>` : ''}`;
  }

  // 18/12 (demande de Mélanie) : suivi de la réservation. Heures réelles, options arrivée tôt / départ tard (prix réglé par
  // virement ou via Airbnb, sans frais ajoutés), notes internes. Co-hôte et direction modifient ; le propriétaire voit
  // heures et options ; le prestataire n'a pas cette fiche (il voit les heures dans ses missions).
  function blocSuivi(l, s) {
    const sv = s.suivi; if (!sv || etat.espace === 'presta') return '';
    const li = etat.logements.indexOf(l), i = l.resas.indexOf(s), dev = s.devise || 'EUR';
    if (etat.edition === li + ':' + i) return `<form class="cb-svf" data-cb-svf="${li}:${i}">
      <div class="cb-2"><label>Arrivée à<input type="time" name="ha" value="${esc(sv.heure_arrivee || l.heures?.arrivee || '')}"></label>
        <label>Départ à<input type="time" name="hd" value="${esc(sv.heure_depart || l.heures?.depart || '')}"></label></div>
      <div class="cb-2"><label>Arrivée tôt (prix)<input type="number" name="ot" min="0" step="1" inputmode="decimal" value="${sv.opt_arrivee_tot || ''}" placeholder="0"></label>
        <label>Départ tard (prix)<input type="number" name="od" min="0" step="1" inputmode="decimal" value="${sv.opt_depart_tard || ''}" placeholder="0"></label></div>
      <div class="cb-2"><label>Réglé par<select name="pa"><option value="virement"${sv.opt_paiement !== 'airbnb' ? ' selected' : ''}>Virement</option><option value="airbnb"${sv.opt_paiement === 'airbnb' ? ' selected' : ''}>Airbnb</option></select></label>
        <label class="cb-ok"><input type="checkbox" name="py"${sv.opt_paye ? ' checked' : ''}>Options payées</label></div>
      ${sv.modifiable ? `<label>Notes de suivi (internes)<textarea name="no" rows="3" maxlength="4000">${esc(sv.notes || '')}</textarea></label>` : ''}
      <p class="cb-msg" aria-live="polite"></p>
      <div class="cb-2"><button type="button" class="cb-ajout" data-cb-svannule>Annuler</button><button type="submit" class="cb-ajout plein">Enregistrer</button></div></form>`;
    const opts = [sv.opt_arrivee_tot > 0 ? ['Arrivée tôt', montant(sv.opt_arrivee_tot, dev)] : null, sv.opt_depart_tard > 0 ? ['Départ tard', montant(sv.opt_depart_tard, dev)] : null].filter(Boolean);
    const regl = opts.length ? `${sv.opt_paiement === 'airbnb' ? 'via Airbnb' : 'par virement'} · ${sv.opt_paye ? 'payé' : 'à encaisser'}` : '';
    const lignes = opts.map(([a, b]) => `<p><span>${esc(a)}</span><b>${esc(b)}</b></p>`).join('') + (regl ? `<p><span>Règlement des options</span><b>${esc(regl)}</b></p>` : '');
    const notes = sv.notes && etat.espace !== 'proprio' ? `<span class="cb-notes">${esc(sv.notes)}</span>` : '';   // notes internes : jamais côté propriétaire
    const bouton = sv.modifiable ? `<button type="button" class="cb-ajout" data-cb-svedit="${li}:${i}">${lignes || notes ? 'Modifier le suivi' : 'Heures, options et notes'}</button>` : '';
    return lignes || notes || bouton ? `<div class="cb-sv">${lignes}${notes}${bouton}</div>` : '';
  }

  // Co-hôte (11/12) : la fiche dit si le ménage du départ est vraiment prévu, et permet de l'ajouter.
  function ligneMenage(l, s, hd) {
    if (etat.espace !== 'cohote' || !l.menages) return `<p class="cb-men">${balai}<span>Ménage ${esc(long(s.depart))}${hd ? ', après ' + hd : ''}</span></p>`;
    const li = etat.logements.indexOf(l), m = l.menages.find(x => x.date === s.depart);
    if (m) return `<p class="cb-men">${balai}<span>Ménage prévu ${esc(long(m.date))}${m.heure ? ' à ' + esc(heure(m.heure)) : ''} · ${m.presta ? esc(m.presta) + (m.ok ? ' (accepté)' : ' (à confirmer)') : 'prestataire à attribuer'}</span></p>`;
    return `<p class="cb-men">${balai}<span>Aucun ménage prévu pour ce départ.</span></p>
      <button type="button" class="cb-ajout plein" data-cb-ajout="${li}|${esc(s.depart)}">Ajouter le ménage du ${esc(court(s.depart))}</button>`;
  }

  function ficheMenage(l, m) {
    if (!m) return '<p class="vide">Touchez une pastille ménage pour voir la mission.</p>';
    if (etat.espace === 'cohote') return `<div class="cb-haut"><div><span class="cb-plat">Ménage · ${m.presta ? (m.ok ? 'accepté' : 'à confirmer') : 'prestataire à attribuer'}</span><h3>${esc(long(m.date))}</h3></div>
      ${montant(m.prix, m.devise) ? `<div class="cb-prix">${esc(montant(m.prix, m.devise))}<small>prix prestataire</small></div>` : ''}</div>
      <div class="cb-io"><div><small>À partir de</small><b>${esc(heure(m.heure) || heure(l.heures?.depart) || '—')}</b><em>après le départ</em></div>
        <div><small>Prestataire</small><b>${esc(m.presta || 'À attribuer')}</b><em>${m.presta ? 'notifié' : 'rubrique Ménages et prestataires'}</em></div></div>`;
    const p = montant(m.prix, m.devise);
    return `<div class="cb-haut"><div><span class="cb-plat">Ménage · ${m.ok ? 'accepté' : 'à confirmer'}</span><h3>${esc(long(m.date))}</h3></div>
      ${p ? `<div class="cb-prix">${esc(p)}<small>votre prix</small></div>` : ''}</div>
      <div class="cb-io"><div><small>À partir de</small><b>${esc(heure(m.heure) || '11 h')}</b><em>départ des voyageurs</em></div>
        <div><small>${m.arriveeMeme ? 'Terminé avant' : 'Arrivée suivante'}</small><b>${m.arriveeMeme ? esc(heure(m.arriveeHeure || l.heures?.arrivee) || 'l\'arrivée') : 'pas ce jour'}</b><em>${m.arriveeMeme ? 'arrivée le jour même' : 'vous avez la journée'}</em></div></div>
      <button type="button" class="cb-mission" data-cb-mission="${esc(m.id)}">Ouvrir la mission</button>`;
  }

  function liste(l) {
    if (etat.espace === 'presta') {
      const auj = iso(new Date()), av = (l.menages || []).filter(m => m.date >= auj);
      return `<details class="cb-liste"><summary>Ménages à venir (${av.length})</summary>${av.length ? `<ul>${av.map(m => `<li><span>${esc(court(m.date))}</span><span>${m.ok ? 'Accepté' : 'À confirmer'}</span></li>`).join('')}</ul>` : '<p class="cb-note">Aucun ménage à venir.</p>'}</details>`;
    }
    const auj = iso(new Date());
    const av = l.resas.filter(r => r.depart >= auj);
    const lignes = av.map(r => `<li${r.ferme ? '' : ` data-cb-aller="${etat.logements.indexOf(l)}:${l.resas.indexOf(r)}"`}><span>${esc(court(r.arrivee))} → ${esc(court(r.depart))}</span><span>${r.ferme ? 'Fermé' : `${nuits(r)} nuit${nuits(r) > 1 ? 's' : ''} · ${esc(r.plateforme || '')}`}</span></li>`).join('');
    const ajout = etat.espace === 'cohote' && l.menages ? `<button type="button" class="cb-ajout cb-discret" data-cb-ajout="${etat.logements.indexOf(l)}|">+ Ménage à une autre date</button>` : '';
    return `<details class="cb-liste"><summary>Séjours à venir (${av.filter(r => !r.ferme).length})</summary>${lignes ? `<ul>${lignes}</ul>` : '<p class="cb-note">Aucun séjour à venir.</p>'}</details>${ajout}`;
  }

  function moisAffiches() {
    return Array.from({ length: etat.nbMois }, (_, k) => { const d = new Date(etat.an, etat.mois + k, 1); return [d.getFullYear(), d.getMonth()]; });
  }

  function rendre() {
    const z = document.getElementById(etat.zone); if (!z) return;
    const auj = iso(new Date());
    const ms = moisAffiches(), nomM = ([a, m], o) => new Date(a, m, 15).toLocaleDateString('fr-FR', o);
    const titre = ms.length > 1 ? `${nomM(ms[0], { month: 'long' })} → ${nomM(ms[ms.length - 1], { month: 'long', year: 'numeric' })}` : nomM(ms[0], { month: 'long', year: 'numeric' });
    const cartes = etat.logements.map((l, li) => {
      const hs = [l.suivi ? 'Suivi par ' + l.suivi : '', l.heures?.arrivee ? 'Arrivée dès ' + heure(l.heures.arrivee) : '', l.heures?.depart ? 'départ avant ' + heure(l.heures.depart) : ''].filter(Boolean).join(' · ');
      const [sl, si] = String(etat.sel || '').split(':').map(Number);
      const grand = etat.grand === li;
      return `<section class="cb-log${grand ? ' cb-grand' : ''}"${grand ? ' role="dialog" aria-modal="true"' : ''}><header><div><b>${esc(l.nom)}</b>${hs ? `<span>${esc(hs)}</span>` : ''}</div>
        <button type="button" class="cb-agr" data-cb-agr="${li}" aria-label="${grand ? 'Réduire le calendrier' : 'Agrandir le calendrier'}">${grand ? 'Fermer ✕' : 'Agrandir ⤢'}</button></header>
        ${ligneAuj(l, auj)}
        <div>${moisAffiches().map(([an, mo], k) => (etat.nbMois > 1 ? `<p class="cb-mt">${esc(new Date(an, mo, 15).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }))}</p>` : '') + grille(l, li, an, mo)).join('')}</div>
        <div class="cb-fiche" id="cb-fiche-${li}" aria-live="polite">${etat.espace === 'presta' ? ficheMenage(l, String(etat.sel || '').startsWith('m' + li + ':') ? l.menages[Number(String(etat.sel).split(':')[1])] : null) : fiche(l, sl === li ? l.resas[si] : null)}</div>
        ${liste(l)}</section>`;
    }).join('');
    z.innerHTML = `<div class="cb">
      <div class="cb-mois"><button type="button" data-cb-mois="-1" aria-label="Mois précédent">${chev(1)}</button><b>${esc(titre)}</b><button type="button" data-cb-mois="1" aria-label="Mois suivant">${chev(0)}</button></div>
      <ul class="cb-leg">${etat.espace === 'presta' ? '<li><i class="r"></i>ménage accepté</li><li><i class="r att"></i>à confirmer</li><li><i class="occ"></i>logement occupé</li>' : '<li><i></i>réservation, de l\'arrivée au départ</li><li><i class="f"></i>fermé</li>'}</ul>
      <div class="cb-logs">${cartes || '<p class="cb-note">Aucun logement.</p>'}</div></div>`;
  }

  function afficher(zone, logements, opts) {
    style();
    const prec = etat && etat.zone === zone ? etat : null;
    const d = new Date();
    etat = { zone, logements, espace: (opts && opts.espace) || 'cohote', nbMois: Math.max(1, Number(opts && opts.nbMois) || 1), grand: null, edition: null, an: prec ? prec.an : d.getFullYear(), mois: prec ? prec.mois : d.getMonth(), sel: null };
    // fiche ouverte d'office : la réservation en cours ou la prochaine, sur le premier logement qui en a une
    const auj = iso(d);
    for (let li = 0; li < logements.length && !etat.sel; li++) {
      if (etat.espace === 'presta') { const i = (logements[li].menages || []).findIndex(m => m.date >= auj); if (i >= 0) etat.sel = 'm' + li + ':' + i; continue; }
      const i = logements[li].resas.findIndex(r => !r.ferme && r.depart >= auj);
      if (i >= 0) etat.sel = li + ':' + i;
    }
    rendre();
  }

  document.addEventListener('click', e => {
    if (!etat) return;
    const m = e.target.closest('[data-cb-mois]');
    if (m && document.getElementById(etat.zone)?.contains(m)) {
      etat.mois += Number(m.dataset.cbMois);
      if (etat.mois < 0) { etat.mois = 11; etat.an--; } else if (etat.mois > 11) { etat.mois = 0; etat.an++; }
      return rendre();
    }
    const bm = e.target.closest('[data-cbm]');
    if (bm && document.getElementById(etat.zone)?.contains(bm)) {
      const [li, i] = bm.dataset.cbm.split(':').map(Number);
      etat.sel = 'm' + li + ':' + i;
      document.querySelectorAll(`#${etat.zone} .cb-m.sel`).forEach(x => x.classList.remove('sel'));
      bm.classList.add('sel');
      const f = document.getElementById('cb-fiche-' + li);
      if (f) f.innerHTML = ficheMenage(etat.logements[li], etat.logements[li].menages[i]);
      return;
    }
    const mi = e.target.closest('[data-cb-mission]');
    if (mi && document.getElementById(etat.zone)?.contains(mi)) {
      document.dispatchEvent(new CustomEvent('mj-ouvrir-mission', { detail: { id: mi.dataset.cbMission } }));
      return;
    }
    const ag = e.target.closest('[data-cb-agr]');
    if (ag && document.getElementById(etat.zone)?.contains(ag)) {
      const li = Number(ag.dataset.cbAgr); etat.grand = etat.grand === li ? null : li;
      document.documentElement.style.overflow = etat.grand === null ? '' : 'hidden';
      return rendre();
    }
    const ed = e.target.closest('[data-cb-svedit]');
    if (ed && document.getElementById(etat.zone)?.contains(ed)) {
      etat.edition = ed.dataset.cbSvedit; const [li, i] = etat.edition.split(':').map(Number);
      const f = document.getElementById('cb-fiche-' + li); if (f) f.innerHTML = fiche(etat.logements[li], etat.logements[li].resas[i]);
      return;
    }
    const an = e.target.closest('[data-cb-svannule]');
    if (an && document.getElementById(etat.zone)?.contains(an)) {
      const [li, i] = etat.edition.split(':').map(Number); etat.edition = null;
      const f = document.getElementById('cb-fiche-' + li); if (f) f.innerHTML = fiche(etat.logements[li], etat.logements[li].resas[i]);
      return;
    }
    const al = e.target.closest('[data-cb-aller]');
    if (al && document.getElementById(etat.zone)?.contains(al)) {
      const [li, i] = al.dataset.cbAller.split(':').map(Number), r = etat.logements[li].resas[i];
      etat.an = Number(r.arrivee.slice(0, 4)); etat.mois = Number(r.arrivee.slice(5, 7)) - 1; etat.sel = li + ':' + i;
      rendre();
      document.getElementById('cb-fiche-' + li)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const aj = e.target.closest('[data-cb-ajout]');
    if (aj && document.getElementById(etat.zone)?.contains(aj)) {
      const [li, date] = aj.dataset.cbAjout.split('|'), l = etat.logements[Number(li)];
      document.dispatchEvent(new CustomEvent('mj-ajouter-menage', { detail: { logement: l, date, heure: l.heures?.depart || '' } }));
      return;
    }
    const b = e.target.closest('[data-cb]');
    if (b && document.getElementById(etat.zone)?.contains(b)) {
      etat.sel = b.dataset.cb;
      const [li, i] = etat.sel.split(':').map(Number);
      document.querySelectorAll(`#${etat.zone} .cb-b.sel`).forEach(x => x.classList.remove('sel'));
      document.querySelectorAll(`#${etat.zone} [data-cb="${etat.sel}"]`).forEach(x => x.classList.add('sel'));
      const f = document.getElementById('cb-fiche-' + li);
      if (f) f.innerHTML = fiche(etat.logements[li], etat.logements[li].resas[i]);
      // Agenda sur plusieurs mois : la fiche est sous les mois, on l'amène à l'écran si elle n'y est pas.
      if (f && etat.nbMois > 1) { const r = f.getBoundingClientRect(); if (r.top > innerHeight || r.bottom < 0) f.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    }
  });

  document.addEventListener('submit', e => {
    const f = e.target.closest && e.target.closest('[data-cb-svf]');
    if (!f || !etat || !document.getElementById(etat.zone)?.contains(f)) return;
    e.preventDefault();
    const [li, i] = f.dataset.cbSvf.split(':').map(Number), l = etat.logements[li], s = l.resas[i], v = new FormData(f);
    const val = { heure_arrivee: String(v.get('ha') || ''), heure_depart: String(v.get('hd') || ''),
      opt_arrivee_tot: Number(v.get('ot')) || 0, opt_depart_tard: Number(v.get('od')) || 0, opt_paiement: String(v.get('pa') || 'virement'),
      opt_paye: v.get('py') === 'on', notes: v.has('no') ? String(v.get('no') || '') : (s.suivi.notes || '') };
    // Heure par défaut du logement : on n'enregistre que ce qui s'en écarte.
    if (val.heure_arrivee === (l.heures?.arrivee || '')) val.heure_arrivee = '';
    if (val.heure_depart === (l.heures?.depart || '')) val.heure_depart = '';
    const msg = f.querySelector('.cb-msg'), btn = f.querySelector('[type=submit]'); btn.disabled = true; msg.textContent = '';
    const fini = (err) => {
      btn.disabled = false;
      if (err) { msg.textContent = String(err); return; }
      Object.assign(s.suivi, val); etat.edition = null;
      const fe = document.getElementById('cb-fiche-' + li); if (fe) fe.innerHTML = fiche(l, s);
    };
    document.dispatchEvent(new CustomEvent('mj-suivi-enregistrer', { detail: { reservationId: s.suivi.id, valeurs: val, fini } }));
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && etat && etat.grand !== null) { etat.grand = null; document.documentElement.style.overflow = ''; rendre(); }
  });

  g.MJCalendrier = { afficher };
})(window);
