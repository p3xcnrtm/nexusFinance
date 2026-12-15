// Ten percent of the requested withdrawal is kept. The rest is the payout.
export function withdrawalCharge(raw: number) {
  const grossCents = Math.round(Number(raw) * 100);
  if (!Number.isFinite(grossCents) || grossCents <= 0) return null;
  const feeCents = Math.round(grossCents * 10 / 100);
  return {
    gross: grossCents / 100,
    fee: feeCents / 100,
    net: (grossCents - feeCents) / 100,
  };
}
