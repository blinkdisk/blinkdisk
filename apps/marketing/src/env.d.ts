type Analytics = {
  capture: (event: string, properties?: Record<string, unknown>) => void;
};

declare var posthog: Analytics | undefined;
declare var endorsely_referral: string | undefined;
