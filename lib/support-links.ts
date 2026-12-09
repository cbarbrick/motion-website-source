// The existing Shopify customer-account destination in app/account and next.config.
// Shopify authenticates the customer before showing order history and tracking.
export const MOTION_ACCOUNT_URL = 'https://shopify.com/62024319047/account'

// Enable only after the production order reader has been connected and verified.
// The Shopify account remains the working default when that connection is absent.
export const SUPPORT_INLINE_ORDERS_ENABLED = process.env.NEXT_PUBLIC_SUPPORT_INLINE_ORDERS === 'true'

// Verified Recharge passwordless portal on MOTION's Shopify checkout domain.
// Keep this fixed: never append emails, support sessions, or return URLs.
// Recharge authenticates the subscriber and performs any subscription changes.
export const MOTION_SUBSCRIPTION_URL = 'https://shop.motionpouches.com/tools/recurring/login'
