// Stripe destination charges fund the connected balance at checkout. Automatic
// bank payouts would bypass the session hold, so verify the current schedule.
export async function hasManualPayouts(account: string, key: string): Promise<boolean> {
  try {
    const response = await fetch('https://api.stripe.com/v1/balance_settings', {
      headers: { Authorization: 'Bearer ' + key, 'Stripe-Account': account },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return false;
    const settings = await response.json();
    return settings.payments?.payouts?.schedule?.interval === 'manual';
  } catch {
    return false;
  }
}
