import {
    BookHeart, Calculator, Calendar, CalendarClock, Gift, Home, Image as ImageIcon, Inbox, Navigation,
    Receipt, ShoppingCart, UserPlus, Users, Utensils, type LucideIcon
} from 'lucide-react';

/**
 * The admin's pages, in one place: the left menu, the phone bottom bar and the home page all read
 * this list. Built for the app to come: each page says who can see it (owner / chef) and which
 * module it belongs to, so a business can later turn modules off (no gift cards, no guest books…)
 * and pages can be renamed or regrouped without touching each page.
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
    /** How often it's used, for the home page: daily (big card), regular (row), occasional (quiet list) */
    use: 'daily' | 'regular' | 'occasional';
}

export interface NavGroup { id: string; title: string | null; items: NavItem[] }

const OWNER: StaffRole[] = ['owner'];
const ALL: StaffRole[] = ['owner', 'chef'];

export const NAV_GROUPS: NavGroup[] = [
    {
        id: 'start',
        title: null,
        items: [
            { href: '/admin', icon: Home, label: 'Accueil', description: 'Vue d’ensemble.', roles: ALL, module: 'core', use: 'daily' },
            { href: '/admin/aujourd-hui', icon: Navigation, label: 'Aujourd’hui', description: 'Vos séances du jour, l’itinéraire et les fiches cuisine.', roles: ALL, module: 'core', use: 'daily' }
        ]
    },
    {
        id: 'clients',
        title: 'Clients & réservations',
        items: [
            { href: '/admin/semaine', icon: Calendar, label: 'Planning', chefLabel: 'Mon planning', description: 'Les séances de la semaine, les choix des clients et les liens à envoyer.', chefDescription: 'Vos séances de la semaine et les choix de vos clients.', roles: ALL, module: 'planning', use: 'daily' },
            { href: '/admin/leads', icon: Inbox, label: 'Leads', description: 'Les demandes du simulateur et les créneaux réservés à confirmer.', roles: OWNER, module: 'booking', use: 'daily' },
            { href: '/admin/clients', icon: Users, label: 'Clients', chefLabel: 'Mes clients', description: 'Coordonnées, allergies, préférences et liens de choix.', chefDescription: 'Coordonnées, allergies et notes cuisine de vos clients.', roles: ALL, module: 'clients', use: 'daily' }
        ]
    },
    {
        id: 'cuisine',
        title: 'Cuisine',
        items: [
            { href: '/admin/recettes', icon: Utensils, label: 'Menu & recettes', description: 'Les plats de la semaine, les recettes et la banque de recettes.', roles: OWNER, module: 'menu', use: 'daily' },
            { href: '/admin/courses', icon: ShoppingCart, label: 'Courses groupées', description: 'Une seule liste pour plusieurs clients, avec la part de chacun.', roles: ALL, module: 'menu', use: 'regular' }
        ]
    },
    {
        id: 'gestion',
        title: 'Gestion',
        items: [
            { href: '/admin/facturation', icon: Receipt, label: 'Facturation', description: 'Les séances à facturer, les factures en cours et l’export.', roles: OWNER, module: 'invoicing', use: 'regular' },
            { href: '/admin/disponibilites', icon: CalendarClock, label: 'Disponibilités', chefLabel: 'Mes disponibilités', description: 'Les jours de travail et absences de chacun, pour les réservations.', chefDescription: 'Vos jours de travail et vos absences.', roles: ALL, module: 'booking', use: 'regular' },
            { href: '/admin/equipe', icon: UserPlus, label: 'Équipe', description: 'Les accès de vos chefs et les clients de chacun.', roles: OWNER, module: 'team', use: 'occasional' }
        ]
    },
    {
        id: 'marketing',
        title: 'Marketing & outils',
        items: [
            { href: '/admin/menu-visuel?offset=1', icon: ImageIcon, label: 'Flyer Instagram', description: 'Le visuel du menu de la semaine, prêt à publier.', roles: OWNER, module: 'marketing', use: 'occasional' },
            { href: '/admin/carte-cadeau-manuel', icon: Gift, label: 'Cartes cadeaux', description: 'Créer une carte cadeau à la main.', roles: OWNER, module: 'gift_cards', use: 'occasional' },
            { href: '/welcome-villa', icon: BookHeart, label: 'Fiches guest book', description: 'Les fiches d’accueil pour les locations.', roles: OWNER, module: 'guest_books', use: 'occasional' },
            { href: '/admin/calculateur', icon: Calculator, label: 'Calculateur', description: 'Le prix d’une prestation et ce qu’elle rapporte.', roles: OWNER, module: 'tools', use: 'occasional' }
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

/** The 4 pages of the phone's bottom bar. */
export function bottomTabsFor(role: StaffRole): NavItem[] {
    const hrefs = role === 'owner'
        ? ['/admin/aujourd-hui', '/admin/semaine', '/admin/leads', '/admin/clients']
        : ['/admin/aujourd-hui', '/admin/semaine', '/admin/clients', '/admin/courses'];
    const items = navFor(role).flatMap(g => g.items);
    return hrefs.map(h => items.find(i => i.href === h)).filter((i): i is NavItem => Boolean(i));
}

/** Is this menu entry the page being shown (sub-pages count: /admin/cuisine/… → Planning)? */
export function isActive(href: string, pathname: string): boolean {
    const path = href.split('?')[0];
    if (path === '/admin') return pathname === '/admin';
    if (path === '/admin/semaine' && pathname.startsWith('/admin/cuisine')) return true;
    return pathname === path || pathname.startsWith(`${path}/`);
}
