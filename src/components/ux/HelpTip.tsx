import { HelpCircle } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

/** Glossaire : explications en langage courant des termes comptables et fiscaux. */
export const GLOSSAIRE = {
  ht: { titre: 'HT — hors taxes', texte: 'Le prix avant TVA. C’est votre chiffre d’affaires réel.' },
  ttc: { titre: 'TTC — toutes taxes comprises', texte: 'Le prix HT + la TVA. C’est le montant total de la facture.' },
  tva: { titre: 'TVA', texte: 'Taxe collectée pour l’État (18 % en général). Vous la reversez à l’administration fiscale.' },
  brs: { titre: 'Retenue à la source (BRS)', texte: 'Certains clients (État, grandes entreprises) retiennent un pourcentage du HT et le versent directement aux impôts pour vous. Ils vous paient donc moins : c’est le « net à payer ».' },
  net: { titre: 'Net à payer', texte: 'Ce que le client doit réellement vous verser : TTC moins la retenue à la source.' },
  avoir: { titre: 'Avoir', texte: 'Document qui annule tout ou partie d’une facture (retour, remise, erreur). Une facture émise ne se modifie pas : on la corrige par un avoir.' },
  echeance: { titre: 'Échéance', texte: 'Date limite à laquelle le client doit payer. Passé ce délai, la facture est « en retard ».' },
  penalites: { titre: 'Pénalités de retard', texte: 'Mention légale indiquant les frais applicables si le client paie après l’échéance.' },
  recu: { titre: 'Reçu', texte: 'Preuve remise au client qu’il a payé. Il est créé automatiquement à chaque encaissement.' },
  mmSansCompte: { titre: 'Sans compte créé', texte: 'Des paiements ont été reçus sur cet opérateur mais vous n’avez pas encore enregistré votre numéro. Ajoutez le compte pour suivre son solde séparément.' },
  journal: { titre: 'Journal', texte: 'La liste de toutes vos entrées (recettes) et sorties (dépenses) d’argent, dans l’ordre des dates.' },
} as const;

export function HelpTip({ term }: { term: keyof typeof GLOSSAIRE }) {
  const g = GLOSSAIRE[term];
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Aide : ${g.titre}`}
          className="relative inline-flex h-6 w-6 shrink-0 -my-1 items-center justify-center rounded-full after:absolute after:-inset-2.5 after:content-[''] text-muted-foreground hover:text-primary hover:bg-primary/10 align-middle normal-case"
        >
          <HelpCircle className="h-3.5 w-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" className="w-72 text-sm leading-relaxed normal-case tracking-normal">
        <div className="font-bold text-foreground mb-1">{g.titre}</div>
        <div className="text-muted-foreground font-normal">{g.texte}</div>
      </PopoverContent>
    </Popover>
  );
}
