/* Presentation-only enhancement for the existing BSS form 32671.
   Retains every original input, name, ID, upload handler and submit handler.
   No fetch, storage, credentials or submission code belongs in this file. */
(() => {
  function section(number, title, description) {
    const element = document.createElement("div");
    element.className = "bss-b2b-rf-field field-header";
    const heading = document.createElement("h3");
    const numeral = document.createElement("span");
    numeral.textContent = number;
    heading.append(numeral, document.createTextNode(title));
    const copy = document.createElement("p");
    copy.textContent = description;
    element.append(heading, copy);
    return element;
  }

  function enhance() {
    const root = document.querySelector('#bss-b2b-registration-form[form-id="32671"]');
    const form = root?.querySelector("#bss-b2b-register-form");
    const title = root?.querySelector(".bss-b2b-registration-form-title");
    const heading = title?.querySelector("h1");
    const content = root?.querySelector(".bss-b2b-registration-form-content");
    const submit = form?.querySelector(".bss-b2b-rf-submit-button");
    if (!form || !title || !heading || !content || !submit) return;
    if (form.dataset.motionStyled === "true") return;
    form.dataset.motionStyled = "true";
    root.classList.add("motion-wholesale");
    document.body.classList.add("motion-wholesale-theme");
    root.closest("#MainContent")?.classList.add("motion-wholesale-page");

    // The heading wrapper contains the app's status messages. Keep it and
    // those message nodes; add only our own presentation around the heading.
    if (!title.querySelector(".mw-eyebrow")) {
      const eyebrow = document.createElement("p");
      eyebrow.className = "mw-eyebrow";
      eyebrow.textContent = "MOTION / Retail partners";
      heading.before(eyebrow);
      heading.replaceChildren(
        document.createTextNode("Your shelves."),
        document.createElement("br"),
      );
      const accent = document.createElement("span");
      accent.textContent = "Our motion.";
      heading.append(accent);
      const intro = document.createElement("div");
      intro.className = "mw-intro-content";
      // Static brand copy only. Never interpolate customer or provider data.
      intro.innerHTML = `
        <p class="mw-intro">Bring something different to your customers. Start your wholesale application here.</p>
        <ol class="mw-steps">
          <li><b>01</b><div><strong>Make your introduction.</strong><p>Tell us about you and your business.</p></div></li>
          <li><b>02</b><div><strong>We’ll review the details.</strong><p>Our team confirms your account and terms.</p></div></li>
          <li><b>03</b><div><strong>Get MOTION on your shelves.</strong><p>Approved partners can sign in and order.</p></div></li>
        </ol>
        <p class="mw-signin">Already a partner? <a href="/account/login">Sign in</a></p>
        <a class="mw-help" href="mailto:info@motionbrand.com">Questions? Talk to our team</a>`;
      heading.after(intro);
    }

    if (!content.querySelector(".mw-form-heading")) {
      const formHeading = document.createElement("div");
      formHeading.className = "mw-form-heading";
      formHeading.innerHTML = '<h2>Wholesale application</h2><p>Fields marked <span class="required">*</span> are required.</p>';
      form.before(formHeading);
    }

    const originalHeaders = Array.from(form.querySelectorAll(":scope > .field-header"));
    const business = originalHeaders.find(element => element.textContent.trim() === "Business details");
    const billing = originalHeaders.find(element => element.textContent.trim() === "Billing");
    if (business) business.replaceChildren(...section("02", "Your business", "A few details to help us review your business.").childNodes);
    if (billing) billing.replaceChildren(...section("03", "Billing address", "Use the address registered to your business.").childNodes);
    form.prepend(section("01", "Your account", "The person we should contact about your application."));

    const fullWidthIds = ["text-field-0a31429fe46f5", "text-field-05a551bebb243", "address-field"];
    fullWidthIds.forEach(id => form.querySelector(`[id="${id}"]`)?.closest(".bss-b2b-rf-field")?.classList.add("mw-full"));

    // Move the original document elements, not clones, to keep BSS bindings.
    const documents = Array.from(form.querySelectorAll(":scope > .field-file"));
    if (documents.length) {
      submit.before(section("04", "Business documents", "Have these documents ready for your application."));
      documents.forEach(element => submit.before(element));
    }

    const labels = {
      "text-field-0a31429fe46f5": "Who helped you get started? (optional)",
      "text-field-05a551bebb243": "Employer identification number (EIN)",
    };
    Object.entries(labels).forEach(([id, text]) => {
      const label = form.querySelector(`label[for="${id}"]`);
      if (!label) return;
      // Keep the app's required marker and its original input untouched.
      const marker = label.querySelector(".required");
      label.replaceChildren(document.createTextNode(text));
      if (marker) label.append(marker);
    });

    const autocomplete = {
      first_name: "given-name", last_name: "family-name", email: "email",
      password: "new-password", "company-field": "organization",
      "phone-field": "tel-national", "address-field": "street-address",
      "city-field": "address-level2", "country-name": "country-name",
      "state-field": "address-level1", "zip-field": "postal-code",
    };
    Object.entries(autocomplete).forEach(([id, value]) => {
      form.querySelector(`[id="${id}"]`)?.setAttribute("autocomplete", value);
    });
    form.querySelector("#phone-field")?.setAttribute("inputmode", "tel");
    form.querySelector("#text-field-05a551bebb243")?.setAttribute("inputmode", "numeric");
    form.querySelector('label[for="country-field"]')?.setAttribute("for", "country-name");

    // Make the app's original eye controls keyboard-accessible without
    // replacing their click handlers or changing password behavior.
    form.querySelectorAll(".show-password, .hide-password").forEach(control => {
      control.setAttribute("role", "button");
      control.setAttribute("tabindex", "0");
      control.setAttribute("aria-label", control.classList.contains("show-password") ? "Show password" : "Hide password");
      control.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          control.click();
        }
      });
    });
    const submitInput = submit.querySelector('input[type="submit"]');
    if (submitInput) submitInput.value = "Submit application";
    const note = document.createElement("p");
    note.className = "mw-submit-note";
    note.textContent = "Applications are reviewed before wholesale access is approved. Your account details and documents are handled through our wholesale portal.";
    submit.append(note);
  }

  enhance();
  // BSS renders asynchronously and may replace its form after a response.
  // Observe only insertions; styling changes do not trigger an observer loop.
  const target = document.querySelector("#MainContent");
  if (target) new MutationObserver(enhance).observe(target, { childList: true, subtree: true });
})();
