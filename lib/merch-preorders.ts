import type { ShopifyImage } from './types'
import { hasConfirmedPreorderPrice } from './merch-preorder-pricing'

export interface MerchPreorder {
  handle: string
  title: string
  category: 'Headwear' | 'Accessories' | 'Apparel'
  color: string
  description: string
  details: string[]
  images: ShopifyImage[]
}

function cleanPhoto(file: string, altText: string): ShopifyImage {
  return { url: `/merch-images/preorders/clean/${file}.png`, width: 1254, height: 1254, altText }
}

// Artwork and product copy for the preorder designs. Checkout resolves real Shopify products
// with the same handle; pricing/import defaults live in merch-preorder-pricing.ts.
// Main images show one centered product on white; alternate views are gallery-only.
// Replaced originals and small blurry insets are excluded from the galleries.
// Every main, rear and side view is a separate white-background image.
export const MERCH_PREORDERS: MerchPreorder[] = [
  {
    handle: 'preorder-crossbody-pouch', title: 'MOTION Crossbody Pouch', category: 'Accessories', color: 'Black / Blue',
    description: 'Carry your focus. A compact crossbody design with a dedicated can pocket and signature MOTION details.',
    details: ['Round front pocket for your MOTION can', 'Adjustable crossbody strap', 'Zipped main compartment', 'Black finish with blue logo accents'],
    images: [
      cleanPhoto('crossbody-pouch', 'Crossbody pouch product view on white'),
    ],
  },
  {
    handle: 'preorder-washed-black-cap', title: 'MOTION Washed Cap', category: 'Headwear', color: 'Washed Black / Blue',
    description: 'A washed-black cap with tonal MOTION lettering and a bright blue slash detail.',
    details: ['Curved brim', 'Tonal embroidered wordmark', 'Blue slash accents', 'Adjustable back strap'],
    images: [
      cleanPhoto('washed-black-cap', 'Washed-black cap front three-quarter view on white'),
      cleanPhoto('washed-black-cap-back-plain-buckle-angle-matched', 'Washed-black cap adjustable back with plain metal buckle on white'),
    ],
  },
  {
    handle: 'preorder-forest-camo-trucker', title: 'MOTION Forest Camo Trucker', category: 'Headwear', color: 'Cream / Forest Camo',
    description: 'Cream up front, forest green in back. A camo brim and bold MOTION BRAND lettering finish the look.',
    details: ['Forest-green mesh back', 'Camouflage brim', 'Raised forest-green MOTION BRAND lettering', 'Snapback closure'],
    images: [
      cleanPhoto('forest-camo-trucker-no-cord', 'Forest camo trucker front without a brim cord on white'),
      cleanPhoto('forest-camo-trucker-back-no-cord', 'Forest-green mesh back with cream MOTION slashes and snapback closure on white'),
    ],
  },
  {
    handle: 'preorder-black-knit-beanie', title: 'MOTION Ribbed Beanie', category: 'Headwear', color: 'Black',
    description: 'An everyday black beanie with a folded cuff and a clean MOTION logo patch.',
    details: ['Ribbed knit design', 'Folded cuff', 'Black-and-white MOTION patch'],
    images: [cleanPhoto('black-knit-beanie', 'Black ribbed MOTION beanie with logo patch on white')],
  },
  {
    handle: 'preorder-pink-camo-cap', title: 'MOTION Pink Camo Cap', category: 'Headwear', color: 'Cream / Pink Camo',
    description: 'Cream twill panels, a muted pink woodland camo brim, and raised black MOTION BRAND embroidery.',
    details: ['Muted pink woodland camouflage brim', 'Solid cream twill panels', 'Raised black MOTION BRAND front lettering', 'Black embroidered MOTION slashes on the back', 'Adjustable cream snapback closure'],
    images: [
      cleanPhoto('pink-camo-cap-real-hat', 'Cream cap with black MOTION BRAND embroidery and muted pink woodland camo brim on white'),
      cleanPhoto('pink-camo-cap-back-real-hat', 'Cream cap rear with black MOTION slashes, camo top button and cream snapback on white'),
    ],
  },
  {
    handle: 'preorder-black-pink-camo-cap', title: 'MOTION Black & Pink Camo Cap', category: 'Headwear', color: 'Black / Pink Camo',
    description: 'A black cap with a pink woodland camo brim and raised light-pink MOTION BRAND embroidery.',
    details: ['Raised light-pink MOTION BRAND lettering', 'Light-pink MOTION slashes embroidered on the back', 'Pink woodland camouflage brim', 'Solid black fabric panels and pink top button', 'Adjustable black snapback, one size'],
    images: [
      cleanPhoto('black-pink-camo-cap-angle-matched', 'Black MOTION cap with light-pink embroidery and pink camouflage brim on white'),
      cleanPhoto('black-pink-camo-cap-back-pink-slashes', 'Black cap rear with light-pink embroidered MOTION slashes and black snapback closure on white'),
    ],
  },
  {
    handle: 'preorder-red-white-blue-trucker', title: 'MOTION Red, White & Blue Trucker', category: 'Headwear', color: 'Red / White / Blue',
    description: 'A red brim, white front, and blue mesh back with unmistakable MOTION BRAND lettering.',
    details: ['Blue mesh back', 'Red brim and rope detail', 'Black front lettering', 'Blue snapback closure'],
    images: [
      cleanPhoto('red-white-blue-trucker', 'Red, white and blue MOTION trucker front view on white'),
      cleanPhoto('red-white-blue-trucker-back-long-white-slashes', 'Red, white and blue trucker rear with white embroidered MOTION slashes on white'),
    ],
  },
  {
    handle: 'preorder-black-blue-performance-cap', title: 'MOTION Racing Cap', category: 'Headwear', color: 'Black / Cream / Blue',
    description: 'A black cap with cream panels, blue piping, and a bold MOTION BRAND front patch.',
    details: ['Blue piping and patch border', 'Cream side-panel accents', 'Side slash detail', 'Always Forward back lettering'],
    images: [
      cleanPhoto('black-blue-performance-cap', 'Black MOTION racing cap front view on white'),
      cleanPhoto('black-blue-performance-cap-back-angle-matched', 'Racing cap rear with Always Forward lettering on white'),
    ],
  },
  {
    handle: 'preorder-cream-corduroy-cap', title: 'MOTION Corduroy Cap', category: 'Headwear', color: 'Cream / Black / Blue',
    description: 'Cream corduroy, a black brim, and a pop of blue. A textured take on MOTION BRAND headwear.',
    details: ['Corduroy texture', 'Black brim', 'Blue rope detail', 'Bold MOTION BRAND lettering'],
    images: [
      cleanPhoto('cream-corduroy-cap', 'Cream corduroy MOTION cap front view on white'),
      cleanPhoto('cream-corduroy-cap-back-angle-matched', 'Cream corduroy cap rear view on white'),
    ],
  },
  {
    handle: 'preorder-black-outline-cap', title: 'MOTION Outline Cap', category: 'Headwear', color: 'Charcoal / Black',
    description: 'An understated charcoal cap with outlined MOTION lettering and a contrast-trimmed black brim.',
    details: ['Outlined MOTION wordmark', 'Contrast brim trim', 'Side slash detail', 'Adjustable back strap'],
    images: [
      cleanPhoto('black-outline-cap', 'Charcoal MOTION outline cap front view on white'),
      cleanPhoto('black-outline-cap-back-angle-matched', 'Outline cap rear and adjustable strap on white'),
    ],
  },
  {
    handle: 'preorder-blue-black-trucker', title: 'MOTION Blue & Black Trucker', category: 'Headwear', color: 'Blue / Black',
    description: 'Bright blue up front, black mesh in back. Bold MOTION BRAND lettering brings the signature color to everyday headwear.',
    details: ['Blue front panels', 'Black MOTION BRAND lettering', 'Black curved brim and mesh back', 'Slash detail on the back'],
    images: [
      cleanPhoto('blue-black-trucker', 'Blue and black MOTION trucker front view on white'),
      cleanPhoto('blue-black-trucker-back-angle-matched', 'Black mesh and rear slash detail on white'),
    ],
  },
  {
    handle: 'preorder-motion-is-for-lovers-trucker', title: 'MOTION Is for Lovers Trucker', category: 'Headwear', color: 'Cream / Black / Burgundy',
    description: 'A cream-and-black trucker with burgundy script, a heart detail, and a little love for the movement.',
    details: ['Motion Is for Lovers front lettering', 'Burgundy script and heart accents', 'Black mesh back', 'Black curved brim'],
    images: [
      cleanPhoto('motion-is-for-lovers-trucker', 'Motion Is for Lovers trucker front view on white'),
      cleanPhoto('motion-is-for-lovers-trucker-back-angle-matched', 'Rear mesh and burgundy heart detail on white'),
    ],
  },
  {
    handle: 'preorder-motion-over-emotion-trucker', title: 'MOTION Over Emotion Trucker', category: 'Headwear', color: 'Navy / Cream',
    description: 'Navy and cream, with collegiate-style MOTION OVER EMOTION lettering and a broken-heart side detail.',
    details: ['Cream front lettering', 'Cream brim and rope detail', 'Navy mesh back', 'Broken-heart side accent'],
    images: [
      cleanPhoto('motion-over-emotion-trucker', 'Navy and cream Motion Over Emotion trucker front view on white'),
      cleanPhoto('motion-over-emotion-trucker-back-angle-matched', 'Motion Over Emotion rear lettering on white'),
    ],
  },
  {
    handle: 'preorder-put-it-in-motion-trucker', title: 'Put That Shit in MOTION Trucker', category: 'Headwear', color: 'Cream / Black / Blue',
    description: 'Make a statement. Cream front panels, black mesh, and expressive MOTION lettering with blue accents.',
    details: ['Put That Shit in MOTION front lettering', 'Blue accent embroidery', 'Black curved brim', 'In Motion rear lettering'],
    images: [
      cleanPhoto('put-it-in-motion-trucker-no-arrow', 'Put That Shit in MOTION trucker front view on white'),
      cleanPhoto('put-it-in-motion-trucker-back-angle-matched', 'Black mesh and In Motion rear lettering on white'),
    ],
  },
  {
    handle: 'preorder-motion-mafia-trucker', title: 'MOTION Mafia Trucker', category: 'Headwear', color: 'Cream / Black / Blue',
    description: 'MOTION MAFIA up front. Always Forward in back. A cream-and-black trucker finished with signature blue details.',
    details: ['MOTION MAFIA front patch', 'Blue rope and side slashes', 'Black mesh back', 'Always Forward rear lettering'],
    images: [
      cleanPhoto('motion-mafia-trucker', 'MOTION Mafia trucker front view on white'),
      cleanPhoto('motion-mafia-trucker-back-angle-matched', 'MOTION Mafia trucker rear and snapback closure on white'),
    ],
  },
  {
    handle: 'preorder-denim-brand-trucker', title: 'MOTION Denim Trucker', category: 'Headwear', color: 'Light Denim / Navy / Cream',
    description: 'A light-denim look with raised cream MOTION BRAND lettering, a navy brim, and a matching mesh back.',
    details: ['Light-blue front panels', 'Raised cream lettering with navy outline', 'Cream rope detail', 'Navy mesh and snapback closure'],
    images: [
      cleanPhoto('denim-brand-trucker', 'MOTION denim trucker front view on white'),
      cleanPhoto('denim-brand-trucker-back-angle-matched', 'Denim trucker rear logo and snapback closure on white'),
    ],
  },
  {
    handle: 'preorder-royal-blue-brand-trucker', title: 'MOTION Royal Blue Trucker', category: 'Headwear', color: 'Cream / Royal Blue / Black',
    description: 'Cream front panels meet bold royal-blue MOTION BRAND lettering and a matching brim. Black mesh completes the look.',
    details: ['Royal-blue front lettering and brim', 'Matching blue rope detail', 'Black mesh back', 'MOTION BRAND rear tag'],
    images: [
      cleanPhoto('royal-blue-brand-trucker', 'Cream and royal-blue MOTION trucker front view on white'),
      cleanPhoto('royal-blue-brand-trucker-back', 'Royal-blue trucker rear mesh and snapback detail on white'),
    ],
  },
  {
    handle: 'preorder-black-hooded-jacket', title: 'MOTION Blackout Hooded Jacket', category: 'Apparel', color: 'Black',
    description: 'Clean lines and tonal MOTION details. A full-zip hooded jacket with a low-key look from front to back.',
    details: ['Full front zip and drawcord hood', 'Tonal MOTION chest logo', 'Always Forward sleeve detail', 'Zipped pockets and adjustable hem'],
    images: [
      cleanPhoto('black-hooded-jacket', 'Blackout hooded jacket front on white'),
      cleanPhoto('black-hooded-jacket-back', 'Blackout hooded jacket back on white'),
    ],
  },
  {
    handle: 'preorder-washed-charcoal-zip-hoodie', title: 'MOTION Washed Zip Hoodie', category: 'Apparel', color: 'Washed Charcoal',
    description: 'A washed-charcoal zip hoodie with a tonal chest logo, front pockets, and Always Forward lettering across the back.',
    details: ['Full-zip front', 'Drawcord hood', 'Tonal chest logo and cuff patch', 'Always Forward back lettering'],
    images: [
      cleanPhoto('washed-charcoal-zip-hoodie', 'Washed-charcoal MOTION zip hoodie front on white'),
      cleanPhoto('washed-charcoal-zip-hoodie-back', 'Washed-charcoal MOTION zip hoodie back on white'),
    ],
  },
  {
    handle: 'preorder-always-forward-shield-hoodie', title: 'MOTION Always Forward Shield Hoodie', category: 'Apparel', color: 'Black / Blue / White',
    description: 'A black pullover hoodie with a blue-and-white chest logo and a bold Always Forward shield across the back.',
    details: ['Drawcord hood and front pouch pocket', 'Blue-and-white MOTION chest graphic', 'Always Forward shield back graphic', 'Blue slash cuff detail'],
    images: [
      cleanPhoto('always-forward-shield-hoodie', 'Always Forward shield hoodie front on white'),
      cleanPhoto('always-forward-shield-hoodie-back', 'Always Forward shield hoodie back on white'),
    ],
  },
  {
    handle: 'preorder-black-blue-signature-hoodie', title: 'MOTION Signature Hoodie', category: 'Apparel', color: 'Black / Blue',
    description: 'Tonal slashes on the chest. A bold MOTION wordmark with blue accents across the back. A clean black pullover with signature details.',
    details: ['Tonal slash chest detail', 'Black-and-blue MOTION back logo', 'Drawcord hood and front pouch pocket', 'Woven MOTION tag near the hem'],
    images: [
      cleanPhoto('black-blue-signature-hoodie', 'MOTION signature hoodie front on white'),
      cleanPhoto('black-blue-signature-hoodie-back', 'MOTION signature hoodie back on white'),
    ],
  },
  {
    handle: 'preorder-white-shield-hoodie', title: 'MOTION White Shield Hoodie', category: 'Apparel', color: 'Black / White',
    description: 'A black pullover with a white dripping MOTION chest graphic and an oversized white shield design across the back.',
    details: ['White MOTION chest graphic', 'White shield and slash back graphic', 'Drawcord hood and front pouch pocket', 'White slash cuff detail'],
    images: [
      cleanPhoto('white-shield-hoodie', 'White shield MOTION hoodie front on white'),
      cleanPhoto('white-shield-hoodie-back', 'White shield MOTION hoodie back on white'),
    ],
  },
  {
    handle: 'preorder-black-blue-tracksuit', title: 'MOTION Blue Trim Tracksuit', category: 'Apparel', color: 'Black / Blue',
    description: 'A matching black zip jacket and joggers with blue piping, logo accents, and coordinated details from top to bottom.',
    details: ['Matching full-zip jacket and joggers design', 'Blue piping along the shoulders, sleeves, and legs', 'Zipped pockets and blue-accented pulls', 'Drawcord waistband and cuffed hems', 'Footwear pictured is for styling only'],
    images: [
      cleanPhoto('black-blue-tracksuit', 'Blue trim MOTION tracksuit front view on white'),
      cleanPhoto('black-blue-tracksuit-back', 'Blue trim tracksuit rear view on white'),
    ],
  },
  {
    handle: 'preorder-black-blue-quarter-zip', title: 'MOTION Signature Quarter-Zip', category: 'Apparel', color: 'Black / Blue',
    description: 'A black quarter-zip with a clean stand collar, tonal MOTION lettering, and signature blue accents on the chest and zipper.',
    details: ['Quarter-zip neckline', 'Stand collar', 'Tonal MOTION logo with blue slashes', 'Blue zipper accent', 'Plain black back'],
    images: [
      cleanPhoto('black-blue-quarter-zip', 'MOTION signature quarter-zip front on white'),
      cleanPhoto('black-blue-quarter-zip-back', 'MOTION signature quarter-zip back on white'),
    ],
  },
  {
    handle: 'preorder-washed-vertical-logo-joggers', title: 'MOTION Vertical Logo Joggers', category: 'Apparel', color: 'Washed Charcoal / Blue',
    description: 'Washed-charcoal joggers with a vertical MOTION logo, blue-tipped drawcords, and gathered ankle cuffs.',
    details: ['Washed-charcoal finish', 'Vertical MOTION leg logo', 'Drawcord waistband with blue tips', 'Side pockets and gathered cuffs'],
    images: [cleanPhoto('washed-vertical-logo-joggers', 'Washed-charcoal vertical logo MOTION joggers on white')],
  },
  {
    handle: 'preorder-black-golf-pants', title: 'MOTION Golf Pants', category: 'Apparel', color: 'Black / Blue',
    description: 'Black golf pants with a tailored look, zip pockets, and a round side pocket designed around your MOTION can.',
    details: ['Button waist with belt loops', 'Front and back zip pockets', 'Round side pocket design', 'MOTION and Always Forward side lettering', 'Footwear pictured is for styling only'],
    images: [
      cleanPhoto('black-golf-pants', 'MOTION golf pants front view on white'),
      cleanPhoto('black-golf-pants-back', 'MOTION golf pants rear view on white'),
      cleanPhoto('black-golf-pants-side', 'MOTION golf pants side view and round pocket on white'),
    ],
  },
  {
    handle: 'preorder-washed-charcoal-shorts', title: 'MOTION Washed Shorts', category: 'Apparel', color: 'Washed Charcoal / Black',
    description: 'Washed-charcoal shorts with a tonal MOTION logo, side pockets, and a drawcord waist.',
    details: ['Washed-charcoal finish', 'Black MOTION logo', 'Drawcord waistband', 'Side pockets'],
    images: [cleanPhoto('washed-charcoal-shorts', 'Washed-charcoal MOTION shorts front on white')],
  },
  {
    handle: 'preorder-washed-blue-logo-joggers', title: 'MOTION Blue Logo Joggers', category: 'Apparel', color: 'Washed Charcoal / Blue',
    description: 'Washed-charcoal joggers with a black MOTION wordmark and bright blue slashes. Finished with a drawcord waist and gathered cuffs.',
    details: ['Black MOTION logo with blue slashes', 'Drawcord waistband', 'Side pockets and rear patch pocket', 'Gathered ankle cuffs'],
    images: [
      cleanPhoto('washed-blue-logo-joggers', 'Washed-charcoal blue logo joggers front on white'),
      cleanPhoto('washed-blue-logo-joggers-back', 'Blue logo joggers back with patch pocket on white'),
      cleanPhoto('washed-blue-logo-joggers-side', 'Blue logo joggers side on white'),
    ],
  },
  {
    handle: 'preorder-always-forward-blue-shield-tee', title: 'MOTION Always Forward Shield Tee', category: 'Apparel', color: 'Black / Blue / White',
    description: 'A black tee with a white-and-blue MOTION chest graphic and an oversized Always Forward shield across the back.',
    details: ['Crew neckline and short sleeves', 'White MOTION chest graphic with blue slashes', 'Blue-and-white Always Forward shield on the back', 'Dripping paint-style graphic details'],
    images: [
      cleanPhoto('always-forward-blue-shield-tee', 'Always Forward shield tee front on white'),
      cleanPhoto('always-forward-blue-shield-tee-back', 'Blue Always Forward shield tee back on white'),
    ],
  },
  {
    handle: 'preorder-blackout-always-forward-tee', title: 'MOTION Blackout Always Forward Tee', category: 'Apparel', color: 'Black / Tonal Black',
    description: 'Always Forward across the chest. MOTION across the back. A black tee with tonal graphics and a subtle slash sleeve detail.',
    details: ['Tonal Always Forward chest lettering', 'Tonal MOTION back logo', 'Crew neckline and short sleeves', 'Slash label at the sleeve hem'],
    images: [
      cleanPhoto('blackout-always-forward-tee', 'Blackout Always Forward tee front on white'),
      cleanPhoto('blackout-always-forward-tee-back', 'Blackout MOTION tee back on white'),
    ],
  },
  {
    handle: 'preorder-blackout-polo', title: 'MOTION Blackout Polo', category: 'Apparel', color: 'Black / Tonal Black',
    description: 'A black collared polo with tonal MOTION chest lettering and an Always Forward sleeve detail.',
    details: ['Button placket and fold-over collar', 'Tonal MOTION chest logo', 'Always Forward sleeve lettering', 'Plain black back'],
    images: [
      cleanPhoto('blackout-polo', 'Blackout MOTION polo front on white'),
      cleanPhoto('blackout-polo-back', 'Blackout MOTION polo back on white'),
    ],
  },
  {
    handle: 'preorder-blackout-long-sleeve', title: 'MOTION Blackout Long Sleeve', category: 'Apparel', color: 'Black / Tonal Black',
    description: 'A black long-sleeve crewneck with quiet MOTION branding, slash details, and Always Forward lettering along the forearm.',
    details: ['Crew neckline and long sleeves', 'Tonal MOTION chest logo', 'Slash detail on the upper sleeve', 'Always Forward forearm lettering', 'Subtle vertical accents on the back'],
    images: [
      cleanPhoto('blackout-long-sleeve', 'Blackout MOTION long-sleeve front on white'),
      cleanPhoto('blackout-long-sleeve-back', 'Blackout MOTION long-sleeve back on white'),
    ],
  },
  {
    handle: 'preorder-heritage-duffel', title: 'MOTION Heritage Duffel', category: 'Accessories', color: 'Black / Blue / Off-White',
    description: 'A barrel-shaped black duffel with an oversized distressed MOTION wordmark, blue zipper pulls, and Always Forward lettering.',
    details: ['Twin carry handles', 'Zipped main compartment and side pocket', 'Distressed MOTION wordmark with blue slashes', 'Always Forward lettering along the base'],
    images: [
      cleanPhoto('heritage-duffel', 'MOTION heritage duffel three-quarter view on white'),
    ],
  },
  {
    handle: 'preorder-washed-charcoal-tee', title: 'MOTION Washed Charcoal Tee', category: 'Apparel', color: 'Washed Charcoal / Black',
    description: 'A washed-charcoal tee with tonal black MOTION branding, a slash sleeve label, and a clean back.',
    details: ['Washed-charcoal finish', 'Tonal MOTION chest logo', 'Crew neckline and short sleeves', 'Black slash sleeve label'],
    images: [
      cleanPhoto('washed-charcoal-tee', 'Washed-charcoal MOTION tee front on white'),
      cleanPhoto('washed-charcoal-tee-back', 'Washed-charcoal MOTION tee back on white'),
    ],
  },
  {
    handle: 'preorder-white-shield-tee', title: 'MOTION White Shield Tee', category: 'Apparel', color: 'Black / White',
    description: 'A black tee with a white dripping MOTION chest graphic and a large white shield across the back.',
    details: ['Crew neckline and short sleeves', 'White MOTION chest graphic', 'Oversized white MOTION shield on the back', 'Distressed slash and paint-drip details'],
    images: [
      cleanPhoto('white-shield-tee', 'White shield MOTION tee front on white'),
      cleanPhoto('white-shield-tee-back', 'White shield MOTION tee back on white'),
    ],
  },
  {
    handle: 'preorder-number-three-jersey', title: 'MOTION Number 3 Jersey', category: 'Apparel', color: 'Black / Blue / White',
    description: 'A black mesh jersey with distressed MOTION graphics, blue-and-white trim, and a bold number 3 beneath Always Forward on the back.',
    details: ['Sleeveless mesh design', 'Blue-and-white neckline and armhole trim', 'MOTION front graphic with blue slashes', 'Always Forward and number 3 back graphics', 'Woven MOTION label near the hem'],
    images: [
      cleanPhoto('number-three-jersey', 'MOTION number 3 jersey front on white'),
      cleanPhoto('number-three-jersey-back', 'MOTION jersey Always Forward and number 3 back on white'),
    ],
  },
  {
    handle: 'preorder-contrast-collar-polo', title: 'MOTION Contrast Collar Polo', category: 'Apparel', color: 'Black / Gray / Blue',
    description: 'A black polo finished with a gray contrast collar, white sleeve edging, and signature blue MOTION accents.',
    details: ['Gray contrast collar and button placket', 'Tonal MOTION chest logo with blue slashes', 'Blue slash sleeve detail', 'White sleeve edging', 'Blue inset at the side hem'],
    images: [
      cleanPhoto('contrast-collar-polo', 'MOTION contrast collar polo front on white'),
      cleanPhoto('contrast-collar-polo-back', 'MOTION contrast collar polo back on white'),
    ],
  },
  {
    handle: 'preorder-travel-duffel', title: 'MOTION Travel Duffel', category: 'Accessories', color: 'Black / Blue',
    description: 'A black travel duffel with blue-accented zipper pulls, a shoulder strap, and compartments for organizing your gear.',
    details: ['Twin carry handles and shoulder strap', 'Separate shoe compartment', 'Interior organization pockets', 'Luggage-handle sleeve with zip pocket', 'Gray MOTION wordmark with blue slashes', 'Contents and surrounding luggage pictured are for styling only'],
    images: [
      cleanPhoto('travel-duffel', 'MOTION travel duffel with shoulder strap on white'),
    ],
  },
]

export function getMerchPreorder(handle: string): MerchPreorder | undefined {
  return MERCH_PREORDERS.find(product => product.handle === handle)
}

export function isHiddenMerchPreorder(handle: string): boolean {
  const product = getMerchPreorder(handle)
  return Boolean(product && !hasConfirmedPreorderPrice(product))
}

// Preserve draft artwork, but display only designs cleared for publication.
export const AVAILABLE_MERCH_PREORDERS = MERCH_PREORDERS.filter(product => !isHiddenMerchPreorder(product.handle))
