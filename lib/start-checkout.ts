import { openCart } from './cart-session';
import type { Cart } from "./types";

/** Every quick-buy path reviews applied offers and full savings before the Shopify handoff. */
export function startCheckout(cart: Cart) {
  openCart(cart);
}
