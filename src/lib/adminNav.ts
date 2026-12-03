import {
    BookHeart, Calculator, Calendar, CalendarClock, Gift, Home, Image as ImageIcon, Inbox, Mail, Navigation,
    Flame, Receipt, ShoppingCart, UserPlus, Users, Utensils, Wallet, type LucideIcon
} from 'lucide-react';

/**
 * The admin's pages, in one place: the left menu, the phone bottom bar and the home page all read
 * this list. Built for the app to come: each page says who can see it (owner / chef) and which
 * module it belongs to, so a business can later turn modules off (no gift cards, no rental
 * sheets…) and pages can be renamed or regrouped without touching each page.
 *
 * Names and groups follow the 30 Nov audit « as a chef who isn't tech-savvy »: plain French,
 * grouped by what she's trying to do (Agenda, Clients, Cuisine, Facturation, Promotion, Réglages).
 */

export type StaffRole = 'owner' | 'chef';

export interface NavItem {
    href: string;
    icon: LucideIcon;
    label: string;
    chefLabel?: string; // e.g. « Mon planning » for a chef
    description: string;
    chefDescription?: string;
    roles: StaffRole[];
    module: string; // for per-business modules later
    rare?: boolean; // used now and then: tucked away under « Plus d'outils » so the menu stays short
}

export interface NavGroup { id: string; title: string | null; items: NavItem[] }

const OWNER: StaffRole[] = ['owner'];
const ALL: StaffRole[] = ['owner', 'chef'];

export const HOME = '/admin';
export const TODAY = '/admin/aujourd-hui';

export const NAV_GROUPS: NavGroup[] = [
    {
        id: 'start',
        title: null,
        items: [
            { href: HOME, icon: Home, label: 'Accueil', description: 'Vos raccourcis et toutes les pages.', roles: ALL, module: 'core' },
            { href: TODAY, icon: Navigation, label: 'Aujourd’hui', description: 'Vos séances du jour, l’itinéraire et les fiches cuisine.', roles: ALL, module: 'core' }
        ]
    },
    {
        id: 'agenda',
        title: 'Agenda',
        items: [
            { href: '/admin/semaine', icon: Calendar, label: 'Planning', chefLabel: 'Mon planning', description: 'Les séances de la semaine, les choix des clients et les liens à envoyer.', chefDescription: 'Vos séances de la semaine et les choix de vos clients.', roles: ALL, module: 'planning' },
            { href: '/admin/disponibilites', icon: CalendarClock, label: 'Disponibilités', chefLabel: 'Mes disponibilités', description: 'Les jours de travail et absences de chacun, pour les réservations.', chefDescription: 'Vos jours de travail et vos absences.', roles: ALL, module: 'booking' }
        ]
    },
    {
        id: 'clients',
        title: 'Clients',
        items: [
            { href: '/admin/leads', icon: Inbox, label: 'Demandes', description: 'Les demandes du simulateur et les créneaux réservés à confirmer.', roles: OWNER, module: 'booking' },
            { href: '/admin/clients', icon: Users, label: 'Clients', chefLabel: 'Mes clients', description: 'Coordonnées, allergies, préférences et liens de choix.', chefDescription: 'Coordonnées, allergies et notes cuisine de vos clients.', roles: ALL, module: 'clients' }
        ]
    },
    {
        id: 'cuisine',
        title: 'Cuisine',
        items: [
            { href: '/admin/recettes', icon: Utensils, label: 'Menu & recettes', description: 'Les plats de la semaine, les recettes et la banque de recettes.', roles: OWNER, module: 'menu' },
            { href: '/admin/guide', icon: Flame, label: 'Guide de réchauffage', description: 'Le conseil de la semaine et, pour chaque plat, comment le conserver et le réchauffer.', roles: OWNER, module: 'menu' },
            { href: '/admin/courses', icon: ShoppingCart, label: 'Liste de courses', description: 'Une seule liste pour plusieurs clients, avec la part de chacun.', roles: ALL, module: 'menu' }
        ]
    },
    {
        id: 'facturation',
        title: 'Facturation',
        items: [
            { href: '/admin/facturation', icon: Receipt, label: 'Facturation', description: 'Les séances à facturer, les factures en cours et l’export.', roles: OWNER, module: 'invoicing' },
            { href: '/admin/remboursements', icon: Wallet, label: 'Remboursements', description: 'Les courses avancées : le ticket en photo, la demande et l’e-mail prêts.', roles: OWNER, module: 'invoicing' },
            { href: '/admin/calculateur', icon: Calculator, label: 'Calculateur de prix', description: 'Le prix d’une prestation et ce qu’elle rapporte.', roles: OWNER, module: 'tools', rare: true }
        ]
    },
    {
        id: 'promotion',
        title: 'Promotion',
        items: [
            { href: '/admin/menu-visuel?offset=1', icon: ImageIcon, label: 'Visuel du menu', description: 'L’image du menu de la semaine, pour Instagram et WhatsApp.', roles: OWNER, module: 'marketing' },
            { href: '/admin/carte-cadeau-manuel', icon: Gift, label: 'Cartes cadeaux', description: 'Créer une carte cadeau à la main.', roles: OWNER, module: 'gift_cards', rare: true },
            { href: '/welcome-villa', icon: BookHeart, label: 'Fiches location', description: 'Les fiches d’accueil pour les locations (Airbnb, gîtes).', roles: OWNER, module: 'rental_sheets', rare: true }
        ]
    },
    {
        id: 'reglages',
        title: 'Réglages',
        items: [
            { href: '/admin/emails', icon: Mail, label: 'E-mails', description: 'Votre Gmail connecté et les e-mails envoyés par l’app.', roles: OWNER, module: 'mail', rare: true },
            { href: '/admin/equipe', icon: UserPlus, label: 'Équipe', description: 'Les accès de vos chefs et les clients de chacun.', roles: OWNER, module: 'team', rare: true }
        ]
    }
];

