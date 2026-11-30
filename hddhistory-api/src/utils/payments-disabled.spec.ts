import {
  buildPaymentsDisabledSubscription,
  isPaymentsDisabled,
  neutralizePaywallConfig,
  PAYMENTS_DISABLED_PERIOD_END,
} from './payments-disabled';
import { SubscriptionService } from '../modules/payment/subscriptions/subscription.service';

describe('payments-disabled', () => {
  it('is on by default; only PAYMENTS_DISABLED=false turns it off', () => {
    expect(isPaymentsDisabled({})).toBe(true);
    expect(isPaymentsDisabled({ PAYMENTS_DISABLED: 'false' })).toBe(false);
    expect(isPaymentsDisabled({ PAYMENTS_DISABLED: ' FALSE ' })).toBe(false);
    expect(isPaymentsDisabled({ PAYMENTS_DISABLED: '1' })).toBe(true);
    expect(isPaymentsDisabled({ PAYMENTS_DISABLED: 'true' })).toBe(true);
    expect(isPaymentsDisabled({ PAYMENTS_DISABLED: ' TRUE ' })).toBe(true);
  });

  it('builds an active far-future subscription for the user', () => {
    const sub = buildPaymentsDisabledSubscription('u1');
    expect(sub.userId).toBe('u1');
    expect(sub.status).toBe('active');
    expect(sub.currentPeriodEnd).toEqual(PAYMENTS_DISABLED_PERIOD_END);
  });

  it('switches off every paywall trigger without touching the input', () => {
    const input = {
      enableLessonLock: true,
      autoOpen: { enabled: true, percent: 50 },
      inLessonPaywall: { enabled: true },
      winBack: { enabled: true, delaySeconds: 3 },
    };
    const out = neutralizePaywallConfig(input);
    expect(out.enableLessonLock).toBe(false);
    expect(out.autoOpen).toEqual({ enabled: false, percent: 50 });
    expect(out.inLessonPaywall.enabled).toBe(false);
    expect(out.winBack).toEqual({ enabled: false, delaySeconds: 3 });
    expect((out as any).dailyKeypointQuota).toBeUndefined();
    expect(input.autoOpen.enabled).toBe(true);
  });

  describe('SubscriptionService.findActivePremiumForUser', () => {
    const make = (row: unknown) =>
      new SubscriptionService(
        { findActivePremiumForUser: jest.fn().mockResolvedValue(row) } as any,
        {} as any,
        {} as any,
        {} as any,
      );
    afterEach(() => delete process.env.PAYMENTS_DISABLED);

    it('returns null for a free user when the flag is off', async () => {
      process.env.PAYMENTS_DISABLED = 'false';
      expect(await make(null).findActivePremiumForUser('u1')).toBeNull();
    });

    it('returns a synthetic premium by default (flag unset)', async () => {
      const sub = await make(null).findActivePremiumForUser('u1');
      expect(sub?.status).toBe('active');
      expect(sub?.userId).toBe('u1');
    });

    it('keeps a real subscription when the flag is on', async () => {
      process.env.PAYMENTS_DISABLED = 'true';
      const real = { id: 'real' };
      expect(await make(real).findActivePremiumForUser('u1')).toBe(real);
    });
  });
});
