"use client";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { privatePath } from "@/lib/privacy";

// Retain the existing product/creator integrations while bringing their
// typography, controls and surfaces into the public site's visual system.
const legacyRoutes = ["/swag", "/news/", "/steve", "/c/", "/partners/apply"];
export default function StorefrontContent({ children }: { children: ReactNode }) {
  const path = usePathname();
  const legacy = legacyRoutes.some(route => path === route || (route.endsWith("/") ? path.startsWith(route) : path.startsWith(`${route}/`)));
  return <main id="main-content" data-clarity-mask={privatePath(path) ? "true" : undefined} className={legacy ? "mc-legacy-page" : undefined}>{children}</main>;
}
