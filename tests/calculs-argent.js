// Test automatique des calculs d'argent (P-09 / S14, 12/12/2026).
// Vérifie sur des exemples chiffrés, à chaque proposition de modification :
//   honoraires Maison Jayla (règle FIN-1), part co-hôte, TVA de la facture, frais de ménage.
// Sans réseau ni navigateur : `node tests/calculs-argent.js`. Sort en erreur (code 1) au premier écart.
//
// Sources testées :
//   - fin1.js (chargé tel quel, le même fichier que les pages) : calcFin1, calcCohote, calcMenage ;
//   - index.html, calcul de la TVA de la facture (20 %, arrondi au centime) : la formule est relue dans la page
//     pour que le test casse si elle change sans que ce test soit revu ;
//   - fonction SQL frais_menage (greatest(round(prix × 4 / 100, 2), 0,99) au 12/12) : reproduite ici,
//     taux et minimum à revoir si la table paiement_reglages change.
// Arrondi (12/12, GO Mélanie) : au centime partout, la moitié s'éloignant de zéro, comme round(x, 2) dans la base
// (trigger reservations_fin1) ; montants négatifs (remboursements) compris.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RACINE = path.join(__dirname, '..');
const fenetre = {};
vm.runInNewContext(fs.readFileSync(path.join(RACINE, 'fin1.js'), 'utf8'), { window: fenetre, Math, parseFloat });
const MJ = fenetre.MJ;

let echecs = 0, total = 0;
const r2t = x => Math.round(x * 100) / 100;
function egal(nom, obtenu, attendu) {
  total++;
  const ok = attendu === null ? obtenu === null : Math.abs(obtenu - attendu) < 1e-9;
  if (!ok) { echecs++; console.log(`ÉCHEC  ${nom} : obtenu ${obtenu}, attendu ${attendu}`); }
  else console.log(`ok     ${nom} = ${obtenu}`);
}

// ── TVA de la facture : formule lue dans index.html ──
const html = fs.readFileSync(path.join(RACINE, 'index.html'), 'utf8');
const FORMULE_TVA = 'Math.round(ht * 0.2 * 100) / 100';
const FORMULE_TVA_SAVE = 'Math.round(montantHT * 0.2 * 100) / 100';
total++;
if (!html.includes(FORMULE_TVA) || !html.includes(FORMULE_TVA_SAVE)) {
  echecs++; console.log('ÉCHEC  la formule de TVA de index.html a changé : revoir ce test');
} else console.log('ok     formule de TVA inchangée dans index.html');
const tva = ht => Math.round(ht * 0.2 * 100) / 100;
const ttc = ht => Math.round((ht + tva(ht)) * 100) / 100;

// ── Frais de ménage (fonction SQL frais_menage) ──
const FRAIS_TAUX = 4, FRAIS_MIN = 0.99;
const fraisMenage = prix => Math.max(Math.round(prix * FRAIS_TAUX) / 100, FRAIS_MIN);

// ── Exemple 1 : offre Sérénité 22 %, 1 000 € de loyer, 150 € de frais Airbnb, co-hôte à 50 %, 100 € de services ──
let f = MJ.calcFin1(1000, 150, 22);
egal('Ex1 net perçu', f.netPercu, 850);
egal('Ex1 honoraires HT', f.commission, 187);
egal('Ex1 net propriétaire', f.netProprio, 663);
egal('Ex1 TVA', tva(f.commission), 37.4);
egal('Ex1 TTC', ttc(f.commission), 224.4);
let c = MJ.calcCohote(f.netPercu, 22, 50, 100);
egal('Ex1 co-hôte part gestion', c.commGestion, 93.5);
egal('Ex1 co-hôte part services (85 %)', c.commServices, 85);
egal('Ex1 co-hôte total', c.total, 178.5);
egal('Ex1 part Maison Jayla', c.partMJ, 108.5);
egal('Ex1 somme co-hôte + MJ = honoraires + services', c.total + c.partMJ, 187 + 100);

// ── Exemple 2 : offre Essentielle 16 %, montants avec centimes, co-hôte à 60 %, sans service ──
f = MJ.calcFin1(523.40, 78.51, 16);
egal('Ex2 net perçu (au centime)', f.netPercu, 444.89);
egal('Ex2 honoraires HT', f.commission, 71.18);
egal('Ex2 net propriétaire', f.netProprio, 373.71);
egal('Ex2 TVA', tva(f.commission), 14.24);
egal('Ex2 TTC', ttc(f.commission), 85.42);
c = MJ.calcCohote(f.netPercu, 16, 60, 0);
egal('Ex2 co-hôte total', c.total, 42.71);
egal('Ex2 part Maison Jayla', c.partMJ, 28.47);
egal('Ex2 somme co-hôte + MJ = honoraires', r2t(c.total + c.partMJ), 71.18);

// ── Exemple 3 : offre Signature 25 %, demi-euro gardé au centime, ménage payé 60 €, frais 9 €, prestataire 35 € ──
f = MJ.calcFin1(850, 0, 25);
egal('Ex3 honoraires HT (212,50 gardé)', f.commission, 212.5);
egal('Ex3 net propriétaire', f.netProprio, 637.5);
// Remboursement : même arrondi que la base (round(x, 2), moitié loin de zéro), y compris en négatif.
egal('Ex3 remboursement honoraires', MJ.calcFin1(-850, 0, 25).commission, -212.5);
egal('Ex3 demi-centime négatif', MJ.calcFin1(-0.05, 0, 10).commission, -0.01);
egal('Ex3 demi-centime positif', MJ.calcFin1(0.05, 0, 10).commission, 0.01);
const m = MJ.calcMenage(60, 9, 35);
egal('Ex3 ménage net encaissé', m.net, 51);
egal('Ex3 ménage solde propriétaire', m.solde, 16);
egal('Ex3 frais de ménage sur 50 €', fraisMenage(50), 2);
egal('Ex3 frais de ménage sur 35 €', fraisMenage(35), 1.4);
egal('Ex3 frais de ménage minimum (10 €)', fraisMenage(10), 0.99);

// ── Cas limites ──
egal('Aucune offre choisie : pas d\'honoraires', MJ.calcFin1(1000, 0, '').commission, null);
egal('Aucune offre choisie : pas de net propriétaire', MJ.calcFin1(1000, 0, null).netProprio, null);
egal('Le ménage n\'entre pas dans les honoraires', MJ.calcFin1(1000, 0, 22).commission, 220);
egal('Frais d\'installation : 324,17 HT → 389 TTC', ttc(324.17), 389);

console.log(`\n${total - echecs}/${total} vérifications réussies.`);
process.exit(echecs ? 1 : 0);
