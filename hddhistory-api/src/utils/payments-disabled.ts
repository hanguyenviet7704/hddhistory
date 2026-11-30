/**
 * PAYMENTS_DISABLED — the app sells nothing. ON BY DEFAULT (no env needed).
 *
 * While disabled (default), every reader counts as premium: the single
 * premium lookup (`SubscriptionService.findActivePremiumForUser`) answers with
 * a synthetic active subscription when the user has no real one, so every gate
 * built on it (keypoint quota, learning-import quota, habit limits, segment
 * "premium" targeting, the app's active-premium endpoint) opens — including for
 * old app builds that still ask the server. Response shapes are unchanged.
 * Only `PAYMENTS_DISABLED=false` turns payments (premium gating, paywall) back on.
 */
export const PAYMENTS_DISABLED_PRODUCT_ID = 'payments_disabled_premium';

/** Far-future period end, for clients that need an expiry to show. */
export const PAYMENTS_DISABLED_PERIOD_END = new Date('2099-12-31T23:59:59.000Z');

export function isPaymentsDisabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return String(env.PAYMENTS_DISABLED ?? '').trim().toLowerCase() !== 'false';
}

/**
 * The subscription-shaped answer handed out while payments are disabled.
 * Plain object with the entity's field names; never persisted.
 */
export function buildPaymentsDisabledSubscription(
  userId: string,
  now: Date = new Date(),
) {
  return {
    id: `payments-disabled-${userId}`,
    userId,
    userName: null as string | null,
    userEmail: null as string | null,
    platform: null as string | null,
    environment: null as string | null,
    productId: PAYMENTS_DISABLED_PRODUCT_ID,
    anchorId: `payments-disabled-${userId}`,
    status: 'active',
    currentPeriodStart: now,
    currentPeriodEnd: PAYMENTS_DISABLED_PERIOD_END,
    autoRenewing: false,
    isTrial: false,
    isManual: true,
    lastVerifiedAt: now,
    lastEventAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

type Toggle = { enabled: boolean };

/**
 * The mobile paywall blob with every app-initiated paywall trigger switched
 * off (lesson lock, auto-open, in-lesson, daily quota, gift, win-back). Same
 * shape; a copy — the stored config is untouched, so turning the flag off
 * restores the published behaviour.
 */
export function neutralizePaywallConfig<
  T extends {
    enableLessonLock: boolean;
    autoOpen: Toggle;
    inLessonPaywall?: Toggle;
    dailyKeypointQuota?: Toggle;
    giftCampaign?: Toggle;
    winBack?: Toggle;
  },
>(config: T): T {
  const off = <V extends Toggle>(v?: V) => (v ? { ...v, enabled: false } : v);
  return {
    ...config,
    enableLessonLock: false,
    autoOpen: off(config.autoOpen),
    inLessonPaywall: off(config.inLessonPaywall),
    dailyKeypointQuota: off(config.dailyKeypointQuota),
    giftCampaign: off(config.giftCampaign),
    winBack: off(config.winBack),
  };
}
