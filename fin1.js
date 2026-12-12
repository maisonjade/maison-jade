// ══ RÈGLE FIN-1 — SEUL CALCUL DE COMMISSION MAISON JAYLA ══
// Chargé par index.html, proprio.html, cohote.html, cockpit.html (Finances du mois) et simulateur-honoraires.html.
// Identique au trigger SQL reservations_fin1 (arrondi à l'euro), qui fait foi pour les montants en base.
//
//   net_perçu    = montant_brut − frais_plateforme      (montant_brut = loyer seul, sans ménage)
//   commission   = taux de l'offre du bien × net_perçu
//   net_proprio  = net_perçu − commission
//
// Le ménage est un règlement à part : il n'entre jamais dans la base de commission.
// Il compte en revanche dans la rentabilité propriétaire (calcMenage).
(function (g) {
  const OFFRES = { 16: 'Essentielle', 22: 'Sérénité', 25: 'Signature' };
  const PART_SERVICES_COHOTE = 0.85;

  // Taux de l'offre (%) ; null si aucune offre choisie — jamais de taux par défaut.
  function taux(v) {
    const n = parseFloat(v);
    return n > 0 ? n : null;
  }

  // 12/12 (GO Mélanie) : arrondi au centime, la moitié s'éloignant de zéro (comme round(x, 2) dans la base),
  // aussi pour les montants négatifs (remboursements). Avant : arrondi à l'euro, -212,5 donnait -212 ici et -213 en base.
  const r2 = x => Math.sign(x) * Math.round(Math.abs(x) * 100 + 1e-9) / 100;

  function calcFin1(montantBrut, fraisPlateforme, pct) {
    const t = taux(pct);
    const netPercu = r2((parseFloat(montantBrut) || 0) - (parseFloat(fraisPlateforme) || 0));
    const commission = t == null ? null : r2(netPercu * t / 100);
    return { pct: t, netPercu, commission, netProprio: commission == null ? null : r2(netPercu - commission) };
  }

  // Part co-hôte : honoraires MJ (= commission FIN-1) × part co-hôte, + 85 % des services à la carte.
  function calcCohote(netPercu, pct, partPct, services) {
    const honoraires = calcFin1(netPercu, 0, pct).commission || 0;
    const serv = parseFloat(services) || 0;
    const commGestion  = r2(honoraires * (parseFloat(partPct) || 0) / 100);
    const commServices = r2(serv * PART_SERVICES_COHOTE);
    return {
      honoraires,
      commGestion,
      commServices,
      partMJ: r2(honoraires - commGestion + serv - commServices),
      total: r2(commGestion + commServices)
    };
  }

  // Ménage (hors commission MJ) : payé par le voyageur, frais plateforme déduits sur cette ligne,
  // puis coût du prestataire en charge. solde = ce que le ménage rapporte (ou coûte) au propriétaire.
  function calcMenage(payeVoyageur, fraisPlateforme, coutPrestataire) {
    const encaisse = r2(parseFloat(payeVoyageur) || 0);
    const frais = r2(parseFloat(fraisPlateforme) || 0);
    const cout = r2(parseFloat(coutPrestataire) || 0);
    return { encaisse, frais, net: r2(encaisse - frais), cout, solde: r2(encaisse - frais - cout) };
  }

  g.MJ = { OFFRES, PART_SERVICES_COHOTE, taux, calcFin1, calcCohote, calcMenage };
})(window);
