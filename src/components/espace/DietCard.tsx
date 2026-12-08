'use client';

import { useState } from 'react';
import { Card, Label, buttonClass } from './Frame';
import AllergyEditor from './AllergyEditor';

/** « Mon compte »: allergies (add only) and dislikes, saved here directly. */
export default function DietCard({ allergies: start, dislikes: startDislikes, cook }: { allergies: string[]; dislikes: string; cook: string }) {
    const [locked, setLocked] = useState(start);
    const [allergies, setAllergies] = useState(start);
    const [dislikes, setDislikes] = useState(startDislikes);
    const [saved, setSaved] = useState(startDislikes);
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
    const changed = allergies.length !== locked.length || dislikes.trim() !== saved.trim();

    const save = async () => {
        setBusy(true); setMsg(null);
        const res = await fetch('/api/espace/profile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ allergies, dislikes }) }).catch(() => null);
        const data = res ? await res.json().catch(() => ({})) : {};
        if (res?.ok) {
            setLocked(data.allergies); setAllergies(data.allergies); setDislikes(data.dislikes); setSaved(data.dislikes);
            setMsg({ ok: true, text: data.preview ? 'Aperçu : rien n’est enregistré.' : `Enregistré et transmis à ${cook}.` });
        } else setMsg({ ok: false, text: data.error || 'Enregistrement impossible. Réessayez.' });
        setBusy(false);
    };

    return (
        <Card className="flex flex-col gap-3">
            <Label>Allergies et à éviter</Label>
            <AllergyEditor allergies={allergies} locked={locked} dislikes={dislikes} cook={cook} onAllergies={a => { setAllergies(a); setMsg(null); }} onDislikes={d => { setDislikes(d); setMsg(null); }} />
            {msg && <p role="status" className={`text-[14px] font-semibold ${msg.ok ? 'text-emerald-700' : 'text-red-700'}`}>{msg.text}</p>}
            {changed && <button type="button" onClick={save} disabled={busy} className={buttonClass}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>}
        </Card>
    );
}
