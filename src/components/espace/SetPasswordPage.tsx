import Link from 'next/link';
import { checkLink } from '@/lib/clientSpace/auth';
import { Brand, buttonClass } from './Frame';
import SetPasswordForm from './SetPasswordForm';

/** Welcome link (first password) and « mot de passe oublié » link: same screen, other words. */
export default async function SetPasswordPage({ token, kind }: { token: string; kind: 'welcome' | 'reset' }) {
    const link = await checkLink(decodeURIComponent(token)).catch(() => ({ ok: false as const, reason: 'invalid' as const }));
    return (
        <div className="mx-auto max-w-md min-h-dvh px-7 pt-14 pb-8 flex flex-col gap-7">
            <div className="flex flex-col items-center gap-3 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icon.png" alt="" width={64} height={64} className="rounded-2xl" />
                <Brand className="text-lg" />
                {link.ok ? (
                    <>
                        <h1 className="font-serif text-[30px] font-semibold leading-tight">{link.kind === 'welcome' ? `Bienvenue${link.firstName ? `, ${link.firstName}` : ''}` : 'Nouveau mot de passe'}</h1>
                        <p className="text-[15px] text-stone-600 leading-relaxed">
                            {link.kind === 'welcome' ? 'Choisissez votre mot de passe pour ouvrir votre espace.' : 'Choisissez un nouveau mot de passe.'}
                        </p>
                    </>
                ) : (
                    <>
                        <h1 className="font-serif text-[30px] font-semibold leading-tight">{link.reason === 'expired' ? 'Ce lien a expiré' : 'Ce lien ne marche plus'}</h1>
                        <p className="text-[15px] text-stone-600 leading-relaxed">
                            {kind === 'welcome' && link.reason !== 'used'
                                ? 'Demandez un nouveau lien : touchez « Mot de passe oublié ? » et entrez votre e-mail.'
                                : link.reason === 'used' ? 'Ce lien a déjà servi. Connectez-vous avec votre mot de passe.' : 'Demandez un nouveau lien avec « Mot de passe oublié ? ».'}
                        </p>
                    </>
                )}
            </div>
            {link.ok
                ? <SetPasswordForm token={decodeURIComponent(token)} email={link.email} welcome={link.kind === 'welcome'} />
                : <Link href="/espace/connexion" className={buttonClass}>Aller à la connexion</Link>}
        </div>
    );
}
