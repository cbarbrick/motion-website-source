import type { Metadata } from "next";
import { redirect } from "next/navigation";
import WholesaleApplicationPreview from "@/components/WholesaleApplicationPreview";

export const metadata: Metadata = {
  title: "Wholesale Application Preview | MOTION",
  robots: { index: false, follow: false },
};

export default function WholesaleApplicationPage() {
  // Never replace the working Shopify application with an unconnected form
  // in a production build. The design is installed on Shopify separately.
  if (process.env.NODE_ENV === "production") {
    redirect("https://shop.motionpouches.com/pages/wholesale-signup-form");
  }
  return <WholesaleApplicationPreview />;
}