/** The groups and pages this person can see, with the labels for their role. */
export function navFor(role: StaffRole): NavGroup[] {
    return NAV_GROUPS
        .map(g => ({
            ...g,
            items: g.items
                .filter(i => i.roles.includes(role))
                .map(i => ({ ...i, label: (role === 'chef' && i.chefLabel) || i.label, description: (role === 'chef' && i.chefDescription) || i.description }))
        }))
        .filter(g => g.items.length > 0);
}

// ---------------------------------------------------------------- shortcuts (« Mes raccourcis »)

/** Pages that can be pinned: everything except Accueil and Aujourd'hui (always there). */
export function pinnablePages(role: StaffRole): NavItem[] {
    return navFor(role).flatMap(g => g.items).filter(i => i.href !== HOME && i.href !== TODAY);
}

export const DEFAULT_SHORTCUTS: Record<StaffRole, string[]> = {
    owner: ['/admin/semaine', '/admin/leads', '/admin/courses', '/admin/recettes'],
    chef: ['/admin/semaine', '/admin/courses']
};

/** A saved list, cleaned: only pages this person can open, no duplicates, in order. null = defaults. */
export function cleanShortcuts(role: StaffRole, saved: string[] | null | undefined): string[] {
    const allowed = new Set(pinnablePages(role).map(p => p.href));
    const list = saved ?? DEFAULT_SHORTCUTS[role];
    return [...new Set(list.filter(h => allowed.has(h)))].slice(0, 8);
}

/** The phone's bottom bar: Aujourd'hui, then the first 3 shortcuts (topped up from the defaults). */
export function bottomTabsFor(role: StaffRole, shortcuts: string[]): NavItem[] {
    const pages = navFor(role).flatMap(g => g.items);
    const hrefs = [...new Set([...shortcuts, ...DEFAULT_SHORTCUTS[role], '/admin/clients'])].slice(0, 3);
    return [TODAY, ...hrefs].map(h => pages.find(i => i.href === h)).filter((i): i is NavItem => Boolean(i));
}

/** Is this menu entry the page being shown (sub-pages count: /admin/cuisine/… → Planning)? */
export function isActive(href: string, pathname: string): boolean {
    const path = href.split('?')[0];
    if (path === '/admin') return pathname === '/admin';
    if (path === '/admin/semaine' && pathname.startsWith('/admin/cuisine')) return true;
    return pathname === path || pathname.startsWith(`${path}/`);
}

/** Pages kept out of the way (« Plus d'outils »): used now and then, or not switched on yet here. */
export function isTucked(item: NavItem, pausedModules: string[] = []): boolean {
    return Boolean(item.rare) || pausedModules.includes(item.module);
}
