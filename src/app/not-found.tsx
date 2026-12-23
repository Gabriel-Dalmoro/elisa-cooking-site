import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, Utensils, Calculator, MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = {
    title: 'Page introuvable',
    robots: { index: false },
};

// Shown for any address that does not exist (a typo, an old link, a deleted article)
export default function NotFound() {
    const links = [
        { href: '/menu', label: 'La carte de la semaine', icon: Utensils },
        { href: '/simulateur', label: 'Simuler mon tarif', icon: Calculator },
        { href: '/contact', label: 'Écrire à Elisa', icon: MessageSquare },
    ];

    return (
        <main className="min-h-[70vh] bg-stone-50 px-4 py-16 md:py-24">
            <div className="mx-auto max-w-xl text-center">
                <div className="mx-auto mb-6 h-20 w-20 overflow-hidden rounded-full bg-white shadow-lg ring-1 ring-stone-200">
                    <Image src="/images/logo.jpg" alt="Toque de chef Elisa Batch Cooking" width={80} height={80} className="object-cover" unoptimized />
                </div>
                <p className="mb-2 text-sm font-bold uppercase tracking-widest text-brand-rose">Erreur 404</p>
                <h1 className="font-serif text-3xl font-bold text-stone-900 md:text-5xl">
                    Oups, cette page n’est pas au menu.
                </h1>
                <p className="mt-4 text-lg text-stone-600">
                    Le lien est peut-être ancien ou mal écrit. Pas de souci, voici où aller.
                </p>

                <Button asChild className="mt-8 h-12 rounded-full bg-brand-rose px-8 text-base font-bold text-white shadow-md hover:bg-brand-rose/90">
                    <Link href="/">
                        Retour à l’accueil
                        <ArrowRight className="ml-2 h-5 w-5" />
                    </Link>
                </Button>

                <ul className="mt-10 grid gap-3 sm:grid-cols-3">
                    {links.map(({ href, label, icon: Icon }) => (
                        <li key={href}>
                            <Link
                                href={href}
                                className="flex h-full flex-col items-center gap-2 rounded-2xl border border-stone-100 bg-white p-4 text-sm font-bold text-stone-700 shadow-sm transition-colors hover:text-brand-rose"
                            >
                                <Icon className="h-5 w-5 text-brand-rose" />
                                {label}
                            </Link>
                        </li>
                    ))}
                </ul>
            </div>
        </main>
    );
}
