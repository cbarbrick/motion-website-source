import { hasConsent, privatePath } from "./privacy";
import type { Cart } from "./types";

export interface CommerceItem {
  item_id: string;
  item_name: string;
  item_variant?: string;
  item_category?: string;
  price: number;
  quantity: number;
}

/** Browsing events only. Completed purchase revenue must come from Shopify. */
export function trackCommerce(event: "add_to_cart" | "begin_checkout", input: {
  currency: string; value: number; items: CommerceItem[];
}) {
  try {
    if (typeof window === "undefined" || !hasConsent("analytics") || privatePath(window.location.pathname)) return;
    const gtag = (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag;
    gtag?.("event", event, input);
  } catch { /* Consent checks or blocked analytics must never break checkout. */ }
}

export function trackCheckout(cart: Cart) {
  trackCommerce("begin_checkout", {
    currency: cart.cost.totalAmount.currencyCode,
    value: Number(cart.cost.totalAmount.amount),
    items: cart.lines.nodes.map(line => ({
      item_id: line.merchandise.id,
      item_name: line.merchandise.product.title,
      item_variant: line.merchandise.title,
      price: Number(line.cost.subtotalAmount.amount) / Math.max(1, line.quantity),
      quantity: line.quantity,
    })),
  });
}
