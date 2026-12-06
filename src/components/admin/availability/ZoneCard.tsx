'use client';

import React, { useEffect, useState } from 'react';
import { Check, Loader2, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface ChefZone { address: string; lat: number | null; lon: number | null; maxKm: number | null }
interface Suggestion { label: string; lat: number; lon: number }

/**
 * Where a chef leaves from and how far they go. Only shown to Elisa when she picks who cooks a
 * request (« 5,2 km, plus loin que sa zone »): it never blocks a client's booking.
 */
export default function ZoneCard({ name, zone, busy, onSave }: {
    name: string;
    zone: ChefZone | null;
    busy: boolean;
    onSave: (zone: ChefZone) => Promise<boolean>;
}) {
    const [query, setQuery] = useState(zone?.address || '');
    const [picked, setPicked] = useState<Suggestion | null>(zone?.lat != null && zone.lon != null ? { label: zone.address, lat: zone.lat, lon: zone.lon } : null);
    const [maxKm, setMaxKm] = useState(zone?.maxKm != null ? String(zone.maxKm) : '');
    const [list, setList] = useState<Suggestion[]>([]);
    const [searching, setSearching] = useState(false);

    useEffect(() => {
        setQuery(zone?.address || '');
        setPicked(zone?.lat != null && zone.lon != null ? { label: zone.address, lat: zone.lat, lon: zone.lon } : null);
        setMaxKm(zone?.maxKm != null ? String(zone.maxKm) : '');
    }, [zone]);

    // French address search (same service as the price simulator)
    useEffect(() => {
        if (query.length < 4 || query === picked?.label) { setList([]); return; }
        const t = setTimeout(async () => {
            setSearching(true);
            try {
                const res = await fetch(`https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(query)}&limit=4`);
                const data = await res.json();
                setList((data.features || []).map((f: { properties: { label: string }; geometry: { coordinates: [number, number] } }) => ({ label: f.properties.label, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] })));
            } catch { setList([]); } finally { setSearching(false); }
        }, 350);
        return () => clearTimeout(t);
    }, [query, picked]);

    const km = maxKm.trim() === '' ? null : Number(maxKm.replace(',', '.'));
    const valid = km === null || (Number.isFinite(km) && km > 0 && km < 500);
    const dirty = (picked?.label || '') !== (zone?.address || '') || km !== (zone?.maxKm ?? null);

    return (
        <section className="bg-white rounded-3xl border border-stone-200 p-5 sm:p-6 space-y-4">
            <div className="space-y-1">
                <h2 className="t-card-title text-xl flex items-center gap-2"><MapPin className="w-5 h-5 text-stone-400" /> Zone de déplacement</h2>
                <p className="t-meta">D’où part {name} et jusqu’où {name === 'vous' ? 'vous allez' : 'il ou elle va'}. Montré seulement à Elisa quand elle choisit qui cuisine : le client peut toujours demander.</p>
            </div>
            <div className="grid sm:grid-cols-[1fr_10rem] gap-3">
                <label className="space-y-1 relative">
                    <span className="t-label block">Point de départ</span>
                    <input value={query} onChange={e => { setQuery(e.target.value); setPicked(null); }} placeholder="Ex : 12 rue Carnot, Annecy"
                        className="w-full h-10 px-3 rounded-xl border border-stone-300 bg-white text-sm" />
                    {searching && <Loader2 className="w-4 h-4 animate-spin text-stone-400 absolute right-3 top-8" />}
                    {list.length > 0 && (
                        <ul className="absolute z-10 left-0 right-0 mt-1 rounded-xl border border-stone-200 bg-white shadow-lg overflow-hidden">
                            {list.map(s => (
                                <li key={s.label}>
                                    <button type="button" onClick={() => { setPicked(s); setQuery(s.label); setList([]); }} className="w-full text-left px-3 py-2 text-sm hover:bg-stone-50">{s.label}</button>
                                </li>
                            ))}
                        </ul>
                    )}
                </label>
                <label className="space-y-1">
                    <span className="t-label block">Jusqu’à (km)</span>
                    <input inputMode="decimal" value={maxKm} onChange={e => setMaxKm(e.target.value)} placeholder="Sans limite"
                        className={`w-full h-10 px-3 rounded-xl border bg-white text-sm ${valid ? 'border-stone-300' : 'border-red-400'}`} />
                </label>
            </div>
            {query && !picked && <p className="text-xs text-amber-700">Choisissez l’adresse dans la liste.</p>}
            <Button size="sm" disabled={busy || !dirty || !valid || (!!query && !picked)}
                onClick={() => onSave({ address: picked?.label || '', lat: picked?.lat ?? null, lon: picked?.lon ?? null, maxKm: km })}
                className="rounded-full h-9 px-4 text-sm font-semibold bg-[#E1567A] hover:bg-[#c94567] text-white disabled:bg-stone-200 disabled:text-stone-500">
                {dirty ? 'Enregistrer' : <><Check className="w-4 h-4 mr-1" /> Enregistrée</>}
            </Button>
        </section>
    );
}

/** Elisa only: the business's usual zone, which only changes the message the client sees. */
export function UsualZoneCard({ km, busy, onSave }: { km: number | null; busy: boolean; onSave: (km: number) => Promise<boolean> }) {
    const [value, setValue] = useState(km != null ? String(km) : '');
    useEffect(() => { setValue(km != null ? String(km) : ''); }, [km]);
    const n = Number(value.replace(',', '.'));
    const ok = Number.isFinite(n) && n > 0 && n < 500;
    return (
        <section className="bg-white rounded-3xl border border-stone-200 p-5 sm:p-6 space-y-3">
            <h2 className="t-card-title text-xl">Zone habituelle de l’entreprise</h2>
            <p className="t-meta">Les clients à moins de cette distance voient « Vous êtes dans notre zone habituelle ». Plus loin : « un peu en dehors, l’équipe regarde ce qui est possible ». Aucune demande n’est bloquée.</p>
            <div className="flex items-end gap-2">
                <label className="space-y-1"><span className="t-label block">Distance (km)</span>
                    <input inputMode="decimal" value={value} onChange={e => setValue(e.target.value)} className="w-28 h-10 px-3 rounded-xl border border-stone-300 bg-white text-sm" />
                </label>
                <Button size="sm" disabled={busy || !ok || n === km} onClick={() => onSave(n)} className="rounded-full h-10 px-4 text-sm font-semibold bg-stone-900 text-white">Enregistrer</Button>
            </div>
        </section>
    );
}
