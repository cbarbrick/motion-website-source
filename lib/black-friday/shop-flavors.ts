export const SHOP_FLAVORS = [
  {
    label: "Blue Raspberry",
    theme: "blue",
    color: "#00befe",
    image: "/bluerasp-pouch-v3.png",
    description: "Bright berry. A little bite. Your everyday, with an edge.",
    note: "Bright / Berry / Bold",
  },
  {
    label: "Mint",
    theme: "mint",
    color: "#38e8a0",
    image: "/mint-pouch-v3.png",
    description:
      "Crisp from the first pouch. Cool to the finish. A classic in motion.",
    note: "Crisp / Cool / Clean",
  },
  {
    label: "Mango",
    theme: "mango",
    color: "#ff942f",
    image: "/mango-pouch-v3.png",
    description:
      "Bright mango. A tropical finish. A little escape, right in your pocket.",
    note: "Tropical / Juicy / Smooth",
  },
] as const;

export function shopFlavor(label: string) {
  return (
    SHOP_FLAVORS.find((flavor) => flavor.label === label) ?? SHOP_FLAVORS[0]
  );
}
