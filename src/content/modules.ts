import type { LucideIcon } from 'lucide-react';
import { FileText, Wallet, Receipt, Truck, BellRing, Package, BarChart3, ClipboardList, HandCoins, LayoutDashboard } from 'lucide-react';

/** Capture d'écran réelle de l'application, prise avec des données fictives (public/modules/<fichier>-desktop|mobile.webp). */
export interface Capture {
  fichier: string;
  legende: string;
  /** Formats disponibles pour ce fichier. */
  formats: ('desktop' | 'mobile')[];
}

export interface ModulePublic {
  slug: string;
  /** Numéro de l'étape (pages « Comment ça marche »). */
  numero?: string;
  icon: LucideIcon;
  titre: string;
  /** Texte court de la carte sur la page d'accueil. */
  resume: string;
  accroche: string;
  intro: string;
  /** « toujours inclus » ou « activable » : aucun module n'est réservé à l'offre Pro. */
  inclus: boolean;
  points: { titre: string; texte: string }[];
  captures: Capture[];
  /** Modules liés (liens internes vers /modules/<slug>). */
  liens: { slug: string; texte: string }[];
}

export const MODULES_PUBLICS: ModulePublic[] = [
  {
    slug: 'ventes',
    icon: FileText,
    titre: 'Ventes',
    resume: 'Clients, devis, factures, avoirs, reçus et catalogue. Le cœur, toujours inclus.',
    accroche: 'Du devis au reçu, sans rien ressaisir.',
    intro:
      'Le module Ventes est le cœur de G-CRM. Il réunit vos clients, votre catalogue et tous vos documents commerciaux : devis, factures, reçus et avoirs, numérotés automatiquement et prêts à être envoyés.',
    inclus: true,
    points: [
      { titre: 'Le devis devient facture', texte: 'Le client accepte : un toucher suffit. La facture reprend le client, les lignes et le régime de TVA du devis.' },
      { titre: 'Des factures conformes', texte: 'NINEA, RCCM, numérotation continue, TVA détaillée par taux, montant en lettres et votre signature, sur un PDF à votre en-tête.' },
      { titre: 'La retenue BRS, au bon endroit', texte: 'La retenue à la source ne porte que sur les lignes de prestation de services, jamais sur les produits.' },
      { titre: 'Les paiements partiels suivis', texte: 'Wave, Orange Money, Yas, espèces, virement ou chèque : chaque paiement émet un reçu numéroté et met à jour le reste à payer.' },
      { titre: 'Les erreurs corrigées par avoir', texte: 'Une facture émise ne se réécrit pas. On la corrige par un avoir, comme le veut la loi, et tout reste tracé.' },
      { titre: 'Le catalogue sous la main', texte: 'Tapez quelques lettres : l’article, son prix et sa TVA se remplissent. Chaque numéro de document s’ouvre d’un clic.' },
    ],
    captures: [
      { fichier: 'factures', legende: 'La liste des factures : reste à payer, statut et encaissement en un geste.', formats: ['desktop', 'mobile'] },
      { fichier: 'facture-detail', legende: 'Une facture ouverte d’un clic sur son numéro, telle que votre client la reçoit.', formats: ['desktop'] },
      { fichier: 'devis', legende: 'Les devis : acceptés, convertis en facture ou expirés.', formats: ['mobile'] },
    ],
    liens: [
      { slug: 'tresorerie', texte: 'Chaque encaissement entre en trésorerie.' },
      { slug: 'relances', texte: 'Les factures en retard partent en relance.' },
      { slug: 'stock', texte: 'Les ventes d’articles suivis font sortir le stock.' },
    ],
  },
  {
    slug: 'tresorerie',
    icon: Wallet,
    titre: 'Trésorerie',
    resume: 'Caisse, Wave, Orange Money, Yas et vos comptes bancaires : chaque solde, et le journal de chaque mouvement.',
    accroche: 'Chaque franc, à sa place.',
    intro:
      'La trésorerie rassemble ce que vous avez en caisse, sur vos comptes Mobile Money et sur chacun de vos comptes bancaires. Les encaissements de factures y entrent tout seuls ; vous ajoutez le reste en quelques secondes.',
    inclus: false,
    points: [
      { titre: 'Tous vos soldes sur un écran', texte: 'Caisse, Mobile Money, banque et trésorerie totale, recalculés à chaque mouvement.' },
      { titre: 'Vos comptes Mobile Money', texte: 'Wave, Orange Money ou Yas : pour chaque compte, le solde de départ, les entrées et les sorties.' },
      { titre: 'Vos comptes bancaires', texte: 'CBAO, Ecobank, BOA… : un compte par banque, avec son numéro et son solde. Plusieurs banques ? L’application demande laquelle à chaque virement ou chèque.' },
      { titre: 'Les encaissements entrent seuls', texte: 'Un paiement de facture crée son écriture, verrouillée pour rester fidèle au reçu émis.' },
      { titre: 'Le journal complet', texte: 'Recettes et dépenses, filtrées par mode de paiement et par période, exportables en CSV.' },
    ],
    captures: [
      { fichier: 'tresorerie', legende: 'Caisse, Mobile Money et comptes bancaires : le solde de chaque compte.', formats: ['desktop', 'mobile'] },
      { fichier: 'journal', legende: 'Le journal : chaque recette et chaque dépense, avec son mode de paiement.', formats: ['desktop', 'mobile'] },
    ],
    liens: [
      { slug: 'ventes', texte: 'Les encaissements de factures alimentent la trésorerie.' },
      { slug: 'depenses', texte: 'Chaque dépense sort du bon compte.' },
    ],
  },
  {
    slug: 'depenses',
    icon: Receipt,
    titre: 'Dépenses',
    resume: 'Loyer, salaires, transport : notées par catégorie en dix secondes.',
    accroche: 'Notées en dix secondes, retrouvées en une.',
    intro:
      'Loyer, salaires, carburant, électricité : chaque dépense est notée avec sa catégorie et son mode de paiement. Vous savez enfin où part l’argent, mois après mois.',
    inclus: false,
    points: [
      { titre: 'Une saisie courte', texte: 'Un libellé, un montant, une catégorie, un mode de paiement : c’est fait.' },
      { titre: 'Vos catégories', texte: 'Loyer, salaires, transport, fournitures, marketing, impôts et taxes… et celles que vous ajoutez.' },
      { titre: 'Retrouvées en un instant', texte: 'Filtres par période et par mode de paiement, recherche, export CSV pour votre comptable.' },
      { titre: 'Reliées au reste', texte: 'Chaque dépense sort de la caisse ou du compte qui correspond à son mode de paiement, et compte dans votre tableau de bord.' },
    ],
    captures: [
      { fichier: 'depenses', legende: 'Les dépenses du mois, par catégorie et par mode de paiement.', formats: ['desktop', 'mobile'] },
    ],
    liens: [
      { slug: 'tresorerie', texte: 'Les soldes tiennent compte de chaque dépense.' },
      { slug: 'rapports', texte: 'Les dépenses apparaissent dans le tableau de bord.' },
    ],
  },
  {
    slug: 'achats',
    icon: Truck,
    titre: 'Fournisseurs & achats',
    resume: 'Factures d’achat, échéances, paiements partiels : ce que vous devez, à qui.',
    accroche: 'Ce que vous devez, à qui, et pour quand.',
    intro:
      'Enregistrez les factures de vos fournisseurs avec leur échéance. G-CRM vous dit ce qui reste à payer, à qui, et calcule la TVA que vous pourrez déduire.',
    inclus: false,
    points: [
      { titre: 'Une fiche par fournisseur', texte: 'Coordonnées, factures reçues et reste à payer, d’un coup d’œil.' },
      { titre: 'Les échéances visibles', texte: 'Factures à payer, partiellement payées ou soldées, et celles en retard mises en avant.' },
      { titre: 'Les paiements partiels', texte: 'Chaque paiement est enregistré et sort de votre trésorerie, avec son mode de paiement.' },
      { titre: 'La TVA déductible calculée', texte: 'Elle vient en diminution de votre TVA à reverser, dans le module Rapports.' },
      { titre: 'Le stock mis à jour', texte: 'L’achat d’un article suivi en stock le fait entrer automatiquement.' },
    ],
    captures: [
      { fichier: 'achats', legende: 'Les factures d’achat : reste à payer, échéance et paiement.', formats: ['desktop', 'mobile'] },
      { fichier: 'fournisseurs', legende: 'Les fournisseurs et ce que vous leur devez.', formats: ['desktop', 'mobile'] },
    ],
    liens: [
      { slug: 'stock', texte: 'Les achats font entrer le stock.' },
      { slug: 'rapports', texte: 'La TVA déductible entre dans la déclaration.' },
    ],
  },
  {
    slug: 'relances',
    icon: BellRing,
    titre: 'Relances',
    resume: 'Factures en retard classées par ancienneté, relance WhatsApp prête à envoyer.',
    accroche: 'L’argent qu’on vous doit ne dort plus dans un carnet.',
    intro:
      'Les factures en retard, ou qui arrivent à échéance dans la semaine, se classent toutes seules par ancienneté. Un toucher prépare le message ; vous le relisez et vous l’envoyez.',
    inclus: false,
    points: [
      { titre: 'Classées par ancienneté', texte: 'À échéance sous 7 jours, retard de 1 à 30 jours, 31 à 60, 61 à 90, plus de 90.' },
      { titre: 'Le message déjà écrit', texte: 'Numéro de facture, montant restant et moyens de paiement : le texte est prêt dans WhatsApp. C’est vous qui appuyez sur Envoyer.' },
      { titre: 'Le bon canal', texte: 'WhatsApp, SMS, e-mail, ou un appel que vous notez. Les numéros étrangers sont gérés, indicatif compris.' },
      { titre: 'L’historique gardé', texte: 'Combien de relances, quand et par quel canal : vous savez où vous en êtes avec chaque client.' },
    ],
    captures: [
      { fichier: 'relances', legende: 'Les factures à relancer, avec le retard et le reste dû.', formats: ['desktop', 'mobile'] },
    ],
    liens: [
      { slug: 'ventes', texte: 'Le paiement reçu s’enregistre sur la facture.' },
      { slug: 'rapports', texte: 'Les créances par ancienneté apparaissent dans les rapports.' },
    ],
  },
  {
    slug: 'stock',
    icon: Package,
    titre: 'Stock',
    resume: 'Les ventes font sortir le stock, les achats le font entrer. Alerte avant la rupture.',
    accroche: 'Le stock bouge avec vos ventes et vos achats.',
    intro:
      'Pour chaque article suivi, G-CRM tient la quantité à jour : une facture la fait baisser, une facture d’achat la fait monter. Vous êtes prévenu avant la rupture.',
    inclus: false,
    points: [
      { titre: 'Des mouvements automatiques', texte: 'Sortie à la facture de vente, entrée à la facture d’achat : aucune double saisie.' },
      { titre: 'Une alerte par article', texte: 'Fixez un seuil ; l’article passe en « stock bas » dès qu’il l’atteint.' },
      { titre: 'Entrées et inventaires', texte: 'Ajoutez une entrée à la main ou saisissez la quantité comptée lors de l’inventaire.' },
      { titre: 'La valeur du stock', texte: 'Quantités et valeur au prix de vente, avec l’historique de chaque mouvement.' },
    ],
    captures: [
      { fichier: 'stock', legende: 'Les articles suivis, leur quantité et les alertes de stock bas.', formats: ['desktop', 'mobile'] },
    ],
    liens: [
      { slug: 'ventes', texte: 'Les factures de vente font sortir le stock.' },
      { slug: 'achats', texte: 'Les factures d’achat le font entrer.' },
    ],
  },
  {
    slug: 'rapports',
    icon: BarChart3,
    titre: 'Rapports & TVA',
    resume: 'Chiffre d’affaires, TVA à reverser, BRS subies, créances par ancienneté, export SYSCOHADA.',
    accroche: 'Votre mois en chiffres, au franc près.',
    intro:
      'Les rapports se calculent à partir de vos documents : chiffre d’affaires, déclaration de TVA, retenues subies, créances et dettes. Votre comptable reçoit les écritures sans rien ressaisir.',
    inclus: false,
    points: [
      { titre: 'La déclaration de TVA prête', texte: 'TVA collectée par taux, avoirs déduits, TVA déductible sur achats : le montant net à reverser.' },
      { titre: 'Le chiffre d’affaires', texte: 'Par mois, trimestre ou année, net des avoirs, par client et par produit ou service.' },
      { titre: 'Les retenues BRS', texte: 'Le total retenu par vos clients, à imputer sur vos impôts.' },
      { titre: 'Créances et dettes', texte: 'Ce que vos clients vous doivent et ce que vous devez à vos fournisseurs, par ancienneté.' },
      { titre: 'Les exports pour le comptable', texte: 'TVA en CSV et écritures comptables au format SYSCOHADA (ventes, achats, TVA).' },
    ],
    captures: [
      { fichier: 'rapports', legende: 'Le mois de décembre : chiffre d’affaires, TVA nette, BRS, créances.', formats: ['desktop', 'mobile'] },
      { fichier: 'tableau-de-bord', legende: 'L’accueil : les chiffres du jour, puis recettes, dépenses et modes de paiement.', formats: ['desktop', 'mobile'] },
    ],
    liens: [
      { slug: 'ventes', texte: 'Les rapports partent de vos factures et avoirs.' },
      { slug: 'achats', texte: 'Les achats donnent la TVA déductible.' },
    ],
  },
];

