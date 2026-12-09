import MotionLogo from "./MotionLogo";
import Link from "next/link";
import { CookieSettingsButton } from "./PrivacyControls";
export default function Footer() {
  return (
    <footer className="mc-footer">
      <div className="mc-footer-top">
        <div className="mc-footer-brand">
          <Link href="/" aria-label="MOTION home">
            <MotionLogo width={155} />
          </Link>
          <p>always forward.</p>
        </div>
        <div className="mc-footer-column">
          <h3>MAKE YOUR MOVE</h3>
          <Link href="/shop">Shop the flavors</Link>
          <Link href="/#hero-title">View current offers</Link>
          <Link href="/swag">MOTION swag</Link>
          <Link href="/capsules">Performance capsules</Link>
          <Link href="/science">What’s inside</Link>
        </div>
        <div className="mc-footer-column">
          <h3>GOOD COMPANY</h3>
          <Link href="/athletes">Meet our athletes</Link>
          <Link href="/affiliates">Become an affiliate</Link>
          <Link href="/partners">Affiliate dashboard</Link>
          <Link href="/wholesale">Stock MOTION</Link>
          <Link href="/stores">Find MOTION</Link>
          <Link href="/support">Customer support</Link>
          <Link href="/news">News &amp; guides</Link>
        </div>
        <div className="mc-footer-column">
          <h3>STAY IN MOTION</h3>
          <a
            href="https://www.instagram.com/motionpouches/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Instagram
          </a>
          <a href="/account">
            My account
          </a>
          <a href="/account">Manage or cancel subscription</a>
          <Link href="/faq">Good to know</Link>
        </div>
      </div>
      <div className="mc-footer-bottom">
        <span>© 2026 MOTION. All rights reserved.</span>
        <div>
          <a href="/privacy-policy">
            Privacy
          </a>
          <a href="/terms-and-conditions">
            Terms
          </a>
          <a href="https://shop.motionpouches.com/policies/shipping-policy">
            Shipping
          </a>
          <a href="https://shop.motionpouches.com/policies/refund-policy">
            Returns
          </a>
          <CookieSettingsButton />
          <CookieSettingsButton label="Do not sell or share my personal information" />
        </div>
      </div>
      <p className="mc-footer-legal">
        These product statements have not been evaluated by the Food and Drug Administration.
        This product is not intended to diagnose, treat, cure, or prevent any
        disease. Contains caffeine.
      </p>
    </footer>
  );
}
