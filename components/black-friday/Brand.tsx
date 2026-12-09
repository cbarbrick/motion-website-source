import { MOTION_LOGO } from '@/lib/black-friday/brand';
export function Logo() {
  return <span className="bf-logo-crop"><img src={MOTION_LOGO.src} alt="MOTION" width="3600" height="965" /></span>;
}
export function Slashes({ className = '' }: { className?: string }) {
  return <span className={`bf-slashes ${className}`} aria-hidden="true"><i /><i /><i /></span>;
}
export function Arrow({ diagonal = false }: { diagonal?: boolean }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={diagonal ? 'bf-arrow bf-diagonal' : 'bf-arrow'}><path d="M4 12h15M12 5l7 7-7 7" stroke="currentColor" strokeWidth="1.7" /></svg>;
}
export function SlashedPrice({ amount, className = "", label = "One-time price" }: { amount: string; className?: string; label?: string }) {
  return <del className={`bf-slashed-price ${className}`}><span className="sr-only">{label} </span>{amount}<svg viewBox="0 0 240 80" preserveAspectRatio="none" aria-hidden="true"><path d="M2 70L233 7 19 43 229 24" /></svg></del>;
}
