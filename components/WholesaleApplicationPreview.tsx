"use client";

import { useState } from "react";
import "../public/wholesale/motion-wholesale.css";

// Visual review only. The production form and its account/document submission
// remain in BSS on Shopify. Do not add an API call or browser storage here.
export default function WholesaleApplicationPreview() {
  const [notice, setNotice] = useState(false);
  return <div className="motion-wholesale-page">
    <p className="mw-preview-note">Local design preview. Account creation, document uploads, and application submission are disabled.</p>
    <div id="bss-b2b-registration-form" className="motion-wholesale">
      <div className="bss-b2b-registration-form-title">
        <p className="mw-eyebrow">MOTION / Retail partners</p>
        <h1>Your shelves.<br /><span>Our motion.</span></h1>
        <p className="mw-intro">Bring something different to your customers. Start your wholesale application here.</p>
        <ol className="mw-steps">
          <li><b>01</b><div><strong>Make your introduction.</strong><p>Tell us about you and your business.</p></div></li>
          <li><b>02</b><div><strong>We’ll review the details.</strong><p>Our team confirms your account and terms.</p></div></li>
          <li><b>03</b><div><strong>Get MOTION on your shelves.</strong><p>Approved partners can sign in and order.</p></div></li>
        </ol>
        <p className="mw-signin">Already a partner? <a href="https://shop.motionpouches.com/account/login">Sign in</a></p>
        <a className="mw-help" href="mailto:info@motionbrand.com">Questions? Talk to our team</a>
      </div>
      <div className="bss-b2b-registration-form-content">
        <div className="mw-form-heading"><h2>Wholesale application</h2><p>Fields marked <span className="required">*</span> are required.</p></div>
        <form id="bss-b2b-register-form" onSubmit={event => event.preventDefault()} autoComplete="off">
          <Section number="01" title="Your account" description="The person we should contact about your application." />
          <Field id="first_name" label="First name" required autoComplete="given-name" />
          <Field id="last_name" label="Last name" autoComplete="family-name" />
          <Field id="email" label="Email address" type="email" required autoComplete="email" />
          <Field id="password" label="Password" type="password" required disabled placeholder="Disabled in preview" />
          <Field id="text-field-0a31429fe46f5" label="Who helped you get started? (optional)" full placeholder="MOTION team member or referral" />

          <Section number="02" title="Your business" description="A few details to help us review your business." />
          <Field id="company-field" label="Company name" required autoComplete="organization" />
          <Field id="phone-field" label="Phone number" type="tel" required autoComplete="tel" placeholder="Include country code" />
          <Field id="text-field-05a551bebb243" label="Employer identification number (EIN)" required disabled placeholder="Disabled in preview" full />

          <Section number="03" title="Billing address" description="Use the address registered to your business." />
          <Field id="address-field" label="Street address" required autoComplete="street-address" full />
          <Field id="city-field" label="City" required autoComplete="address-level2" />
          <Field id="state-field" label="State / province" autoComplete="address-level1" />
          <Field id="country-name" label="Country" required autoComplete="country-name" />
          <Field id="zip-field" label="ZIP / postal code" required autoComplete="postal-code" />

          <Section number="04" title="Business documents" description="Have these documents ready for your application." />
          <Field id="file-field-0d2c59a39117f" label="Business license" type="file" required disabled full />
          <Field id="file-field-efb60fbc3c622" label="Sales certificate (if required by your state)" type="file" disabled full />
          <Field id="file-field-f9749c87ee196" label="Driver’s license / state-issued ID" type="file" required disabled full />
          <div className="bss-b2b-rf-submit-button">
            <button type="button" aria-disabled="true" onClick={() => setNotice(true)}>Submit application</button>
            <p className="mw-submit-note">Applications are reviewed before wholesale access is approved. Your account details and documents are handled through our wholesale portal.</p>
            {notice && <p className="mw-preview-status" role="status">This is a local design preview. Nothing has been submitted or saved.</p>}
          </div>
        </form>
      </div>
    </div>
  </div>;
}

function Section({ number, title, description }: { number: string; title: string; description: string }) {
  return <div className="bss-b2b-rf-field field-header"><h3><span>{number}</span>{title}</h3><p>{description}</p></div>;
}

function Field({ id, label, required, full, type = "text", autoComplete, placeholder, disabled }: {
  id: string; label: string; required?: boolean; full?: boolean; type?: string;
  autoComplete?: string; placeholder?: string; disabled?: boolean;
}) {
  return <div className={`bss-b2b-rf-field field-${type}${full ? " mw-full" : ""}`}>
    <label className="label-field" htmlFor={id}>{label}{required && <span className="required" aria-label="required">*</span>}</label>
    <input id={id} name={id} type={type} required={required} autoComplete={autoComplete} placeholder={placeholder} disabled={disabled} />
    <span className="bss-message" />
  </div>;
}
