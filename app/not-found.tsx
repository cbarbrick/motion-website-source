import { PageButton, PageHero } from "@/components/PageKit";
import s from "@/components/PageKit.module.css";
export const metadata = { title: "Page Not Found | MOTION" };
export default function NotFound() {
  return <div className={s.page}><PageHero eyebrow="404 / A little off track" title={<>Let’s keep<br /><span>you moving.</span></>} description="We couldn’t find that page. Find your flavor, get an answer, or head back home."><PageButton href="/shop">Shop the flavors</PageButton><PageButton href="/support" secondary>Get support</PageButton><PageButton href="/" secondary>Back home</PageButton></PageHero></div>;
}
