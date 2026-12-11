/**
 * Minimal local type stubs for removed Stripe dependency.
 * OSS mirror: Stripe is not available in self-hosted edition.
 */

export type StripeSubscriptionStatus =
  | "trialing"
  | "active"
  | "past_due"
  | "unpaid"
  | "canceled"
  | "incomplete"
  | "incomplete_expired"
  | "paused";

export interface StripeSubscription {
  id: string;
  status: StripeSubscriptionStatus;
  items: {
    data: Array<{
      id: string;
      quantity?: number;
      price?:
        | {
            id?: string;
            recurring?: {
              interval?: "month" | "year";
            };
          }
        | string
        | null;
    }>;
  };
  metadata?: {
    organization_id?: string;
    plugin_id?: string;
    plugin_version?: string;
    subscribed_by?: string;
  };
}

export interface StripeCharge {
  id: string;
  amount: number;
  currency: string;
  metadata?: Record<string, string>;
}

export interface StripeCheckoutSession {
  id: string;
  payment_status: string;
  metadata?: Record<string, string>;
}

export interface StripeEvent {
  id: string;
  type: string;
  data: {
    object: unknown;
  };
}

export interface StripeElementsAppearance {
  theme?: "stripe" | "night" | "flat";
  labels?: "above" | "floating";
  variables?: {
    colorPrimary?: string;
    colorBackground?: string;
    colorText?: string;
    colorTextSecondary?: string;
    colorTextPlaceholder?: string;
    colorDanger?: string;
    colorIcon?: string;
    colorIconHover?: string;
    tabLogoColor?: "light" | "dark";
    tabLogoSelectedColor?: "light" | "dark";
    fontFamily?: string;
    fontSizeBase?: string;
    fontSizeSm?: string;
    borderRadius?: string;
    spacingUnit?: string;
    gridRowSpacing?: string;
    gridColumnSpacing?: string;
    tabSpacing?: string;
  };
  rules?: Record<string, Record<string, string | number>>;
}
