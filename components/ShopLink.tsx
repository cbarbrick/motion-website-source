import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./ShopLink.module.css";

/** Every pouch shopping entry point leads to the full shop page. */
export default function ShopLink({
  initialFlavor, className, children,
}: { initialFlavor?: string; className?: string; children?: ReactNode }) {
  const href = initialFlavor ? { pathname: "/shop", query: { flavor: initialFlavor } } : "/shop";
  return <Link href={href} className={className ?? styles.heroButton}>
    {children ?? "GET SOME MOTION"}
  </Link>;
}
