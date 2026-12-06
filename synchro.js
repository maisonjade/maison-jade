// ══ DERNIÈRE SYNCHRONISATION — module commun (index, cohote, proprio), 06/12 ══
// Point 4 du Contrôleur de sécurité : chaque espace affiche la date du dernier passage réussi de la synchronisation
// Beds24 (fonction derniere_synchro() en base). Au-delà de 3 heures ou après 2 échecs de suite : message d'alerte.
(function (g) {
  function depuis(d) {
    const m = Math.round((Date.now() - d.getTime()) / 60000);
    if (m < 2) return "à l'instant";
    if (m < 60) return `il y a ${m} min`;
    const h = Math.round(m / 60);
    if (h < 48) return `il y a ${h} h`;
    return 'le ' + d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  }
  async function afficher(sb, id) {
    const el = document.getElementById(id); if (!el) return;
    const { data, error } = await sb.rpc('derniere_synchro');
    const l = Array.isArray(data) ? data[0] : data;
    el.style.cssText = 'font-size:12px;margin:4px 0 10px;display:flex;align-items:center;gap:6px';
    if (error || !l || !l.derniere_reussite) { el.style.color = 'var(--mj-texte-3,#6E4E55)'; el.textContent = 'Synchronisation des plateformes : date inconnue pour le moment.'; return; }
    const d = new Date(l.derniere_reussite);
    const retard = Date.now() - d.getTime() > 3 * 3600e3 || l.echecs_consecutifs >= 2;
    el.style.color = retard ? '#A33A2E' : 'var(--mj-texte-3,#6E4E55)';
    el.textContent = retard
      ? `Synchronisation en retard : dernière mise à jour ${depuis(d)}. Maison Jayla est prévenue.`
      : `Réservations mises à jour ${depuis(d)} (Airbnb, Booking via Beds24).`;
  }
  g.MJSynchro = { afficher };
})(window);
