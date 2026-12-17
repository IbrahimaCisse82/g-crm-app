import type { ArticleLine } from '@/types';

export interface Fournisseur {
  id: string; user_id: string; nom: string; telephone: string | null; email: string | null;
  ninea: string | null; adresse: string | null; notes: string | null; created_at: string;
}

export interface FactureAchat {
  id: string; user_id: string; numero: string | null; numero_fournisseur: string | null; fournisseur_id: string;
  date_facture: string; date_echeance: string | null; articles: ArticleLine[];
  montant_ht: number; montant_tva: number; montant_ttc: number; montant_regle: number;
  statut: 'À payer' | 'Partielle' | 'Payée'; notes: string | null; created_at: string;
}

export interface MouvementStock {
  id: string; user_id: string; produit_id: string; type: 'Entrée' | 'Sortie' | 'Inventaire';
  quantite: number; motif: string | null; reference: string | null; date_mouvement: string; created_at: string;
}

export interface Relance {
  id: string; user_id: string; facture_id: string; canal: 'WhatsApp' | 'SMS' | 'E-mail' | 'Appel'; note: string | null; created_at: string;
}

/** Colonnes de stock ajoutées aux produits. */
export interface ProduitStock { suivi_stock?: boolean; stock_qte?: number; stock_min?: number }
