/**
 * ♥ dishes a client loves, kept by dish name so the heart follows the dish when it comes back.
 * Pure helper, safe in the browser: same key as the reheating notes (lower case, no accents).
 */
export const heartKey = (name: string) =>
    name.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');

/** One past week of the client's own choices, shown in « Mes plats ». */
export interface PastWeekChoice {
    weekStart: string;
    weekLabel: string; // « Semaine du 8 au 14 décembre »
    dishes: string[];
}
