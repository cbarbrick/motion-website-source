export const SHOP_SELECTION_FLAVORS = ['Blue Raspberry', 'Mint', 'Mango'] as const;
export const SHOP_SELECTION_PACKS = [1, 3, 5, 10, 20] as const;
export type ShopPlan = 'sub' | 'once';
export type ShopSelection = {
  initialFlavor?: string;
  initialPlan: ShopPlan;
  initialPack: number;
  initialSelectionError?: string;
};
type Params = Record<string, string | string[] | undefined>;

// Query strings can select approved options, never Shopify IDs or eligibility.
export function parseShopSelection(params: Params): ShopSelection {
  const existing = params.customer === 'existing';
  const initialFlavor = typeof params.flavor === 'string' && SHOP_SELECTION_FLAVORS.some(f => f === params.flavor) ? params.flavor : undefined;
  const purchase = params.purchase;
  const pack = params.pack;
  const initialPack = typeof pack === 'string' && SHOP_SELECTION_PACKS.some(n => String(n) === pack) ? Number(pack) : 5;
  const initialPlan: ShopPlan = purchase === 'one-time' || (existing && purchase === undefined) ? 'once' : 'sub';
  const invalid = (params.flavor !== undefined && !initialFlavor)
    || (purchase !== undefined && purchase !== 'one-time' && purchase !== 'subscription')
    || (pack !== undefined && (typeof pack !== 'string' || !SHOP_SELECTION_PACKS.some(n => String(n) === pack)))
    || (initialPlan === 'sub' && initialPack === 1);
  return {
    initialFlavor, initialPack, initialPlan: invalid ? 'once' : initialPlan,
    ...(invalid ? { initialSelectionError: 'This link has an unavailable purchase combination. Choose a flavor, box size and purchase option below.' } : {}),
  };
}

export function emptyShopBox(): Record<string, number> {
  return { 'Blue Raspberry': 0, Mint: 0, Mango: 0 };
}

// Keep the chosen flavors when resizing a mixed box, with an exact integer total.
export function resizeShopBox(box: Record<string, number>, count: number): Record<string, number> {
  const next = emptyShopBox();
  const chosen = SHOP_SELECTION_FLAVORS.filter(f => box[f] > 0);
  const total = chosen.reduce((sum, f) => sum + box[f], 0);
  if (!total) return next;
  const fractions = chosen.map(flavor => {
    const exact = box[flavor] / total * count;
    next[flavor] = Math.floor(exact);
    return { flavor, remainder: exact - next[flavor] };
  }).sort((a, b) => b.remainder - a.remainder);
  const remaining = count - Object.values(next).reduce((sum, n) => sum + n, 0);
  for (let i = 0; i < remaining; i++) next[fractions[i].flavor]++;
  return next;
}

export function validSavedShopSelection(value: unknown): value is { pack: number; plan: ShopPlan; flavor: string; box: Record<string, number> } {
  if (!value || typeof value !== 'object') return false;
  const v = value as { pack: number; plan: ShopPlan; flavor: string; box: Record<string, number> };
  if (!SHOP_SELECTION_PACKS.some(n => n === v.pack) || !['sub', 'once'].includes(v.plan)
    || (v.plan === 'sub' && v.pack === 1) || !SHOP_SELECTION_FLAVORS.some(f => f === v.flavor) || !v.box) return false;
  return SHOP_SELECTION_FLAVORS.every(f => Number.isSafeInteger(v.box[f]) && v.box[f] >= 0)
    && Object.values(v.box).reduce((sum, n) => sum + n, 0) <= 2_147_483_647;
}
