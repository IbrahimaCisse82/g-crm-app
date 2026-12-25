import { Link } from 'react-router-dom';
import { useEffect } from 'react';
import { SiteHeader, SiteFooter } from '@/components/site/SiteChrome';

/** Page publique exigée par Google Play : comment supprimer son compte, ce qui est effacé, ce qui est conservé. */
export default function AccountDeletionPage() {
  useEffect(() => { document.title = 'Supprimer votre compte — G-CRM'; window.scrollTo(0, 0); }, []);
  return (
    <div className="min-h-screen bg-background text-foreground antialiased">
      <SiteHeader />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
        <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.16em] text-primary">Vos données</p>
        <h1 className="mt-3 text-2xl sm:text-4xl font-black tracking-tight">Supprimer votre compte G-CRM</h1>
        <p className="mt-4 text-muted-foreground leading-relaxed">
          G-CRM est édité par GROW HUB SARL (Dakar, Sénégal). Vous pouvez demander la suppression de votre compte
          à tout moment, depuis l’application ou par e-mail.
        </p>

        <section className="mt-10">
          <h2 className="text-lg font-black">Depuis l’application</h2>
          <ol className="mt-3 space-y-2 text-sm leading-relaxed list-decimal pl-5">
            <li>Connectez-vous à G-CRM.</li>
            <li>Ouvrez le menu, puis <strong>Entreprise &amp; modules</strong>.</li>
            <li>En bas de la page, dans <strong>Supprimer mon compte</strong>, touchez <strong>Demander la suppression</strong> et confirmez.</li>
          </ol>
          <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
            La suppression a lieu 30 jours après la demande. D’ici là, vous pouvez l’annuler au même endroit
            (<strong>Annuler la suppression</strong>). Pensez à télécharger vos données avant : menu
            <strong> Archives &amp; données</strong> → <strong>Exporter en ZIP</strong> (CSV et JSON).
          </p>
        </section>

        <section className="mt-8">
          <h2 className="text-lg font-black">Par e-mail</h2>
          <p className="mt-3 text-sm leading-relaxed">
            Écrivez à <a href="mailto:g-crm@growhubsenegal.com?subject=Suppression%20de%20mon%20compte%20G-CRM" className="font-semibold text-primary hover:underline">g-crm@growhubsenegal.com</a> depuis
            l’adresse de votre compte, avec pour objet « Suppression de mon compte G-CRM ». Nous traitons la demande
            dans les mêmes conditions.
          </p>
        </section>

        <section className="mt-8">
          <h2 className="text-lg font-black">Ce qui est effacé</h2>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed list-disc pl-5">
            <li>Vos informations personnelles de profil : nom, téléphone, adresse et photo.</li>
            <li>L’accès au compte : il n’est plus possible de l’utiliser.</li>
          </ul>
        </section>

        <section className="mt-8">
          <h2 className="text-lg font-black">Ce qui est conservé, et pourquoi</h2>
          <p className="mt-3 text-sm leading-relaxed">
            Les factures, reçus et avoirs émis, ainsi que les données nécessaires à leur justification (clients,
            montants, écritures), sont conservés <strong>10 ans</strong> à compter de leur émission, pour respecter les
            obligations comptables et fiscales. Ils ne sont utilisés à aucune autre fin. L’adresse e-mail de connexion
            reste rattachée à ces documents pendant la même durée.
          </p>
        </section>

        <p className="mt-10 text-sm text-muted-foreground">
          Voir aussi : <Link to="/confidentialite" className="text-primary hover:underline">Politique de confidentialité</Link> ·{' '}
          <Link to="/protection-donnees" className="text-primary hover:underline">Protection des données</Link>
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
