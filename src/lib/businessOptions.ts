/**
 * What this business does, chosen once (in ChefLoom: at onboarding, stored per business).
 * Not every private chef or batch cooker shops for their clients: without groceries there are no
 * receipts, no refunds, and « Après la séance » only makes the reheating guide.
 *
 * Here (Elisa): she does the groceries. NEXT_PUBLIC_GROCERIES=off turns it off (for a test).
 */
export const BUSINESS_OPTIONS = {
    groceries: process.env.NEXT_PUBLIC_GROCERIES !== 'off'
} as const;
