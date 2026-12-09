import { pageMetadata, faqSchema } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';

export const metadata = pageMetadata({
    title: "Crédit d'impôt et avance immédiate : ne payez que 50 %",
    description: "Service à la personne habilité à l'avance immédiate URSSAF : vous ne payez que 50 % de la prestation, dès la facture. Exemple : 270 € → 135 €.",
    path: '/credit-impot',
});

// The same questions and answers as the page's « Des questions ? » section (keep them in step)
const FAQ = [
    {
        q: "Que se passe-t-il si je ne paie pas d'impôts ?",
        a: "C'est tout l'intérêt d'un crédit d'impôt par rapport à une réduction d'impôt : si vous ne payez pas d'impôts, ou si le montant de votre réduction dépasse vos impôts, le Trésor Public vous envoie un virement de la différence. Tout le monde peut donc en bénéficier.",
    },
    {
        q: "Comment profiter de l'Avance Immédiate ?",
        a: "C'est actif dès maintenant. Lors de votre réservation, je vous inscris au service : vous recevez un e-mail pour activer votre espace sur particulier.urssaf.fr (une seule fois). Ensuite, à chaque prestation, vous validez la demande de paiement et seuls 50 % vous sont prélevés. Vous êtes déjà client ? Dites-le-moi et je vous inscris pour vos prochaines séances.",
    },
    {
        q: "Y a-t-il un plafond annuel ?",
        a: "Oui, les services à la personne sont plafonnés à 12 000 € de dépenses par an (soit 6 000 € de crédit d'impôt). Ce plafond peut être majoré selon votre situation familiale ou si vous avez des personnes à charge.",
    },
];

export default function Layout({ children }: { children: React.ReactNode }) {
    return (
        <>
            <JsonLd data={faqSchema(FAQ)} />
            {children}
        </>
    );
}
