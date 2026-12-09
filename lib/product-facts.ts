/** Listed amounts come from the supplied finished-product label. The two
 * botanical caffeine sources are separate ingredients with one combined total. */
type ProductFact = {
  name: string;
  amount?: string;
  unit?: string;
  purpose?: string;
  detail: string;
};

export const CAFFEINE_PER_POUCH_MG = 40;
export const CAFFEINE_SOURCE_NOTE = "Guarana seed extract and green coffee bean extract provide 40 mg of natural caffeine per pouch combined.";

export const productFacts: ProductFact[] = [
  {
    name: "Guarana seed extract",
    purpose: "Natural caffeine",
    detail: "A source of natural caffeine from guarana seeds. " + CAFFEINE_SOURCE_NOTE,
  },
  {
    name: "Green coffee bean extract",
    purpose: "Natural caffeine",
    detail: "A source of natural caffeine from green coffee beans. " + CAFFEINE_SOURCE_NOTE,
  },
  {
    name: "Alpha-GPC",
    amount: "100",
    unit: "mg",
    detail: "Alpha-GPC, as listed on the Supplement Facts panel.",
  },
  {
    name: "L-Theanine",
    amount: "100",
    unit: "mg",
    detail: "L-Theanine, as listed on the Supplement Facts panel.",
  },
  {
    name: "Citicoline",
    amount: "100",
    unit: "mg",
    detail: "Listed as CDP-Choline on the label.",
  },
  {
    name: "Ginseng",
    amount: "50",
    unit: "mg",
    detail: "Panax ginseng extract.",
  },
  {
    name: "Rhodiola Rosea",
    amount: "50",
    unit: "mg",
    detail: "Rhodiola rosea extract.",
  },
  {
    name: "Active Vitamin B12",
    amount: "200",
    unit: "mcg",
    detail: "As methylcobalamin. 8,333% Daily Value.",
  },
];

export const ACTIVE_INGREDIENT_COUNT = productFacts.length;
