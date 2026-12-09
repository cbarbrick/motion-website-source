import { SUPPORT_INLINE_ORDERS_ENABLED } from '@/lib/support-links'

export type SupportTopic = 'tracking' | 'payments' | 'entries' | 'subscriptions' | 'contact'

// Owner-approved approach: editable preset replies, with no AI service or key.
export const SUPPORT_REPLIES = {
  welcome: 'Hi! I can help you track an order, check giveaway entries, manage or cancel a subscription, or contact the MOTION team. Choose a topic or type what you need below.',
  tracking: SUPPORT_INLINE_ORDERS_ENABLED
    ? 'Load your recent orders below. Verify the email you used at checkout to see your order status and any carrier tracking links. For older orders, you can open your Shopify account.'
    : 'Open your MOTION account below to view your orders and carrier tracking. Sign in with the email you used at checkout, then select an order.',
  payments: (SUPPORT_INLINE_ORDERS_ENABLED
    ? 'Load your recent orders below and verify your checkout email to see recorded payments and refunds. For full receipts or older orders, open your Shopify account.'
    : 'Open your MOTION account below to view your orders, payments and receipts. Sign in with the email you used at checkout, then select an order.')
    + ' Giveaway entries can include free or bonus entries, so an entry count does not tell us how much you spent.',
  entries: 'Verify your giveaway email below to see your Urus giveaway entries and estimated chance of winning. The estimate uses all entries currently recorded in this ViralSweep giveaway; final odds can change as more entries are added.',
  subscriptions: 'Use the secure subscription portal below to manage or cancel your subscription. Verify your checkout email with a one-time code, then choose the subscription you want to change. Nothing is cancelled in this chat.',
  unknown: 'I have preset help for tracking orders, giveaway entries, subscriptions, and contacting the team. Please choose a topic below. For anything else, select Contact the team.',
} as const

export function findSupportTopic(input: string): SupportTopic | null {
  const text = input.normalize('NFKC').toLowerCase().replace(/[\s\p{P}]+/gu, ' ').trim()
    .replace(/\b(?:entires|enteries|entrys|entris|entiries)\b/g, 'entries')
    .replace(/\b(?:trakcing|traking|trackign)\b/g, 'tracking')
    .replace(/\b(?:subcriptions?|suscriptions?|subscribtions?)\b/g, 'subscription')
  if (!text) return null

  // A request for a person takes priority even when it also mentions an order or entries.
  if (/\b(human|person|agent|representative|support|contact|team)\b/.test(text)
    || /\b(?:customer|coustomer|cust?omer) service\b/.test(text)
    || /\b(?:live chat|customer care|help desk)\b/.test(text) || text === 'email'
    || /\b(?:speak|talk) (?:to|with) (?:a |an )?someone\b/.test(text)) return 'contact'
  // Requests that require a person must not be presented as tracking or handled automatically.
  if (/\b(refunds?|returns?|exchanges?|damaged|broken)\b/.test(text)
    || /\b(?:change|update|wrong|incorrect) (?:my |the )?(?:address|order|email)\b/.test(text)
    || /\b(?:missing|wrong) (?:item|items|product|products)\b/.test(text)
    || /\b(?:cancel|cancellation of) (?:my |the |an? |this )?order\b/.test(text)) return 'contact'
  // The billing provider verifies ownership and confirms changes, never this chat.
  if (/\bsubscriptions?\b/.test(text)
    || /\b(?:manage|pause|stop|skip|cancel|reschedule) (?:my |the |a )?(?:next |upcoming )?(?:renewal|delivery|box)\b/.test(text)) return 'subscriptions'
  // A bare "unsubscribe" may mean marketing emails; don't assume it cancels billing.
  if (/\b(cancel|cancellations?|unsubscribe)\b/.test(text)) return 'contact'
  // Money questions stay with the order record, including "entry costs".
  if (/\b(paid|payments?|receipts?|invoices?|charges?|charged|billing|spent|spend)\b/.test(text)
    || /\b(?:entry|entries|order|purchase) (?:costs?|amounts?|prices?)\b/.test(text)
    || /\b(?:costs?|prices?) (?:of |for )?(?:my |the )?(?:entry|entries|orders?)\b/.test(text)) return 'payments'
  if (/\b(entry|entries|giveaway|urus|odds)\b/.test(text) || /^(?:percentage|percent)$/.test(text)
    || /\b(?:my|winning) chances?\b/.test(text)
    || /\b(?:chance|chances|percentage|percent) (?:of |to )?win(?:ning)?\b/.test(text)) return 'entries'
  if (/\bhow much (?:did|have|do|does|was|were)\b/.test(text)) return 'payments'
  if (/\b(track|tracking|order|orders|delivery|shipment|shipping|package|parcel)\b/.test(text)) return 'tracking'
  return null
}