export const moduleParSlug = (slug: string | undefined) => MODULES_PUBLICS.find(m => m.slug === slug);

/** Les 4 étapes de « Comment ça marche » : même format de page que les modules. */
export const ETAPES_PUBLIQUES: ModulePublic[] = [
  {
    slug: 'devis',
    numero: '01',
    icon: ClipboardList,
    titre: 'Devis',
    resume: 'Le client accepte : un toucher le transforme en facture, sans rien ressaisir.',
    accroche: 'Un devis propre, prêt en deux minutes.',
    intro:
      'Vous choisissez le client, vous ajoutez les articles de votre catalogue : G-CRM calcule la TVA et les totaux. Quand le client accepte, le devis devient une facture d’un seul toucher.',
    inclus: true,
    points: [
      { titre: 'Une saisie rapide', texte: 'Tapez quelques lettres : l’article, son prix et sa TVA se remplissent depuis votre catalogue.' },
      { titre: 'Avec ou sans TVA', texte: 'Le régime de TVA est choisi pour chaque document, et repris tel quel sur la facture.' },
      { titre: 'Une durée de validité', texte: '30 jours par défaut, que vous pouvez changer. Passé ce délai, le devis apparaît comme expiré.' },
      { titre: 'Des statuts clairs', texte: 'En attente, accepté, converti en facture ou expiré : vous savez où en est chaque proposition.' },
      { titre: 'Converti sans ressaisie', texte: 'La facture reprend le client, les lignes, les prix et la TVA du devis accepté.' },
    ],
    captures: [
      { fichier: 'devis-nouveau', legende: 'Un nouveau devis : le client, puis les articles du catalogue.', formats: ['desktop', 'mobile'] },
      { fichier: 'devis', legende: 'La liste des devis : à accepter, à convertir, ou expirés.', formats: ['desktop', 'mobile'] },
    ],
    liens: [
      { slug: 'ventes', texte: 'Le devis fait partie du module Ventes, toujours inclus.' },
    ],
  },
  {
    slug: 'facture',
    numero: '02',
    icon: FileText,
    titre: 'Facture',
    resume: 'Numérotée, avec NINEA, RCCM, TVA et BRS au bon endroit. PDF signé, partagé par WhatsApp.',
    accroche: 'Une facture conforme, sans y penser.',
    intro:
      'La numérotation, les mentions légales, la TVA par taux, la retenue BRS et le montant en lettres sont mis automatiquement. Vous vous occupez du client ; G-CRM s’occupe de la forme.',
    inclus: true,
    points: [
      { titre: 'Une numérotation continue', texte: 'FAC-2026-00042, puis 00043 : sans trou ni doublon, comme le demande l’administration fiscale.' },
      { titre: 'Vos mentions légales', texte: 'NINEA, RCCM, adresse et coordonnées, reprises de votre fiche entreprise sur chaque facture.' },
      { titre: 'La TVA par taux', texte: 'Chaque ligne a son taux, et le récapitulatif par taux figure au bas de la facture.' },
      { titre: 'La BRS sur les prestations', texte: 'La retenue à la source ne s’applique qu’aux lignes de services, et le net à payer en tient compte.' },
      { titre: 'Signée, partagée', texte: 'Votre signature et votre en-tête sur le PDF, envoyé par WhatsApp ou imprimé.' },
      { titre: 'Corrigée par avoir', texte: 'Une facture qui a reçu un paiement ne se modifie plus : un avoir la corrige, et tout reste tracé.' },
    ],
    captures: [
      { fichier: 'facture-nouvelle', legende: 'Une nouvelle facture : client, articles, TVA et retenue calculées en direct.', formats: ['desktop', 'mobile'] },
      { fichier: 'facture-detail', legende: 'La facture telle que votre client la reçoit, avec le récapitulatif de TVA.', formats: ['desktop'] },
      { fichier: 'factures', legende: 'Toutes vos factures, avec ce qui reste à payer.', formats: ['mobile'] },
    ],
    liens: [
      { slug: 'ventes', texte: 'Factures, avoirs et reçus forment le module Ventes.' },
      { slug: 'relances', texte: 'Une facture en retard passe en relance.' },
      { slug: 'stock', texte: 'La facture fait sortir les articles suivis du stock.' },
    ],
  },
  {
    slug: 'encaissement',
    numero: '03',
    icon: HandCoins,
    titre: 'Encaissement',
    resume: 'Wave, Orange Money, espèces : chaque paiement émet son reçu et entre en trésorerie.',
    accroche: 'Chaque paiement a son reçu.',
    intro:
      'Le client paie en une fois ou en plusieurs : vous indiquez le montant et le moyen de paiement. Le reçu est numéroté, la facture affiche ce qui reste à payer, et la trésorerie est à jour.',
    inclus: true,
    points: [
      { titre: 'Tous les moyens de paiement', texte: 'Wave, Orange Money, Yas, espèces, virement ou chèque.' },
      { titre: 'Les paiements partiels', texte: 'La facture passe en « partielle » et affiche le reste à payer, jusqu’au dernier franc.' },
      { titre: 'Un reçu numéroté', texte: 'Chaque paiement émet son reçu (REC-2026-00118…), à remettre ou à envoyer au client.' },
      { titre: 'La trésorerie suit', texte: 'L’argent entre dans la caisse ou sur le compte Mobile Money qui correspond au paiement.' },
      { titre: 'Depuis l’accueil', texte: '« J’ai reçu de l’argent », on touche le client, on vérifie le montant : c’est enregistré.' },
    ],
    captures: [
      { fichier: 'encaissement', legende: 'L’encaissement : le reste à payer est proposé, vous choisissez le moyen de paiement.', formats: ['desktop', 'mobile'] },
      { fichier: 'recus', legende: 'Les reçus émis, un par paiement.', formats: ['desktop', 'mobile'] },
    ],
    liens: [
      { slug: 'tresorerie', texte: 'Chaque encaissement entre en trésorerie.' },
      { slug: 'ventes', texte: 'Le reçu est rattaché à sa facture.' },
    ],
  },
  {
    slug: 'pilotage',
    numero: '04',
    icon: LayoutDashboard,
    titre: 'Pilotage',
    resume: 'Qui vous doit quoi, depuis quand, et la TVA du mois : à jour, sans tableur à côté.',
    accroche: 'Qui vous doit quoi, et la TVA du mois.',
    intro:
      'Tout ce que vous saisissez alimente l’accueil, les relances et les rapports. Vous voyez ce qu’on vous doit, ce que vous avez en caisse et sur Mobile Money, et la TVA à reverser, sans rien recompter.',
    inclus: true,
    points: [
      { titre: 'Les chiffres du jour', texte: 'Dès l’accueil : ce qu’on vous doit, l’argent en caisse et sur Wave / Orange Money.' },
      { titre: 'Les retards en vue', texte: 'Les factures impayées classées par ancienneté, avec la relance WhatsApp prête.' },
      { titre: 'La TVA du mois', texte: 'Collectée, déduite des avoirs et des achats : le montant net à reverser.' },
      { titre: 'Le chiffre d’affaires', texte: 'Par mois, trimestre ou année, par client et par produit ou service.' },
      { titre: 'Pour le comptable', texte: 'Export de la TVA et des écritures au format SYSCOHADA, sans ressaisie.' },
    ],
    captures: [
      { fichier: 'tableau-de-bord', legende: 'L’accueil : les chiffres du jour et les gestes du quotidien.', formats: ['desktop', 'mobile'] },
      { fichier: 'relances', legende: 'Les factures à relancer, par ancienneté.', formats: ['desktop', 'mobile'] },
      { fichier: 'rapports', legende: 'Le mois en chiffres : chiffre d’affaires, TVA nette, créances.', formats: ['desktop', 'mobile'] },
    ],
    liens: [
      { slug: 'rapports', texte: 'TVA, chiffre d’affaires et exports comptables.' },
      { slug: 'relances', texte: 'Les factures en retard, relancées par WhatsApp.' },
      { slug: 'tresorerie', texte: 'Caisse, Mobile Money et banque.' },
    ],
  },
];

export const etapeParSlug = (slug: string | undefined) => ETAPES_PUBLIQUES.find(m => m.slug === slug);
