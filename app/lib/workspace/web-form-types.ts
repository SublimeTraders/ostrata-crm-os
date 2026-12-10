export type WebFormStatus = "draft" | "published";

export type WebFormFieldWidth = "full" | "half";

export type WebFormField = {
  id: string;
  fieldApiName: string;
  label?: string;
  placeholder?: string;
  helpText?: string;
  required?: boolean;
  /** When true, field is not shown on the public form; defaultValue is applied on submit. */
  hidden?: boolean;
  /** Applied on submit when hidden, or as the initial value for visible fields. */
  defaultValue?: string;
  width: WebFormFieldWidth;
};

export type WebFormDefinition = {
  headerHtml?: string;
  submitLabel?: string;
  successMessage?: string;
  fields: WebFormField[];
};

export const DEFAULT_WEB_FORM_SUBMIT_LABEL = "Submit";
export const DEFAULT_WEB_FORM_SUCCESS_MESSAGE =
  "Thank you! Your submission has been received.";

export const DEFAULT_WEB_FORM_DEFINITION: WebFormDefinition = {
  fields: [],
  submitLabel: DEFAULT_WEB_FORM_SUBMIT_LABEL,
  successMessage: DEFAULT_WEB_FORM_SUCCESS_MESSAGE,
};

/** Prefer localized copy when the stored value is still the English factory default. */
export function localizedWebFormCopy(
  stored: string | undefined,
  englishDefault: string,
  localized: string,
): string {
  if (!stored || stored === englishDefault) {
    return localized;
  }
  return stored;
}

export const WEB_FORM_EXCLUDED_FIELD_TYPES = new Set(["lookup", "auto_number"]);

export function isWebFormFieldWidth(value: string): value is WebFormFieldWidth {
  return value === "full" || value === "half";
}

export function parseWebFormDefinition(raw: unknown): WebFormDefinition {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_WEB_FORM_DEFINITION, fields: [] };
  }

  const doc = raw as Record<string, unknown>;
  const fieldsRaw = Array.isArray(doc.fields) ? doc.fields : [];

  const fields = fieldsRaw.flatMap((item): WebFormField[] => {
    if (!item || typeof item !== "object") {
      return [];
    }
    const row = item as Record<string, unknown>;
    const fieldApiName =
      typeof row.fieldApiName === "string"
        ? row.fieldApiName
        : typeof row.field_api_name === "string"
          ? row.field_api_name
          : "";
    const id = typeof row.id === "string" ? row.id : "";
    if (!id || !fieldApiName) {
      return [];
    }

    const widthRaw = row.width;
    const width: WebFormFieldWidth =
      widthRaw === "half" || widthRaw === "full" ? widthRaw : "full";

    return [
      {
        id,
        fieldApiName,
        label: typeof row.label === "string" ? row.label : undefined,
        placeholder: typeof row.placeholder === "string" ? row.placeholder : undefined,
        helpText:
          typeof row.helpText === "string"
            ? row.helpText
            : typeof row.help_text === "string"
              ? row.help_text
              : undefined,
        required: typeof row.required === "boolean" ? row.required : undefined,
        hidden: typeof row.hidden === "boolean" ? row.hidden : undefined,
        defaultValue:
          typeof row.defaultValue === "string"
            ? row.defaultValue
            : typeof row.default_value === "string"
              ? row.default_value
              : undefined,
        width,
      },
    ];
  });

  return {
    headerHtml:
      typeof doc.headerHtml === "string"
        ? doc.headerHtml
        : typeof doc.header_html === "string"
          ? doc.header_html
          : undefined,
    submitLabel:
      typeof doc.submitLabel === "string"
        ? doc.submitLabel
        : typeof doc.submit_label === "string"
          ? doc.submit_label
          : DEFAULT_WEB_FORM_DEFINITION.submitLabel,
    successMessage:
      typeof doc.successMessage === "string"
        ? doc.successMessage
        : typeof doc.success_message === "string"
          ? doc.success_message
          : DEFAULT_WEB_FORM_DEFINITION.successMessage,
    fields,
  };
}

export function serializeWebFormDefinition(definition: WebFormDefinition): Record<string, unknown> {
  return {
    headerHtml: definition.headerHtml ?? null,
    submitLabel: definition.submitLabel ?? DEFAULT_WEB_FORM_DEFINITION.submitLabel,
    successMessage: definition.successMessage ?? DEFAULT_WEB_FORM_DEFINITION.successMessage,
    fields: definition.fields.map((field) => ({
      id: field.id,
      fieldApiName: field.fieldApiName,
      label: field.label ?? null,
      placeholder: field.placeholder ?? null,
      helpText: field.helpText ?? null,
      required: field.required ?? null,
      hidden: field.hidden ?? null,
      defaultValue: field.defaultValue ?? null,
      width: field.width,
    })),
  };
}

export function webFormDefinitionsEqual(
  left: WebFormDefinition,
  right: WebFormDefinition,
): boolean {
  return JSON.stringify(serializeWebFormDefinition(left)) === JSON.stringify(serializeWebFormDefinition(right));
}

export type PublicWebFormField = {
  id: string;
  fieldApiName: string;
  label: string;
  placeholder?: string;
  helpText?: string;
  required: boolean;
  width: WebFormFieldWidth;
  type: string;
  defaultValue?: string;
  selectOptions?: { label: string; apiName: string }[];
  currencyCode?: string;
  currencyDecimals?: number;
};

/** Merge per-form defaults; hidden fields always use their default on submit. */
export function applyWebFormFieldDefaults(
  definition: WebFormDefinition,
  values: Record<string, string>,
): Record<string, string> {
  const result = { ...values };

  for (const field of definition.fields) {
    const defaultValue = field.defaultValue?.trim();
    if (!defaultValue) {
      continue;
    }

    if (field.hidden) {
      result[field.fieldApiName] = defaultValue;
      continue;
    }

    const current = result[field.fieldApiName];
    if (current === undefined || current.trim() === "") {
      result[field.fieldApiName] = defaultValue;
    }
  }

  return result;
}

export type PublicWebFormConfig = {
  formId: string;
  name: string;
  headerHtml?: string;
  submitLabel: string;
  successMessage: string;
  fields: PublicWebFormField[];
};
