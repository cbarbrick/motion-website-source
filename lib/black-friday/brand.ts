// Official artwork supplied by MOTION. Bounds exclude transparent padding only.
export const MOTION_LOGO = {
  src: "/black-friday/motion-logo-official.png",
  width: 3600,
  height: 965,
  bounds: { x: 256, y: 175, width: 3142, height: 615 },
} as const;

/** Clean rear-label artwork shared by the fallback and interactive renderer. */
export const CAN_BACK_ARTWORK = "/black-friday/campaign/can-textures/back-motion-blue-v4.webp";

/** Use the same artwork for the initial image and the interactive can. */
export function canFrontArtwork(theme: string) {
  if (theme === "mint" || theme === "mango") return `/black-friday/campaign/can-textures/${theme}-front.webp`;
  return "/black-friday/campaign/can-textures/blue-front.webp";
}
