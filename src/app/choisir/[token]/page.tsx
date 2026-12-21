'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { allergyOptions } from '@/lib/allergies';
import CustomAllergyInput from '@/components/CustomAllergyInput';
import PastDishPicker, { PastDishOption } from '@/components/client/PastDishPicker';
import MyDishes, { HeartButton } from '@/components/client/MyDishes';
import { heartKey, type PastWeekChoice } from '@/lib/hearts';
import { 
    Check, 
    Sparkles, 
    AlertTriangle, 
    Utensils, 
    Edit2, 
    CheckCircle2, 
    MessageSquare, 
    Leaf, 
    Fish, 
    Flame,
    ArrowRight,
    Lock,
    PenLine,
    CalendarDays,
    History,
    X,
    Refrigerator,
    Snowflake,
    Clock
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

// Only what the public API returns for a client link
interface PublicClient {
    firstName: string;
    defaultDishCount: number;
    allergies: string[];
    dislikes: string;
    cook: string; // who the client deals with: their chef's first name, or Elisa
}

interface PublicDish {
    id: string;
    name: string;
    category: string;
    description?: string;
    badge?: string; // « Adapté sans gluten pour vous »: Elisa's version for this client's diet
    freezable?: boolean | null; // how it keeps (Elisa's estimate); null = not said
    fridgeDays?: number | null;
}

/** « Se congèle · ≈ 3 jours au frigo », for clients who cook ahead for the days after. */
function StorageInfo({ dish }: { dish: PublicDish }) {
    if (dish.freezable == null && !dish.fridgeDays) return null;
    return (
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-600">
            {dish.freezable === true && <span className="inline-flex items-center gap-1"><Snowflake className="w-3.5 h-3.5 text-sky-600" /> Se congèle</span>}
            {dish.freezable === false && <span className="inline-flex items-center gap-1"><Snowflake className="w-3.5 h-3.5 text-stone-400" /> Ne se congèle pas</span>}
            {dish.fridgeDays && <span className="inline-flex items-center gap-1"><Refrigerator className="w-3.5 h-3.5 text-stone-500" /> ≈ {dish.fridgeDays} jour{dish.fridgeDays > 1 ? 's' : ''} au frigo</span>}
        </p>
    );
}

interface PublicMenu {
    weekStart: string;
    weekLabel: string;
    dishes: PublicDish[];
    dishCount?: number; // dishes to choose that week (Elisa can change it for one week)
}

interface ExistingSelection {
    selectedDishIds: string[];
    selectedDishNames: string[];
    dishNotes?: Record<string, string>;
    customDish?: string;
    submittedAt?: string;
}

// One open week. Usually one, but two when Elisa opens next week's menu early.
interface PublicWeek extends PublicMenu {
    pastDishes: PastDishOption[]; // earlier dishes of the same season, most recent first
    seasonPhrase: string; // « cet automne »
    seasonOfPhrase: string; // « de l'automne »
    when: string; // "Cette semaine" / "Semaine prochaine"
    existingSelection: ExistingSelection | null;
}

// What the client sent: shown after sending, and every time the link is opened again
interface SentRecap {
    dishes: { name: string; note: string }[];
    customDish: string;
    submittedAt: string | null;
    justSent: boolean;
}

export default function ClientMenuSelectionPage() {
    const routeParams = useParams();
    const rawToken = (routeParams?.token as string) || '';
    const token = decodeURIComponent(rawToken);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [client, setClient] = useState<PublicClient | null>(null);
    const cook = client?.cook || 'Elisa';
    const [weeks, setWeeks] = useState<PublicWeek[]>([]);
    const [activeWeekStart, setActiveWeekStart] = useState<string | null>(null);
    // open = the client can choose | none = no menu published yet | closed = choices locked
    const [menuState, setMenuState] = useState<'open' | 'none' | 'closed'>('none');
    const [closedWeekLabel, setClosedWeekLabel] = useState<string | null>(null);
    // What was sent, per week (weekStart → recap)
    const [sentByWeek, setSentByWeek] = useState<Record<string, SentRecap>>({});
    const [submitError, setSubmitError] = useState<string | null>(null);
    
    // Form state (dish ids)
    const [selectedDishes, setSelectedDishes] = useState<string[]>([]);
    const [dishNotes, setDishNotes] = useState<Record<string, string>>({});
    const [generalNote, setGeneralNote] = useState<string>('');
    // Instead of one menu dish, the client may write ONE dish of their own
    const [wantsCustomDish, setWantsCustomDish] = useState(false);
    const [customDish, setCustomDish] = useState('');
    // …or ONE dish picked from an earlier menu of the season (its recipe comes with it)
    const [pastPick, setPastPick] = useState<PastDishOption | null>(null);
    const [isPastOpen, setIsPastOpen] = useState(false);
    const [allergies, setAllergies] = useState<string[]>([]);
    // Allergies already on file can't be removed from the client link (only Elisa can)
    const [lockedAllergies, setLockedAllergies] = useState<string[]>([]);
    const [dislikes, setDislikes] = useState<string>('');
    
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isConfirmOpen, setIsConfirmOpen] = useState(false);
    const [isAllergyModalOpen, setIsAllergyModalOpen] = useState(false);
    // ♥ dishes (by name) and the client's earlier choices, for « Mes plats »
    const [hearts, setHearts] = useState<string[]>([]);
    const [history, setHistory] = useState<PastWeekChoice[]>([]);
    const isHearted = (name: string) => hearts.some(h => heartKey(h) === heartKey(name));
    const toggleHeart = async (name: string) => {
        const on = !isHearted(name);
        const before = hearts;
        setHearts(on ? [name, ...hearts] : hearts.filter(h => heartKey(h) !== heartKey(name)));
        try {
            const res = await fetch('/api/cooking-ops/client/hearts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token, name, on })
            });
            if (!res.ok) throw new Error();
        } catch {
            setHearts(before); // not saved: put it back as it was
        }
    };

    useEffect(() => {
        async function loadData() {
            try {
                setLoading(true);
                const res = await fetch(`/api/cooking-ops/client?token=${encodeURIComponent(token)}`);
                if (!res.ok) {
                    const data = await res.json();
                    throw new Error(data.error || 'Lien invalide ou expiré');
                }
                const data = await res.json();
                setClient(data.client);
                setHearts(Array.isArray(data.hearts) ? data.hearts : []);
                setHistory(Array.isArray(data.history) ? data.history : []);
                setMenuState(data.state);
                setClosedWeekLabel(data.weekLabel || null);
                const openWeeks: PublicWeek[] = data.state === 'open' ? data.weeks || [] : [];
                setWeeks(openWeeks);
                setAllergies(data.client.allergies || []);
                setLockedAllergies(data.client.allergies || []);
                setDislikes(data.client.dislikes || '');

                const sent: Record<string, SentRecap> = {};
                for (const week of openWeeks) {
                    const existing = week.existingSelection;
                    if (!existing) continue;
                    const ids = existing.selectedDishIds || [];
                    const names = existing.selectedDishNames || [];
                    sent[week.weekStart] = {
                        dishes: ids.map((id, i) => ({ name: names[i] || '', note: existing.dishNotes?.[id] || '' })),
                        customDish: existing.customDish || '',
                        submittedAt: existing.submittedAt || null,
                        justSent: false
                    };
                }
                setSentByWeek(sent);
                // Start on the first week still to choose (usually the current one)
                const firstToChoose = openWeeks.find(w => !sent[w.weekStart]) || openWeeks[0];
                setActiveWeekStart(firstToChoose ? firstToChoose.weekStart : null);
            } catch (err: unknown) {
                const message = err instanceof Error ? err.message : 'Erreur de chargement';
                setError(message);
            } finally {
                setLoading(false);
            }
        }
        if (token) {
            loadData();
        }
    }, [token]);

    const menu: PublicWeek | null = weeks.find(w => w.weekStart === activeWeekStart) || null;
    const sentRecap: SentRecap | null = menu ? sentByWeek[menu.weekStart] || null : null;
    const hasSeveralWeeks = weeks.length > 1;

    // Switching week starts a fresh selection (each week is chosen and sent on its own)
    const switchWeek = (weekStart: string) => {
        if (weekStart === activeWeekStart) return;
        setActiveWeekStart(weekStart);
        setSelectedDishes([]);
        setDishNotes({});
        setGeneralNote('');
        setWantsCustomDish(false);
        setCustomDish('');
        setPastPick(null);
        setSubmitError(null);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    // The client's formula, capped by the number of dishes on this week's menu
    const weekDishCount = menu?.dishCount || client?.defaultDishCount || 4;
    const targetCount = Math.min(weekDishCount, menu?.dishes.length || weekDishCount);
    // A custom dish takes the place of one menu dish
    const menuDishTarget = wantsCustomDish ? targetCount - 1 : targetCount;
    const customDishFilled = wantsCustomDish && (Boolean(pastPick) || customDish.trim().length > 0);
    const customDishText = pastPick ? pastPick.name : customDish.trim();
    const pastDishes = menu?.pastDishes || [];
    const totalChosen = selectedDishes.length + (customDishFilled ? 1 : 0);
    const canSubmit = selectedDishes.length === menuDishTarget && (!wantsCustomDish || customDishFilled);
    const canAddCustomDish = selectedDishes.length < targetCount;

    const toggleDish = (dishId: string) => {
        setSubmitError(null);
        setSelectedDishes(prev => {
            if (prev.includes(dishId)) {
                return prev.filter(d => d !== dishId);
            }
            // Can't pick more dishes than the formula (minus one if a custom dish is requested)
            return prev.length >= menuDishTarget ? prev : [...prev, dishId];
        });
    };

    const toggleCustomDish = () => {
        setSubmitError(null);
        if (wantsCustomDish) {
            setWantsCustomDish(false);
            setPastPick(null);
            return;
        }
        if (!canAddCustomDish) return;
        setWantsCustomDish(true);
    };

    const openPastDishes = () => {
        if (!wantsCustomDish && !canAddCustomDish) return;
        setIsPastOpen(true);
    };

    const pickPastDish = (dish: PastDishOption) => {
        setSubmitError(null);
        setPastPick(dish);
        setWantsCustomDish(true);
        setIsPastOpen(false);
    };

    const handleNoteChange = (dishId: string, note: string) => {
        setDishNotes(prev => ({
            ...prev,
            [dishId]: note
        }));
    };

    const dishName = (dishId: string) => menu?.dishes.find(d => d.id === dishId)?.name || '';

    const toggleAllergyTag = (tag: string) => {
        if (lockedAllergies.includes(tag)) return;
        setAllergies(prev => 
            prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]
        );
    };

    const handleSubmit = async () => {
        if (!client || !menu || !canSubmit) return;
        try {
            setIsConfirmOpen(false);
            setIsSubmitting(true);
            setSubmitError(null);
            const res = await fetch('/api/cooking-ops/client', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    token,
                    weekStart: menu.weekStart,
                    selectedDishIds: selectedDishes,
                    dishNotes,
                    customDish: wantsCustomDish ? customDishText : '',
                    pastDish: wantsCustomDish && pastPick ? { weekStart: pastPick.weekStart, dishId: pastPick.id } : null,
                    generalNote,
                    updatedAllergies: allergies,
                    updatedDislikes: dislikes
                })
            });

            const data = await res.json().catch(() => ({}));
            if (res.status === 409 && data.alreadySubmitted) {
                // Choices were already sent (e.g. from another phone): reload to show them
                window.location.reload();
                return;
            }
            if (res.status === 409) {
                // Elisa closed this week's menu while the client was choosing
                if (hasSeveralWeeks) {
                    window.location.reload();
                    return;
                }
                setClosedWeekLabel(menu.weekLabel);
                setMenuState('closed');
                return;
            }
            if (!res.ok) {
                throw new Error(data.error || `Erreur lors de l’enregistrement. Réessayez ou contactez ${cook}.`);
            }

            setLockedAllergies(allergies);
            setSentByWeek(prev => ({
                ...prev,
                [menu.weekStart]: {
                    dishes: selectedDishes.map(id => ({ name: dishName(id), note: dishNotes[id]?.trim() || '' })),
                    customDish: wantsCustomDish ? customDishText : '',
                    submittedAt: new Date().toISOString(),
                    justSent: true
                }
            }));
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch (err: unknown) {
            setSubmitError(err instanceof Error ? err.message : 'Erreur lors de l’enregistrement');
        } finally {
            setIsSubmitting(false);
        }
    };

    const getDishIcon = (type?: string) => {
        switch (type?.toLowerCase()) {
            case 'fish':
            case 'poisson':
                return <Fish className="w-3.5 h-3.5 text-blue-500" />;
            case 'vegan':
            case 'végan':
            case 'vegetarian':
            case 'végétarien':
                return <Leaf className="w-3.5 h-3.5 text-emerald-500" />;
            default:
                return <Flame className="w-3.5 h-3.5 text-amber-500" />;
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-[#faf8f5] flex items-center justify-center p-4">
                <div className="text-center space-y-4">
                    <div className="w-12 h-12 border-4 border-amber-600 border-t-transparent rounded-full animate-spin mx-auto" />
                    <p className="text-stone-600 font-medium">Chargement de votre menu personnalisé...</p>
                </div>
            </div>
        );
    }

    if (error || !client) {
        return (
            <div className="min-h-screen bg-[#faf8f5] flex items-center justify-center p-4">
                <Card className="max-w-md w-full p-8 text-center bg-white shadow-lg border-stone-200">
                    <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto mb-4" />
                    <h1 className="text-xl font-bold text-stone-900 mb-2">Lien introuvable</h1>
                    <p className="text-stone-600 text-sm mb-6">
                        {error || 'Ce lien d’accès n’est plus actif ou comporte une erreur. Contactez directement Elisa.'}
                    </p>
                </Card>
            </div>
        );
    }

    if (menuState !== 'open' || !menu) {
        return (
            <div className="min-h-screen bg-[#faf8f5] flex flex-col items-center justify-center gap-5 p-4">
                <Card className="max-w-md w-full p-8 text-center bg-white shadow-lg border-stone-200 rounded-3xl">
                    {menuState === 'closed' ? (
                        <Lock className="w-12 h-12 text-stone-400 mx-auto mb-4" />
                    ) : (
                        <Utensils className="w-12 h-12 text-[#E1567A] mx-auto mb-4" />
                    )}
                    <h1 className="text-xl font-serif font-semibold text-stone-900 mb-2">
                        Bonjour {client.firstName} 👋
                    </h1>
                    <p className="text-stone-600 text-sm">
                        {menuState === 'closed'
                            ? `Les choix pour la ${closedWeekLabel ? closedWeekLabel.toLowerCase() : 'semaine'} sont clôturés. Pour toute modification, contactez ${cook} directement.`
                            : `Le menu de la semaine n’est pas encore disponible. ${cook} vous enverra ce lien dès qu’il sera prêt.`}
                    </p>
                </Card>
                <div className="max-w-md w-full"><MyDishes hearts={hearts} history={history} isHearted={isHearted} onToggle={toggleHeart} /></div>
            </div>
        );
    }

    // Shown only when two weeks are open: which week am I choosing for?
    const weekPicker = hasSeveralWeeks ? (
        <div className="bg-white rounded-3xl p-4 sm:p-5 border-2 border-[#E1567A]/40 shadow-sm space-y-3 text-left">
            <div className="flex items-center gap-2">
                <CalendarDays className="w-5 h-5 text-[#E1567A] shrink-0" />
                <p className="text-sm font-bold text-stone-900">
                    {weeks.length} menus sont ouverts. Pour quelle semaine choisissez-vous ?
                </p>
            </div>
            <div className={`grid gap-2.5 ${weeks.length === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                {weeks.map(week => {
                    const isActive = week.weekStart === activeWeekStart;
                    const isSent = Boolean(sentByWeek[week.weekStart]);
                    return (
                        <button
                            key={week.weekStart}
                            type="button"
                            onClick={() => switchWeek(week.weekStart)}
                            aria-pressed={isActive}
                            className={`rounded-2xl border-2 p-3.5 text-left transition-all cursor-pointer ${
                                isActive
                                    ? 'border-[#E1567A] bg-rose-50 ring-2 ring-[#E1567A]/20'
                                    : 'border-stone-200 bg-stone-50 hover:border-stone-300'
                            }`}
                        >
                            <span className="flex items-center justify-between gap-2">
                                <span className={`text-[11px] font-bold uppercase tracking-wider ${isActive ? 'text-[#E1567A]' : 'text-stone-500'}`}>
                                    {week.when}
                                </span>
                                {isSent ? (
                                    <span className="text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full px-2 py-0.5">
                                        ✓ Choix envoyés
                                    </span>
                                ) : (
                                    <span className="text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200 rounded-full px-2 py-0.5">
                                        À choisir
                                    </span>
                                )}
                            </span>
                            <span className="block font-serif font-semibold text-stone-900 text-base mt-1">{week.weekLabel}</span>
                            {isActive && <span className="block text-[11px] text-[#E1567A] font-semibold mt-0.5">← Vous êtes ici</span>}
                        </button>
                    );
                })}
            </div>
        </div>
    ) : null;

    // Next week still to choose, offered after sending this one
    const nextWeekToChoose = weeks.find(w => w.weekStart !== activeWeekStart && !sentByWeek[w.weekStart]);

    if (sentRecap) {
        const sentTotal = sentRecap.dishes.length + (sentRecap.customDish ? 1 : 0);
        return (
            <div className="min-h-screen bg-[#faf8f5] py-12 px-4">
                <div className="max-w-xl mx-auto space-y-5">
                    {weekPicker}
                    <Card className="bg-white border-emerald-200 shadow-xl overflow-hidden text-center p-8 rounded-3xl">
                        <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
                            <CheckCircle2 className="w-10 h-10" />
                        </div>
                        <h1 className="text-2xl font-serif font-semibold text-stone-900 mb-2">
                            {sentRecap.justSent ? 'Choix confirmés avec succès !' : 'Votre sélection est déjà faite'}
                        </h1>
                        <p className="text-stone-600 text-sm mb-6">
                            {sentRecap.justSent ? (
                                <>Merci <strong>{client.firstName}</strong>, {cook} a bien reçu votre sélection de <strong>{sentTotal} plats</strong> pour la {menu.weekLabel.toLowerCase()}.</>
                            ) : (
                                <>Bonjour <strong>{client.firstName}</strong>, vous avez déjà choisi vos <strong>{sentTotal} plats</strong> pour la {menu.weekLabel.toLowerCase()}
                                {sentRecap.submittedAt && <> (le {new Date(sentRecap.submittedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' })})</>}.</>
                            )}
                        </p>

                        <div className="bg-stone-50 rounded-2xl p-5 text-left border border-stone-200 mb-6 space-y-3">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                                Récapitulatif de vos {sentTotal} plats :
                            </h3>
                            <ul className="space-y-2">
                                {sentRecap.dishes.map((dish, i) => (
                                    <li key={i} className="flex items-start text-sm text-stone-800 font-medium">
                                        <span className="text-amber-600 mr-2 font-bold">✓</span>
                                        <span>
                                            {dish.name}
                                            {dish.note && (
                                                <span className="block text-xs text-stone-500 font-normal italic mt-0.5">
                                                    Note : &quot;{dish.note}&quot;
                                                </span>
                                            )}
                                        </span>
                                    </li>
                                ))}
                                {sentRecap.customDish && (
                                    <li className="flex items-start text-sm text-stone-800 font-medium">
                                        <span className="text-[#E1567A] mr-2 font-bold">✎</span>
                                        <span>
                                            <span className="block text-[11px] uppercase tracking-wider text-[#E1567A] font-bold">Plat sur mesure</span>
                                            <span className="whitespace-pre-wrap">{sentRecap.customDish}</span>
                                        </span>
                                    </li>
                                )}
                            </ul>
                            {sentRecap.justSent && allergies.length > 0 && (
                                <div className="pt-3 border-t border-stone-200 text-xs text-stone-600">
                                    <strong>Allergies & aliments à éviter :</strong> {allergies.join(', ')} {dislikes ? `(${dislikes})` : ''}
                                </div>
                            )}
                        </div>

                        <p className="text-xs text-stone-500 flex items-center justify-center gap-1.5">
                            <Lock className="w-3.5 h-3.5" />
                            Vos choix sont enregistrés. Pour toute modification, contactez {cook}.
                        </p>

                        {nextWeekToChoose && (
                            <Button
                                onClick={() => switchWeek(nextWeekToChoose.weekStart)}
                                className="mt-6 w-full bg-[#E1567A] hover:bg-[#c94567] text-white rounded-full font-semibold gap-2"
                            >
                                Choisir pour la {nextWeekToChoose.weekLabel.toLowerCase()} <ArrowRight className="w-4 h-4" />
                            </Button>
                        )}
                    </Card>
                    <MyDishes hearts={hearts} history={history} isHearted={isHearted} onToggle={toggleHeart} />
                </div>
            </div>
        );
    }

    const countDifference = menuDishTarget - selectedDishes.length;

    return (
        <div className="min-h-screen bg-[#faf8f5] text-stone-800 pb-36 font-sans">

            {/* Main Content Area with Generous Spacing */}
            <main className="max-w-3xl mx-auto px-4 pt-8 sm:pt-10 space-y-8">
                {weekPicker}

                {/* Welcome Card */}
                <div className="bg-white rounded-3xl p-6 sm:p-7 border border-stone-200 shadow-sm">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                            <div className="flex items-center space-x-2 mb-1.5">
                                <Sparkles className="w-4 h-4 text-[#E1567A]" />
                                <span className="text-xs uppercase font-bold tracking-wider text-[#E1567A]">
                                    Menu Hebdomadaire
                                </span>
                            </div>
                            <h1 className="text-2xl sm:text-3xl font-serif font-semibold text-stone-900">
                                Bonjour {client.firstName} 👋
                            </h1>
                            <p className="text-sm font-bold text-[#E1567A] mt-1 flex items-center gap-1.5">
                                <CalendarDays className="w-4 h-4" />
                                {hasSeveralWeeks ? `${menu.when} · ` : ''}{menu.weekLabel}
                            </p>
                            <p className="text-xs sm:text-sm text-stone-600 mt-1.5">
                                Choisissez vos <strong>{targetCount} plats</strong> parmi les {menu.dishes.length} recettes fraîches de la semaine.
                                {targetCount > 0 && (
                                    <> Envie d&apos;autre chose ? Vous pouvez remplacer <strong>un</strong> des plats par un plat sur mesure
                                    {pastDishes.length > 0 ? <>, ou par un plat déjà cuisiné {menu.seasonPhrase}</> : null} (en bas de la liste).</>
                                )}
                            </p>
                            <p className="mt-3 text-xs sm:text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex items-start gap-2">
                                <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                                <span>Merci de choisir vos plats <strong>au moins 48 h avant la séance</strong>. Sinon, ils seront choisis pour vous.</span>
                            </p>
                        </div>


                        {/* Saved Dietary Profile Pill */}
                        <div className="bg-stone-50 border border-stone-200 rounded-2xl p-3 sm:max-w-xs text-left">
                            <div className="flex items-center justify-between mb-1.5">
                                <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider flex items-center gap-1">
                                    <AlertTriangle className="w-3 h-3 text-stone-400" /> Allergies & aliments à éviter
                                </span>
                                <Dialog open={isAllergyModalOpen} onOpenChange={setIsAllergyModalOpen}>
                                    <DialogTrigger asChild>
                                        <button className="text-xs text-amber-700 hover:text-amber-800 font-semibold underline flex items-center gap-0.5">
                                            <Edit2 className="w-3 h-3" /> Modifier
                                        </button>
                                    </DialogTrigger>
                                    <DialogContent className="sm:max-w-md bg-white rounded-3xl">
                                        <DialogHeader>
                                            <DialogTitle className="font-serif text-lg">
                                                Modifier vos allergies & restrictions
                                            </DialogTitle>
                                        </DialogHeader>
                                        <div className="space-y-4 py-2">
                                            <p className="text-xs text-stone-600">
                                                Indiquez vos allergies et ce que vous ne mangez pas. {cook} en tiendra compte pour cette séance et toutes les suivantes.
                                            </p>
                                            {lockedAllergies.length > 0 && (
                                                <p className="text-[11px] text-stone-500 flex items-center gap-1">
                                                    <Lock className="w-3 h-3" /> Pour retirer une allergie déjà enregistrée, contactez {cook}.
                                                </p>
                                            )}
                                            <div className="flex flex-wrap gap-2">
                                                {allergyOptions(lockedAllergies, allergies).map((item) => {
                                                    const isChecked = allergies.includes(item);
                                                    const isLocked = lockedAllergies.includes(item);
                                                    return (
                                                        <button
                                                            key={item}
                                                            type="button"
                                                            onClick={() => toggleAllergyTag(item)}
                                                            disabled={isLocked}
                                                            className={`text-xs px-3 py-1.5 rounded-full border transition-all ${
                                                                isChecked
                                                                    ? 'bg-amber-600 text-white border-amber-600 font-semibold'
                                                                    : 'bg-stone-50 text-stone-700 border-stone-300 hover:bg-stone-100'
                                                            } ${isLocked ? 'cursor-not-allowed opacity-90' : ''}`}
                                                        >
                                                            {item} {isLocked ? '🔒' : isChecked && '✓'}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                            <CustomAllergyInput
                                                existing={allergies}
                                                onAdd={tag => setAllergies(prev => [...prev, tag])}
                                                focusRingClass="focus:ring-amber-500"
                                                buttonClass="bg-amber-600 hover:bg-amber-700"
                                            />

                                            <div className="pt-2">
                                                <label className="text-xs font-semibold text-stone-700 block mb-1">
                                                    Autres aversions ou précisions (ex: pas de coriandre) :
                                                </label>
                                                <input
                                                    type="text"
                                                    value={dislikes}
                                                    onChange={(e) => setDislikes(e.target.value)}
                                                    placeholder="Ex: Pas de piment, peu d'oignons..."
                                                    className="w-full text-xs p-2.5 rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-amber-500"
                                                />
                                            </div>

                                            <Button 
                                                className="w-full bg-amber-600 hover:bg-amber-700 text-white mt-2 rounded-xl"
                                                onClick={() => setIsAllergyModalOpen(false)}
                                            >
                                                Valider
                                            </Button>
                                        </div>
                                    </DialogContent>
                                </Dialog>
                            </div>

                            {allergies.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                    {allergies.map(al => (
                                        <span key={al} className="text-[11px] bg-red-50 text-red-700 border border-red-200 px-1.5 py-0.5 rounded font-medium">
                                            {al}
                                        </span>
                                    ))}
                                </div>
                            ) : (
                                <span className="text-xs text-stone-400 italic">Aucune allergie signalée</span>
                            )}
                            {dislikes && (
                                <p className="text-[11px] text-stone-500 mt-1 italic line-clamp-1">
                                    Note: {dislikes}
                                </p>
                            )}
                        </div>
                    </div>
                </div>

                {/* Section Header */}
                <div className="flex items-center justify-between pt-2 px-1">
                    <h2 className="text-base sm:text-lg font-serif font-semibold text-stone-900 flex items-center gap-2">
                        <Utensils className="w-5 h-5 text-amber-600" />
                        Les {menu.dishes.length} Recettes de la semaine
                    </h2>
                    <span className="text-xs text-stone-500 font-medium">
                        Cochez vos plats · ♥ ceux que vous adorez
                    </span>
                </div>

                {/* 8 Dishes Grid */}
                <div className="grid grid-cols-1 gap-3.5">
                    {menu.dishes.map((dish, idx) => {
                        const isSelected = selectedDishes.includes(dish.id);
                        return (
                            <div
                                key={dish.id || idx}
                                onClick={() => toggleDish(dish.id)}
                                className={`group cursor-pointer relative rounded-2xl border transition-all duration-200 overflow-hidden ${
                                    isSelected
                                        ? 'bg-amber-50/50 border-amber-500 ring-2 ring-amber-500/20 shadow-sm'
                                        : 'bg-white border-stone-200 hover:border-stone-300'
                                }`}
                            >
                                <div className="p-4 sm:p-5 flex items-start gap-3.5">
                                    {/* Custom Checkbox */}
                                    <div className={`mt-0.5 w-6 h-6 rounded-lg flex items-center justify-center border transition-colors shrink-0 ${
                                        isSelected 
                                            ? 'bg-amber-600 border-amber-600 text-white shadow-xs' 
                                            : 'border-stone-300 bg-stone-50 group-hover:border-stone-400'
                                    }`}>
                                        {isSelected && <Check className="w-4 h-4 stroke-[3]" />}
                                    </div>

                                    {/* Dish Info */}
                                    <div className="flex-1 min-w-0">
                                        <div className="flex flex-wrap items-center gap-2 mb-1">
                                            <Badge variant="secondary" className="text-[11px] font-medium bg-stone-100 text-stone-700 gap-1 py-0.5">
                                                {getDishIcon(dish.category)}
                                                {dish.category}
                                            </Badge>
                                            {dish.badge && (
                                                <span className="inline-flex items-center gap-1 text-[11px] font-bold rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5">
                                                    <Check className="w-3 h-3 stroke-[3]" /> {dish.badge}
                                                </span>
                                            )}
                                        </div>

                                        <h3 className="font-serif font-semibold text-stone-900 text-base leading-snug">
                                            {dish.name}
                                        </h3>
                                        <StorageInfo dish={dish} />

                                        {dish.description && (
                                            <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                                                {dish.description}
                                            </p>
                                        )}

                                        {/* Optional Note field when selected */}
                                        {isSelected && (
                                            <div 
                                                className="mt-3.5 pt-3 border-t border-amber-200/60"
                                                onClick={(e) => e.stopPropagation()}
                                            >
                                                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 mb-1">
                                                    <MessageSquare className="w-3.5 h-3.5 text-amber-700" />
                                                    Consigne particulière pour ce plat (optionnel) :
                                                </div>
                                                <input
                                                    type="text"
                                                    value={dishNotes[dish.id] || ''}
                                                    onChange={(e) => handleNoteChange(dish.id, e.target.value)}
                                                    placeholder="Ex: sans oignons, sauce à part, bien cuit..."
                                                    className="w-full text-xs p-2 rounded-xl bg-white border border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-500 text-stone-800"
                                                />
                                            </div>
                                        )}
                                    </div>
                                    <HeartButton name={dish.name} hearted={isHearted(dish.name)} onToggle={toggleHeart} />
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Custom Dish (one maximum, replaces one menu dish) */}
                <div
                    className={`rounded-2xl border transition-all duration-200 overflow-hidden ${
                        wantsCustomDish
                            ? 'bg-rose-50/40 border-[#E1567A] ring-2 ring-[#E1567A]/15 shadow-sm'
                            : 'bg-white border-dashed border-stone-300'
                    }`}
                >
                    <button
                        type="button"
                        onClick={toggleCustomDish}
                        disabled={!wantsCustomDish && !canAddCustomDish}
                        className="w-full p-4 sm:p-5 flex items-start gap-3.5 text-left cursor-pointer disabled:cursor-not-allowed"
                    >
                        <div className={`mt-0.5 w-6 h-6 rounded-lg flex items-center justify-center border transition-colors shrink-0 ${
                            wantsCustomDish ? 'bg-[#E1567A] border-[#E1567A] text-white' : 'border-stone-300 bg-stone-50'
                        }`}>
                            {wantsCustomDish ? <Check className="w-4 h-4 stroke-[3]" /> : <PenLine className="w-3.5 h-3.5 text-stone-400" />}
                        </div>
                        <div className="flex-1 min-w-0">
                            <h3 className="font-serif font-semibold text-stone-900 text-base leading-snug">
                                Demander un plat sur mesure
                            </h3>
                            <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                                {!wantsCustomDish && !canAddCustomDish
                                    ? `Retirez un plat de votre sélection pour pouvoir demander un plat sur mesure.`
                                    : pastDishes.length > 0
                                        ? `Un plat déjà cuisiné ${menu.seasonPhrase}, ou une envie à vous. Un seul possible : il remplace un des ${targetCount} plats de votre formule.`
                                        : `Un seul plat sur mesure possible : il remplace un des ${targetCount} plats de votre formule.`}
                            </p>
                        </div>
                    </button>

                    {/* Shortcut straight to the season's dishes, even before ticking the box */}
                    {!wantsCustomDish && canAddCustomDish && pastDishes.length > 0 && (
                        <div className="px-4 sm:px-5 pb-4 sm:pb-5 -mt-1">
                            <button
                                type="button"
                                onClick={openPastDishes}
                                className="w-full flex items-center justify-center gap-2 text-sm font-semibold text-[#E1567A] bg-white border border-[#E1567A]/40 rounded-xl py-2.5 hover:bg-rose-50"
                            >
                                <History className="w-4 h-4" /> Voir les {pastDishes.length} plats déjà cuisinés {menu.seasonPhrase}
                            </button>
                        </div>
                    )}

                    {wantsCustomDish && pastPick && (
                        <div className="px-4 sm:px-5 pb-4 sm:pb-5">
                            <div className="bg-white rounded-xl border border-[#E1567A]/40 p-3.5 flex items-start gap-3">
                                <History className="w-5 h-5 text-[#E1567A] shrink-0 mt-0.5" />
                                <div className="flex-1 min-w-0">
                                    <p className="font-serif font-semibold text-stone-900 leading-snug">{pastPick.name}</p>
                                    <p className="text-[11px] text-stone-500 mt-0.5">Déjà cuisiné · {pastPick.cookedWeek.toLowerCase()}</p>
                                    <button type="button" onClick={() => setIsPastOpen(true)} className="text-xs font-semibold text-[#E1567A] underline mt-1.5">
                                        Choisir un autre plat
                                    </button>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setPastPick(null)}
                                    aria-label="Retirer ce plat"
                                    className="p-1 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    )}

                    {wantsCustomDish && !pastPick && (
                        <div className="px-4 sm:px-5 pb-4 sm:pb-5 space-y-2.5">
                            {pastDishes.length > 0 && (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => setIsPastOpen(true)}
                                        className="w-full flex items-center justify-center gap-2 text-sm font-semibold text-white bg-[#E1567A] hover:bg-[#c94567] rounded-xl py-2.5"
                                    >
                                        <History className="w-4 h-4" /> Choisir parmi les {pastDishes.length} plats {menu.seasonOfPhrase}
                                    </button>
                                    <p className="text-center text-[11px] text-stone-500 font-semibold">ou décrivez votre envie</p>
                                </>
                            )}
                            <textarea
                                rows={2}
                                value={customDish}
                                onChange={(e) => setCustomDish(e.target.value)}
                                maxLength={500}
                                autoFocus={pastDishes.length === 0}
                                placeholder="Ex: Un gratin dauphinois comme la dernière fois, un poulet basquaise..."
                                className="w-full text-sm p-3 rounded-xl bg-white border border-[#E1567A]/40 focus:outline-none focus:ring-2 focus:ring-[#E1567A] text-stone-800"
                            />
                        </div>
                    )}
                </div>

                {/* General Note Box */}
                <div className="bg-white rounded-3xl p-5 border border-stone-200 shadow-sm space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-amber-600" />
                        Un message général pour {cook} pour cette semaine ?
                    </label>
                    <textarea
                        rows={2}
                        value={generalNote}
                        onChange={(e) => setGeneralNote(e.target.value)}
                        placeholder={`Ex: Merci ${cook}, pourrais-tu ranger les barquettes directement dans le bac du bas du frigo...`}
                        className="w-full text-xs p-3 rounded-2xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500 text-stone-800"
                    />
                </div>

                <MyDishes hearts={hearts} history={history} isHearted={isHearted} onToggle={toggleHeart} />
            </main>

            {/* Sticky Bottom Bar */}
            <div className="fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur-md border-t border-stone-200 shadow-2xl p-4 z-40">
                {(selectedDishes.length > 0 || wantsCustomDish) && !canSubmit && (
                    <div className="max-w-3xl mx-auto mb-3 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-2.5 font-medium">
                        {countDifference > 0
                            ? `Choisissez encore ${countDifference} plat${countDifference > 1 ? 's' : ''} du menu${wantsCustomDish ? ' (en plus de votre plat sur mesure)' : ''}.`
                            : pastDishes.length > 0
                                ? 'Choisissez un plat déjà cuisiné ou décrivez votre envie (ou décochez le plat sur mesure).'
                                : 'Décrivez votre plat sur mesure, ou décochez-le.'}
                    </div>
                )}

                {submitError && (
                    <div className="max-w-3xl mx-auto mb-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-2.5 font-medium flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        {submitError}
                    </div>
                )}
                <div className="max-w-3xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div className="flex items-center justify-between w-full sm:w-auto gap-4">
                        <div>
                            <div className="text-xs font-bold text-stone-500 uppercase tracking-wider">
                                Votre formule : {targetCount} plats
                            </div>
                            <div className="text-base font-serif font-semibold text-stone-900 flex items-center gap-2">
                                <span>{totalChosen} / {targetCount} sélectionnés</span>
                                {canSubmit && (
                                    <span className="text-xs font-sans font-semibold text-emerald-600 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                        Parfait !
                                    </span>
                                )}
                            </div>
                        </div>

                        <div className="sm:hidden text-xs text-stone-500 font-medium">
                            {canSubmit ? 'Quota atteint' : countDifference > 0 ? `Encore ${countDifference} plat(s)` : 'Plat sur mesure à décrire'}
                        </div>
                    </div>

                    <Button
                        size="lg"
                        disabled={!canSubmit || isSubmitting}
                        onClick={() => setIsConfirmOpen(true)}
                        className={`w-full sm:w-auto px-8 font-semibold shadow-md transition-all rounded-full ${
                            canSubmit
                                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                                : 'bg-stone-900 hover:bg-stone-800 text-white'
                        }`}
                    >
                        {isSubmitting ? (
                            'Enregistrement...'
                        ) : (
                            <span className="flex items-center gap-2">
                                Confirmer mes choix <ArrowRight className="w-4 h-4" />
                            </span>
                        )}
                    </Button>
                </div>
            </div>

            <PastDishPicker
                open={isPastOpen}
                onOpenChange={setIsPastOpen}
                dishes={pastDishes}
                seasonPhrase={menu.seasonPhrase}
                seasonOfPhrase={menu.seasonOfPhrase}
                replaceCount={targetCount}
                onPick={pickPastDish}
            />

            {/* Choices are final once sent: ask once before sending */}
            <Dialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
                <DialogContent className="sm:max-w-md bg-white rounded-3xl">
                    <DialogHeader>
                        <DialogTitle className="font-serif text-lg">Envoyer vos {targetCount} plats à {cook} ?</DialogTitle>
                    </DialogHeader>
                    <p className="text-sm font-bold text-[#E1567A] flex items-center gap-1.5 -mt-1">
                        <CalendarDays className="w-4 h-4" /> Pour la {menu.weekLabel.toLowerCase()}
                    </p>
                    <div className="space-y-4 py-1 text-sm text-stone-700">
                        <ul className="space-y-1.5 bg-stone-50 border border-stone-200 rounded-2xl p-4">
                            {selectedDishes.map(id => (
                                <li key={id} className="flex items-start gap-2"><span className="text-amber-600 font-bold">✓</span>{dishName(id)}</li>
                            ))}
                            {customDishFilled && (
                                <li className="flex items-start gap-2"><span className="text-[#E1567A] font-bold">✎</span><span><strong>{pastPick ? 'Déjà cuisiné :' : 'Sur mesure :'}</strong> {customDishText}</span></li>
                            )}
                        </ul>
                        <p className="text-xs text-stone-500 flex items-start gap-1.5">
                            <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            Une fois envoyés, vos choix ne pourront plus être modifiés depuis ce lien. Pour tout changement, il faudra contacter {cook}.
                        </p>
                        <div className="flex gap-2 justify-end">
                            <Button variant="outline" onClick={() => setIsConfirmOpen(false)} className="rounded-full text-xs">
                                Revenir
                            </Button>
                            <Button onClick={handleSubmit} disabled={isSubmitting} className="bg-amber-600 hover:bg-amber-700 text-white rounded-full text-xs font-semibold">
                                Confirmer et envoyer
                            </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
