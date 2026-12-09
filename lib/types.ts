export interface ShopifyImage {
  url: string
  altText: string | null
  width: number
  height: number
}

export interface MoneyV2 {
  amount: string
  currencyCode: string
}

export interface SellingPlan {
  id: string
  name: string
  priceAdjustments: {
    adjustmentValue: {
      adjustmentPercentage?: number
      price?: MoneyV2
    }
  }[]
}

export interface SellingPlanGroup {
  name: string
  sellingPlans: {
    nodes: SellingPlan[]
  }
}

export interface ProductVariant {
  id: string
  title: string
  availableForSale: boolean
  requiresShipping?: boolean
  price: MoneyV2
  compareAtPrice: MoneyV2 | null
  selectedOptions: { name: string; value: string }[]
  sellingPlanAllocations?: {
    nodes: {
      sellingPlan: { id: string; name: string; recurringDeliveries?: boolean; options?: { name: string; value: string }[] }
      priceAdjustments: { price: MoneyV2; compareAtPrice: MoneyV2 }[]
    }[]
  }
}

export interface Product {
  id: string
  title: string
  handle: string
  description: string
  images: { nodes: ShopifyImage[] }
  variants: { nodes: ProductVariant[] }
  sellingPlanGroups: { nodes: SellingPlanGroup[] }
}

// Lightweight shape for a collection grid card (merch). No variants/description needed up front —
// the detail page fetches the full Product via getProduct(handle).
export interface CollectionProduct {
  id: string
  title: string
  handle: string
  availableForSale: boolean
  productType?: string
  isGiftCard?: boolean
  tags?: string[]
  featuredImage: ShopifyImage | null
  priceRange: {
    minVariantPrice: MoneyV2
    maxVariantPrice: MoneyV2
  }
}

export interface CartLine {
  merchandiseId: string
  quantity: number
  sellingPlanId?: string
  attributes?: { key: string; value: string }[]
}

export interface CartLineNode {
  id: string
  quantity: number
  attributes?: { key: string; value: string }[]
  cost: { subtotalAmount: MoneyV2; totalAmount?: MoneyV2 }
  discountAllocations: { discountedAmount: MoneyV2; title?: string }[]
  merchandise: {
    id: string
    availableForSale?: boolean
    requiresShipping?: boolean
    title: string
    image: { url: string; altText: string | null } | null
    price: MoneyV2
    compareAtPrice?: MoneyV2 | null
    product: { id?: string; title: string; handle?: string; isGiftCard?: boolean; collections?: { nodes: { handle: string }[] } }
    selectedOptions: { name: string; value: string }[]
  }
  sellingPlanAllocation: { sellingPlan: { id: string; name: string }; priceAdjustments?: { price: MoneyV2 }[] } | null
}

export interface Cart {
  promotionError?: string
  id: string
  checkoutUrl: string
  totalQuantity: number
  attributes?: { key: string; value: string }[]
  discountCodes: { code: string; applicable: boolean }[]
  cost: { subtotalAmount: MoneyV2; totalAmount: MoneyV2 }
  lines: { nodes: CartLineNode[] }
}
