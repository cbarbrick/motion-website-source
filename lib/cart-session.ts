import type { Cart } from "./types";
import { isProtectionLine } from './shipping-protection';
import { isBrendanPage, isBrendanCart } from './referral-code';

const sessionCarts = new Map<string, { id: string; count: number }>();
function storagePrefix() { return isBrendanPage() ? 'motion_brendan_cart_v2' : 'motion_cart'; }
export function readCartCount(): number {
  const prefix = storagePrefix();
  try { return sessionCarts.get(prefix)?.count ?? (Number(localStorage.getItem(`${prefix}_count`)) || 0); }
  catch { return sessionCarts.get(prefix)?.count ?? 0; }
}

/** Storage can be blocked in private browsing. It must never block checkout. */
export function readCartId(): string | null {
  const prefix = storagePrefix();
  try { return sessionCarts.get(prefix)?.id ?? localStorage.getItem(`${prefix}_id`); }
  catch { return sessionCarts.get(prefix)?.id ?? null; }
}

export function rememberCart(cart: Pick<Cart, "id" | "totalQuantity"> & Partial<Pick<Cart, "lines" | "attributes">>) {
  const prefix = cart.attributes ? (isBrendanCart(cart.attributes) ? 'motion_brendan_cart_v2' : 'motion_cart') : storagePrefix();
  const itemCount = cart.lines ? cart.lines.nodes.filter(line => !isProtectionLine(line)).reduce((sum, line) => sum + line.quantity, 0) : cart.totalQuantity;
  sessionCarts.set(prefix, { id: cart.id, count: itemCount });
  try {
    localStorage.setItem(`${prefix}_id`, cart.id);
    localStorage.setItem(`${prefix}_count`, String(itemCount));
  } catch { /* The current cart still has a usable checkout URL. */ }
  window.dispatchEvent(new Event("motion:cart-updated"));
}

export function forgetCart() {
  const prefix = storagePrefix();
  sessionCarts.delete(prefix);
  try { localStorage.removeItem(`${prefix}_id`); localStorage.setItem(`${prefix}_count`, "0"); } catch { /* In-memory cart cleared. */ }
  window.dispatchEvent(new Event("motion:cart-updated"));
}

/** Hand the returned cart straight to the drawer, including when storage is blocked. */
export function openCart(cart: Cart) {
  rememberCart(cart);
  if (isBrendanCart(cart.attributes) !== isBrendanPage()) return;
  window.dispatchEvent(new CustomEvent("motion:cart-open", { detail: cart }));
}
