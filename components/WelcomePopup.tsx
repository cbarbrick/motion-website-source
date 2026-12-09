"use client";
import { useEffect, useRef, useState } from "react";
import { giveawayOn, SUBSCRIPTION_ENTRIES_PER_DOLLAR } from "@/lib/campaign";
import { klIdentify } from "@/lib/klaviyo";
import FormHoneypot from "./FormHoneypot";
const KEY = "motion_urus_welcome_v1";
export default function WelcomePopup() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(1);
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const previousFocus = useRef<HTMLElement | null>(null);
  const previousOverflow = useRef("");
  useEffect(() => {
    const element = dialog.current;
    const show = () => {
      if (!giveawayOn() || document.querySelector("dialog[open]")) return;
      previousFocus.current = document.activeElement as HTMLElement;
      previousOverflow.current = document.body.style.overflow;
      dialog.current?.showModal();
      document.body.style.overflow = "hidden";
      try {
        localStorage.setItem(KEY, "1");
      } catch {
        /* storage unavailable */
      }
    };
    // Open only when requested, so shopping stays the primary action.
    window.addEventListener("motion:welcome-open", show);
    return () => {
      window.removeEventListener("motion:welcome-open", show);
      if (element?.open)
        document.body.style.overflow = previousOverflow.current;
    };
  }, []);
  const close = () => dialog.current?.close();
  const onClose = () => {
    document.body.style.overflow = previousOverflow.current;
    previousFocus.current?.focus();
  };
  async function subscribe(withPhone: boolean) {
    if (busy) return;
    setError("");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    const digits = phone.replace(/\D/g, "");
    if (
      withPhone &&
      !(
        digits.length === 10 ||
        (digits.length === 11 && digits.startsWith("1"))
      )
    ) {
      setError("Please enter a valid US phone number.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/giveaway/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(), emailConsent: true, smsConsent: withPhone, company, source: "Giveaway updates",
          ...(withPhone
            ? { phone: digits.length === 10 ? `+1${digits}` : `+${digits}` }
            : {}),
        }),
      });
      const result = await res.json();
      if (!res.ok || !result.ok || result.skipped)
        throw new Error(
          "Signup is unavailable right now. Please try again later, or view how to enter below.",
        );
      // Email signup is separate from browsing consent. The shared helper only
      // identifies the browser when optional marketing tracking is allowed.
      if (!company) klIdentify({ email: email.trim().toLowerCase() });
      try {
        localStorage.setItem("motion_email_captured", "1");
      } catch {
        /* storage unavailable */
      }
      window.dispatchEvent(new Event("motion:email-captured"));
      setStep(withPhone ? 3 : 2);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to sign up. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="wl-dialog"
      aria-labelledby="welcome-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="wl-card">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          className="wl-bg"
          src="/images/giveaway/urus-cutout.png"
          alt=""
          aria-hidden="true"
        />
        <button
          className="wl-x"
          aria-label="Close giveaway popup"
          onClick={close}
        >
          ×
        </button>
        <div className="wl-step on">
          <div className="wl-eye">MOTION × STEVEWILLDOIT</div>
          <h2 id="welcome-title" className="wl-big">
            {step === 1 ? (
              <>
                win the
                <br />
                <span className="c">urus.</span>
              </>
            ) : step === 2 ? (
              <>
                want the
                <br />
                <span className="c">inside track?</span>
              </>
            ) : (
              <>
                you’re in
                <br />
                <span className="c">the loop.</span>
              </>
            )}
          </h2>
          <p className="wl-sub">
            {step === 1
              ? "A custom $240,000 Lamborghini Urus. One winner. Get giveaway updates and everything you need to enter."
              : step === 2
                ? "Your email signup is received. Add your number for optional giveaway texts, or skip this step."
                : "Watch your inbox for giveaway updates. Your next move? Complete the official entry steps."}
          </p>
          {step === 1 && (
            <p className="wl-bonus-note">
              {SUBSCRIPTION_ENTRIES_PER_DOLLAR} entries per $1 of eligible pouch subscription spend. Once subscribed, capsules and merch also earn {SUBSCRIPTION_ENTRIES_PER_DOLLAR} entries per whole $1, including one-time purchases.
            </p>
          )}
          {step < 3 && (
            <form
              className="wl-form"
              onSubmit={(e) => {
                e.preventDefault();
                void subscribe(step === 2);
              }}
            >
              <label className="sr-only" htmlFor="welcome-input">
                {step === 1 ? "Email address" : "US phone number"}
              </label>
              <input
                id="welcome-input"
                className="wl-input"
                type={step === 1 ? "email" : "tel"}
                placeholder={
                  step === 1 ? "Your email address" : "(555) 555-5555"
                }
                autoComplete={step === 1 ? "email" : "tel"}
                value={step === 1 ? email : phone}
                onChange={(e) => {
                  if (step === 1) setEmail(e.target.value);
                  else setPhone(e.target.value);
                  setError("");
                }}
                required
                maxLength={step === 1 ? 254 : 20}
                aria-describedby={error ? "welcome-error" : undefined}
              />
              <p className="wl-err" id="welcome-error" role="alert">
                {error}
              </p>
              <button className="wl-btn" disabled={busy}>
                {busy
                  ? "Submitting…"
                  : step === 1
                    ? "keep me in the loop"
                    : "send me updates"}
              </button>
              <FormHoneypot value={company} onChange={setCompany} />
            </form>
          )}
          {step === 2 && (
            <button
              className="wl-skip"
              onClick={() => {
                setError("");
                setStep(3);
              }}
            >
              Skip for now
            </button>
          )}
          <a className="wl-alt" href="/win" onClick={close}>
            See how to enter the giveaway
          </a>
          {step === 1 && (
            <button className="wl-skip" onClick={close}>
              I’ll keep exploring
            </button>
          )}
          <p className="wl-fine">
            {step === 1
              ? "By signing up, you agree to receive marketing emails. Unsubscribe anytime. Email signup alone is not a giveaway entry."
              : step === 2
                ? "By submitting your number you agree to recurring automated marketing texts. Consent is optional. Message and data rates may apply. Reply STOP to opt out."
                : "No purchase necessary. Eligibility and entry requirements apply. See Official Rules."}
          </p>
        </div>
      </div>
    </dialog>
  );
}
