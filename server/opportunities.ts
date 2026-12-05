export const TERMS = [
  { days: 30, roi: 12.5 },
  { days: 90, roi: 28.4 },
  { days: 180, roi: 45 },
] as const;

export type Term = { days: number; roi: number };

type Opportunity = {
  name: string;
  min: number;
  max: number;
  days: number | null;
  above?: boolean;
};

// The rates are the three already offered. A larger commitment does not
// record a higher rate. Custom starts above the $1,000,000 cap of the named rows.
const CUSTOM_CEILING = 1_000_000_000;
const OPPORTUNITIES: Opportunity[] = [
  { name: 'Entry', min: 300, max: 999, days: 30 },
  { name: 'Starter Growth', min: 1_000, max: 4_999, days: 30 },
  { name: 'Wealth Builder', min: 5_000, max: 24_999, days: 90 },
  { name: 'Institutional Elite', min: 25_000, max: 99_999, days: 180 },
  { name: 'Private', min: 100_000, max: 499_999, days: 180 },
  { name: 'Summit', min: 500_000, max: 1_000_000, days: 180 },
  { name: 'Custom', min: 1_000_000, max: CUSTOM_CEILING, days: null, above: true },
];

const cents = (value: number) => Math.round(value * 100) / 100;

const dollars = (value: number) => `$${value.toLocaleString('en-US')}`;

const sameRate = (left: number, right: number) => Math.round(left * 10) === Math.round(right * 10);

export function listOpportunities() {
  return {
    terms: TERMS.map((term) => ({ days: term.days, roi: term.roi })),
    opportunities: OPPORTUNITIES.map((plan) => {
      const term = TERMS.find((item) => item.days === plan.days) || null;
      return {
        name: plan.name,
        min: plan.min,
        max: plan.above ? null : plan.max,
        above: Boolean(plan.above),
        custom: plan.days === null,
        days: term?.days ?? null,
        roi: term?.roi ?? null,
      };
    }),
  };
}

export function resolveOpportunity(planName: unknown, rawAmount: unknown, rawRoi: unknown, rawDuration: unknown) {
  if (typeof planName !== 'string' || !planName.trim()) {
    return { error: 'Choose an opportunity.' };
  }
  const plan = OPPORTUNITIES.find((item) => item.name === planName);
  if (!plan) return { error: 'That opportunity is not offered.' };

  const amount = cents(Number(rawAmount));
  if (plan.above) {
    if (!Number.isFinite(amount) || amount <= plan.min) {
      return { error: `Enter an amount above ${dollars(plan.min)}.` };
    }
    if (amount > plan.max) {
      return { error: `Enter an amount up to ${dollars(plan.max)}.` };
    }
  } else if (!Number.isFinite(amount) || amount < plan.min || amount > plan.max) {
    return { error: `Enter an amount from ${dollars(plan.min)} to ${dollars(plan.max)}.` };
  }

  const duration = Number(rawDuration);
  const roi = Number(rawRoi);
  const term = (plan.days === null ? TERMS : TERMS.filter((item) => item.days === plan.days))
    .find((item) => item.days === duration && sameRate(item.roi, roi));
  if (!term) return { error: 'Choose one of the offered terms.' };

  return { planName: plan.name, amount, roi: term.roi, duration: term.days };
}
