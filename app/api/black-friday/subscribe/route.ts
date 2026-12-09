import { klaviyoServerSubscribe } from '@/lib/klaviyo-server';
import { FormError, formResponse, readForm, validEmail } from '@/lib/form-security';
import { limitSignupForm } from '@/lib/signup-rate-limit';

export async function POST(req: Request) {
  try {
    const body = await readForm(req, 2048);
    if (body.company) return Response.json({ ok: true });
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!validEmail(email)) throw new FormError('Enter a valid email address.');
    if (body.emailConsent !== true) throw new FormError('Please confirm that you want email updates.');
    const phone = typeof body.phone === 'string' ? body.phone.trim() : undefined;
    if (body.smsConsent === true && (!phone || !/^\+1\d{10}$/.test(phone))) throw new FormError('Enter a valid US mobile number.');
    if (phone && body.smsConsent !== true) throw new FormError('Please confirm optional text updates.');
    await limitSignupForm(req, email);
    const listId = process.env.NEXT_PUBLIC_KLAVIYO_LIST_ID?.trim();
    if (!listId) throw new FormError('Signup is temporarily unavailable. Please try again later.', 503);
    // Klaviyo retains channel consent. The source records the displayed consent
    // version, server receipt time and self-selected segment without extra PII.
    const source = `BF2026 bf-v1 ${new Date().toISOString()} ${body.existing === true ? 'existing' : 'new'} email${phone ? '+sms' : ''}`;
    const result = await klaviyoServerSubscribe({ email, ...(phone ? { phone } : {}), listId, source });
    if (!result.ok) throw new FormError('Signup is unavailable right now. Please try again later.', 503);
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return formResponse(error); }
}
