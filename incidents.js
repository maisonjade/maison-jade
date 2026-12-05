// ══ INCIDENTS — module co-hôte (cohote.html), 06/12 ══
// Décision de Mélanie du 3/12 : la co-hôte déclare et suit les incidents (table tickets) de SES logements.
// Règles en base : création et mise à jour limitées à ses logements ; suppression réservée à la direction.
// Toutes les valeurs affichées passent par esc().
(function (g) {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PRIO = { urgent: 'Urgent', haute: 'Haute', normale: 'Normale', basse: 'Basse' };
  const STAT = { urgent: ['Urgent', 'ko'], todo: ['À traiter', ''], encours: ['En cours', ''], resolu: ['Résolu', 'ok'] };
  let ctx = null;

  function style() {
    if (document.getElementById('in-style')) return;
    const s = document.createElement('style'); s.id = 'in-style';
    s.textContent = `.in{display:flex;flex-direction:column;gap:10px}
.in h2{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--ink3,#6E4E55);margin:18px 0 4px;font-weight:600}
.in-c{background:var(--surface,#FBF8F3);border:1px solid var(--border,#EAE1D6);border-radius:12px;padding:12px 14px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px 12px;align-items:center}
.in-c.urg{border-color:#A33A2E;box-shadow:0 0 0 1px #A33A2E inset}
.in-c h3{margin:0;font-size:15px}.in-c p{margin:2px 0 0;font-size:13px;color:var(--ink3,#6E4E55)}
.in-b{display:inline-block;font-size:12px;padding:3px 10px;border-radius:20px;background:#FBF3DD;color:#7D6139}.in-b.ok{background:#E8F5EE;color:#2D6A4F}.in-b.ko{background:#FBEDEB;color:#A33A2E}
.in select,.in input,.in textarea{padding:9px 10px;border:1px solid var(--border,#EAE1D6);border-radius:8px;background:#fff;font:inherit;font-size:14px;min-height:42px;max-width:100%}
.in-f{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px}.in-v{color:var(--ink3,#6E4E55);font-size:13px;padding:6px 2px}
@media (max-width:560px){.in-c{grid-template-columns:minmax(0,1fr)}}`;
    document.head.appendChild(s);
  }

  async function charger(sb, zoneId, biens) {
    const z = document.getElementById(zoneId); if (!z) return;
    style(); ctx = { sb, zoneId, biens, liste: (biens() || []).filter(b => b.id) };
    z.innerHTML = '<div class="in-v">Chargement…</div>';
    const ids = ctx.liste.map(b => String(b.id));
    const { data, error } = ids.length ? await sb.from('tickets').select('*').in('dossier_id', ids).order('created_at', { ascending: false }) : { data: [] };
    if (error) { z.innerHTML = '<div class="in-v">Incidents indisponibles pour le moment.</div>'; return; }
    ctx.tickets = data || [];
    rendre();
  }
  const nomBien = id => (ctx.liste.find(b => String(b.id) === String(id)) || {}).nom || 'Logement';

  function rendre() {
    const z = document.getElementById(ctx.zoneId);
    const ouverts = ctx.tickets.filter(t => t.statut !== 'resolu'), clos = ctx.tickets.filter(t => t.statut === 'resolu');
    const carte = t => `<div class="in-c${t.priorite === 'urgent' && t.statut !== 'resolu' ? ' urg' : ''}">
      <div><h3>${esc(t.titre)}</h3><p>${esc(nomBien(t.dossier_id))} · ${esc(PRIO[t.priorite] || t.priorite || '')} · ${esc(new Date(t.created_at).toLocaleDateString('fr-FR'))}${t.artisan ? ' · ' + esc(t.artisan) : ''}</p>
      ${t.description ? `<p>${esc(t.description)}</p>` : ''}</div>
      <div><select aria-label="Statut de ${esc(t.titre)}" data-in-st="${esc(t.id)}">${Object.entries(STAT).map(([k, v]) => `<option value="${k}"${k === t.statut ? ' selected' : ''}>${v[0]}</option>`).join('')}</select></div></div>`;
    z.innerHTML = `<div class="in">
      <h2>Déclarer un incident</h2>
      <form class="in-c" id="in-form" style="grid-template-columns:1fr" novalidate>
        <div class="in-f">
          <select name="dossier" required aria-label="Logement"><option value="">Logement…</option>${ctx.liste.map(b => `<option value="${esc(b.id)}">${esc(b.nom)}</option>`).join('')}</select>
          <input name="titre" required maxlength="120" placeholder="Ex. : fuite sous l'évier" aria-label="Titre">
          <select name="priorite" aria-label="Priorité">${Object.entries(PRIO).map(([k, v]) => `<option value="${k}"${k === 'normale' ? ' selected' : ''}>${v}</option>`).join('')}</select>
          <input name="artisan" maxlength="120" placeholder="Artisan (facultatif)" aria-label="Artisan">
        </div>
        <textarea name="description" rows="2" maxlength="1000" placeholder="Détails (facultatif)" aria-label="Détails"></textarea>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span class="in-v" id="in-msg" role="status"></span><button class="btn btn-primary btn-sm" type="submit">Déclarer</button></div>
      </form>
      <h2>En cours (${ouverts.length})</h2>${ouverts.length ? ouverts.map(carte).join('') : '<div class="in-v">Aucun incident en cours.</div>'}
      ${clos.length ? `<h2>Résolus (${clos.length})</h2>${clos.slice(0, 20).map(carte).join('')}` : ''}</div>`;
  }

  document.addEventListener('submit', async e => {
    if (!ctx || e.target.id !== 'in-form') return;
    e.preventDefault();
    const f = new FormData(e.target), msg = document.getElementById('in-msg');
    const v = k => String(f.get(k) || '').trim();
    if (!v('dossier') || v('titre').length < 3) { msg.textContent = 'Logement et titre obligatoires.'; return; }
    const prio = v('priorite') || 'normale';
    const { error } = await ctx.sb.from('tickets').insert({ dossier_id: v('dossier'), titre: v('titre'), description: v('description') || null,
      priorite: prio, statut: prio === 'urgent' ? 'urgent' : 'todo', artisan: v('artisan') || null, num: '#C' + Date.now().toString(36).slice(-5).toUpperCase() });
    if (error) { msg.textContent = 'Déclaration impossible.'; return; }
    charger(ctx.sb, ctx.zoneId, ctx.biens);
  });
  document.addEventListener('change', async e => {
    if (!ctx) return;
    const s = e.target.closest('[data-in-st]'); if (!s) return;
    const { error } = await ctx.sb.from('tickets').update({ statut: s.value, updated_at: new Date().toISOString() }).eq('id', s.dataset.inSt);
    if (error) alert('Mise à jour impossible.');
    charger(ctx.sb, ctx.zoneId, ctx.biens);
  });

  g.MJIncidents = { charger };
})(window);
