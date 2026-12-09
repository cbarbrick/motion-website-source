"use client";
import { useState } from 'react';
import BuildABox from '@/components/BuildABox';
import type { ProductVariant } from '@/lib/types';
import ShopPreview from './ShopPreview';
import PurchaseControls from './PurchaseControls';
import type { ShopSelection } from '@/lib/shop-selection';
import KlaviyoViewedProduct from '@/components/KlaviyoViewedProduct';
import { shopFlavor } from '@/lib/black-friday/shop-flavors';
export default function BoxBuilder({ existing, initialFlavor, initialPlan, initialPack = 5, initialSelectionError, now, variants }: Partial<ShopSelection> & { existing: boolean; now: number; variants?: ProductVariant[] }) {
 const [flavor, setFlavor] = useState(initialFlavor ?? 'Mint');
 return <ShopPreview flavor={flavor}>
  <BuildABox variants={variants} initialFlavor={initialFlavor} initialNow={now} initialPack={initialPack} initialPlan={initialPlan ?? (existing ? 'once' : 'sub')} initialSelectionError={initialSelectionError} rememberSelection initialMix={!initialFlavor} presentation="shop" onFlavorChange={setFlavor}
   renderControls={props => <>
    {props.selectionReady && props.boxReady && <KlaviyoViewedProduct
     name={props.mixed ? 'MOTION Mixed Box' : `MOTION ${props.flavor}`}
     id={props.mixed ? 'gid://shopify/Product/7582527914055' : variants?.find(v => v.title.toLowerCase() === `${props.flavor} - 1 Can`.toLowerCase())?.id}
     price={props.total} url="/shop"
     image={`/black-friday/campaign/shop-cans/${shopFlavor(props.flavor).theme}-transparent-2026-11-06.png`} />}
    <PurchaseControls {...props} existing={existing} onViewFlavor={setFlavor} />
   </>} />
 </ShopPreview>;
}
