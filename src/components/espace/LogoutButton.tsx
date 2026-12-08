'use client';

import { LogOut } from 'lucide-react';
import { ghostButtonClass } from './Frame';

export default function LogoutButton() {
    const out = async () => {
        await fetch('/api/espace/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'logout' }) }).catch(() => undefined);
        window.location.href = '/espace/connexion';
    };
    return <button type="button" onClick={out} className={`${ghostButtonClass} gap-2 text-stone-600`}><LogOut className="w-4 h-4" />Se déconnecter</button>;
}
