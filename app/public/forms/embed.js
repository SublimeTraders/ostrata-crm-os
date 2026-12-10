(function () {
  "use strict";

  var HONEYPOT = "_ostrata_hp";

  function scriptOrigin() {
    var script =
      document.currentScript ||
      document.querySelector('script[src*="forms/embed.js"]');
    if (script && script.src) {
      try {
        return new URL(script.src).origin;
      } catch {
        return window.location.origin;
      }
    }
    return window.location.origin;
  }

  var API_ORIGIN = scriptOrigin();

  var EMBED_COPY = {
    en: {
      selectPlaceholder: "Select…",
      submit: "Submit",
      thankYou: "Thank you!",
      submissionFailed: "Submission failed.",
      submissionFailedRetry: "Submission failed. Please try again.",
      duplicateEmail:
        "This email address is already on file. You can only submit one request per email address.",
      missingFormId: "Missing data-form-id.",
      loadingForm: "Loading form…",
      formUnavailable: "Form not available.",
    },
    fr: {
      selectPlaceholder: "Sélectionner…",
      submit: "Envoyer",
      thankYou: "Merci !",
      submissionFailed: "Échec de l'envoi.",
      submissionFailedRetry: "Échec de l'envoi. Veuillez réessayer.",
      duplicateEmail:
        "Cette adresse e-mail est déjà enregistrée. Vous ne pouvez soumettre qu'une seule demande par adresse e-mail.",
      missingFormId: "Attribut data-form-id manquant.",
      loadingForm: "Chargement du formulaire…",
      formUnavailable: "Formulaire indisponible.",
    },
  };

  function resolveEmbedLocale(value) {
    return value === "fr" ? "fr" : "en";
  }

  function embedCopy(locale) {
    return EMBED_COPY[resolveEmbedLocale(locale)];
  }

  function injectStyles() {
    if (document.getElementById("ostrata-form-styles")) {
      return;
    }

    var style = document.createElement("style");
    style.id = "ostrata-form-styles";
    /*
      All visual tokens are CSS custom properties on .ostrata-form.
      Override any of these on your container to restyle without touching classes:

        .ostrata-form-frame {
          --of-font:        your-font, sans-serif;
          --of-color:       #111827;
          --of-color-muted: #6b7280;
          --of-bg:          #ffffff;
          --of-border:      #d1d5db;
          --of-radius:      0.5rem;
          --of-gap:         1rem;
          --of-btn-bg:      #111827;
          --of-btn-color:   #ffffff;
          --of-btn-radius:  0.5rem;
          --of-error:       #b91c1c;
          --of-success:     #047857;
        }
    */
    style.textContent =
      ".ostrata-form{" +
        "--of-font:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;" +
        "--of-color:#111827;" +
        "--of-color-muted:#6b7280;" +
        "--of-bg:#ffffff;" +
        "--of-border:#d1d5db;" +
        "--of-radius:0.5rem;" +
        "--of-gap:1rem;" +
        "--of-btn-bg:#111827;" +
        "--of-btn-color:#ffffff;" +
        "--of-btn-radius:0.5rem;" +
        "--of-error:#b91c1c;" +
        "--of-success:#047857;" +
        "font-family:var(--of-font);color:var(--of-color);line-height:1.5}" +
      ".ostrata-form *{box-sizing:border-box}" +
      ".ostrata-form-header{margin:0 0 1rem;font-size:0.95rem;color:var(--of-color-muted);white-space:pre-wrap}" +
      ".ostrata-form-grid{display:grid;grid-template-columns:1fr;gap:var(--of-gap)}" +
      "@media(min-width:640px){.ostrata-form-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}" +
      ".ostrata-form-field{display:flex;flex-direction:column;gap:0.35rem}" +
      ".ostrata-form-field.full{grid-column:1/-1}" +
      ".ostrata-form-field.half{grid-column:span 1}" +
      ".ostrata-form-label{font-size:0.875rem;font-weight:600;color:var(--of-color)}" +
      ".ostrata-form-help{font-size:0.75rem;color:var(--of-color-muted)}" +
      ".ostrata-form-input,.ostrata-form-select,.ostrata-form-textarea{width:100%;padding:0.625rem 0.75rem;border:1px solid var(--of-border);border-radius:var(--of-radius);background:var(--of-bg);color:var(--of-color);font:inherit}" +
      ".ostrata-form-input:focus,.ostrata-form-select:focus,.ostrata-form-textarea:focus{outline:2px solid var(--of-btn-bg);outline-offset:1px}" +
      ".ostrata-form-textarea{min-height:6rem;resize:vertical}" +
      ".ostrata-form-actions{display:flex;justify-content:flex-end;margin-top:1.25rem}" +
      ".ostrata-form-submit{padding:0.625rem 1.25rem;border:none;border-radius:var(--of-btn-radius);background:var(--of-btn-bg);color:var(--of-btn-color);font:inherit;font-weight:600;cursor:pointer;transition:opacity .15s}" +
      ".ostrata-form-submit:hover:not(:disabled){opacity:0.85}" +
      ".ostrata-form-submit:disabled{opacity:0.5;cursor:not-allowed}" +
      ".ostrata-form-message{margin-top:0.75rem;font-size:0.875rem}" +
      ".ostrata-form-message.error{color:var(--of-error)}" +
      ".ostrata-form-message.success{color:var(--of-success)}" +
      ".ostrata-form-hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}";
    document.head.appendChild(style);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function fieldInput(field, locale) {
    var copy = embedCopy(locale);
    var type = field.type || "text_short";

    if (type === "text_long") {
      return el("textarea", "ostrata-form-textarea");
    }

    if (type === "select") {
      var select = el("select", "ostrata-form-select");
      var empty = el("option", "", copy.selectPlaceholder);
      empty.value = "";
      select.appendChild(empty);
      (field.selectOptions || []).forEach(function (option) {
        var opt = el("option", "", option.label);
        opt.value = option.apiName;
        select.appendChild(opt);
      });
      return select;
    }

    if (type === "checkbox") {
      var checkbox = el("input", "ostrata-form-input");
      checkbox.type = "checkbox";
      return checkbox;
    }

    if (type === "country") {
      var country = el("input", "ostrata-form-input");
      country.type = "text";
      country.setAttribute("autocomplete", "country-name");
      return country;
    }

    var input = el("input", "ostrata-form-input");
    if (type === "email") input.type = "email";
    else if (type === "phone") input.type = "tel";
    else if (type === "url") input.type = "url";
    else if (type === "number" || type === "percent" || type === "currency") input.type = "number";
    else if (type === "date") input.type = "date";
    else if (type === "datetime") input.type = "datetime-local";
    else input.type = "text";
    return input;
  }

  function applyDefaultValue(control, field) {
    if (!field.defaultValue) {
      return;
    }

    if (field.type === "checkbox") {
      var checked = String(field.defaultValue).toLowerCase();
      control.checked =
        checked === "true" || checked === "1" || checked === "yes";
      return;
    }

    control.value = field.defaultValue;
  }

  function applyFieldValue(control, field, value) {
    if (value == null || value === "") {
      return;
    }

    if (field.type === "checkbox") {
      var checked = String(value).toLowerCase();
      control.checked =
        checked === "true" || checked === "1" || checked === "yes";
      return;
    }

    control.value = value;
  }

  function readFieldValue(control, field) {
    if (field.type === "checkbox") {
      return control.checked ? "true" : "false";
    }
    return control.value || "";
  }

  function publicSubmitErrorMessage(error, locale) {
    var copy = embedCopy(locale);
    if (
      error &&
      (/already uses this email/i.test(error) ||
        /already exists in your workspace/i.test(error) ||
        /already on file/i.test(error))
    ) {
      return copy.duplicateEmail;
    }
    return error || copy.submissionFailed;
  }

  function renderForm(container, config, options) {
    options = options || {};
    var locale = resolveEmbedLocale(
      options.locale || container.getAttribute("data-locale"),
    );
    var copy = embedCopy(locale);
    container.innerHTML = "";

    var extraClass = options.extraClass || container.getAttribute("data-form-class") || "";
    var root = el("div", "ostrata-form" + (extraClass ? " " + extraClass : ""));
    injectStyles(document.head);

    if (config.headerHtml) {
      var header = el("p", "ostrata-form-header", config.headerHtml);
      root.appendChild(header);
    }

    var form = el("form", "ostrata-form-grid");
    form.setAttribute("novalidate", "novalidate");

    var honeypotWrap = el("div", "ostrata-form-hp");
    var honeypot = el("input");
    honeypot.type = "hidden";
    honeypot.name = HONEYPOT;
    honeypotWrap.appendChild(honeypot);
    form.appendChild(honeypotWrap);

    var hideFields = options.hideFields || [];

    (config.fields || []).forEach(function (field) {
      if (hideFields.indexOf(field.fieldApiName) !== -1) {
        return;
      }

      var wrap = el("div", "ostrata-form-field " + (field.width === "half" ? "half" : "full"));
      wrap.setAttribute("data-field-api", field.fieldApiName);

      var label = el("label", "ostrata-form-label", field.label + (field.required ? " *" : ""));
      wrap.appendChild(label);

      if (field.helpText) {
        wrap.appendChild(el("p", "ostrata-form-help", field.helpText));
      }

      var control = fieldInput(field, locale);
      control.name = field.fieldApiName;
      if (field.placeholder) control.placeholder = field.placeholder;
      if (field.required && field.type !== "checkbox") control.required = true;
      applyDefaultValue(control, field);
      if (options.prefill && Object.prototype.hasOwnProperty.call(options.prefill, field.fieldApiName)) {
        applyFieldValue(control, field, options.prefill[field.fieldApiName]);
      }
      wrap.appendChild(control);
      form.appendChild(wrap);
    });

    var actions = el("div", "ostrata-form-actions full");
    actions.style.gridColumn = "1 / -1";
    var submit = el("button", "ostrata-form-submit", config.submitLabel || copy.submit);
    submit.type = "submit";
    actions.appendChild(submit);
    form.appendChild(actions);

    var message = el("div", "ostrata-form-message");
    message.style.gridColumn = "1 / -1";
    form.appendChild(message);

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      message.textContent = "";
      message.className = "ostrata-form-message";
      submit.disabled = true;

      var values = {};
      (config.fields || []).forEach(function (field) {
        if (hideFields.indexOf(field.fieldApiName) !== -1) {
          return;
        }
        var control = form.querySelector('[name="' + field.fieldApiName + '"]');
        if (control) {
          values[field.fieldApiName] = readFieldValue(control, field);
        }
      });

      var apiOrigin = options.apiOrigin || API_ORIGIN;

      fetch(apiOrigin + "/api/public/forms/" + encodeURIComponent(config.formId) + "/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          values: values,
          _ostrata_hp: honeypot.value,
        }),
      })
        .then(function (response) {
          return response.json().then(function (data) {
            return { ok: response.ok, data: data };
          });
        })
        .then(function (result) {
          if (!result.ok || !result.data.ok) {
            message.textContent = publicSubmitErrorMessage(result.data && result.data.error, locale);
            message.className = "ostrata-form-message error";
            submit.disabled = false;
            return;
          }

          form.reset();
          (config.fields || []).forEach(function (field) {
            var control = form.querySelector('[name="' + field.fieldApiName + '"]');
            if (control) {
              applyDefaultValue(control, field);
            }
          });
          message.textContent = result.data.message || config.successMessage || copy.thankYou;
          message.className = "ostrata-form-message success";
          submit.disabled = false;

          if (typeof options.onSuccess === "function") {
            options.onSuccess(result.data, config);
          }
        })
        .catch(function () {
          message.textContent = copy.submissionFailedRetry;
          message.className = "ostrata-form-message error";
          submit.disabled = false;
        });
    });

    root.appendChild(form);
    container.appendChild(root);

    return { root: root, form: form };
  }

  function fetchFormConfig(formId, apiOrigin) {
    var origin = apiOrigin || API_ORIGIN;
    return fetch(origin + "/api/public/forms/" + encodeURIComponent(formId)).then(function (response) {
      if (!response.ok) {
        throw new Error("not found");
      }
      return response.json();
    });
  }

  function mount(container, options) {
    options = options || {};
    var locale = resolveEmbedLocale(
      options.locale || container.getAttribute("data-locale"),
    );
    var copy = embedCopy(locale);
    var formId = container.getAttribute("data-form-id");
    if (!formId) {
      container.textContent = copy.missingFormId;
      return Promise.resolve(null);
    }

    container.textContent = copy.loadingForm;

    return fetchFormConfig(formId, options.apiOrigin)
      .then(function (config) {
        if (typeof options.localizeConfig === "function") {
          config = options.localizeConfig(config);
        }
        var renderOptions = options || {};
        renderOptions.locale = locale;
        return renderForm(container, config, renderOptions);
      })
      .catch(function () {
        container.textContent = copy.formUnavailable;
        return null;
      });
  }

  function init() {
    var frames = document.querySelectorAll(".ostrata-form-frame[data-form-id]");
    for (var i = 0; i < frames.length; i++) {
      if (frames[i].getAttribute("data-autoload") === "false") {
        continue;
      }
      mount(frames[i]);
    }
  }

  window.OstrataForms = {
    version: "1",
    apiOrigin: API_ORIGIN,
    mount: mount,
    render: renderForm,
    fetchConfig: fetchFormConfig,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
