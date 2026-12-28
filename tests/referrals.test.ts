import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateReferralDiscountPaise,
  calculateReferralRewardPaise,
} from '../src/lib/referrals.ts';

test('referral reward matches the published full-price plan credits', () => {
  assert.equal(calculateReferralRewardPaise(5900), 1475);
  assert.equal(calculateReferralRewardPaise(12900), 3225);
  assert.equal(calculateReferralRewardPaise(19900), 4975);
});

test('referral discount never exceeds plan price and supports full-credit purchases', () => {
  assert.equal(calculateReferralDiscountPaise(5900, 1475), 1475);
  assert.equal(calculateReferralDiscountPaise(5900, 8000), 5900);
  assert.equal(calculateReferralDiscountPaise(5900, 0), 0);
});

test('invalid paise values are rejected', () => {
  assert.throws(() => calculateReferralRewardPaise(-1), RangeError);
  assert.throws(() => calculateReferralDiscountPaise(5900, -1), RangeError);
  assert.throws(() => calculateReferralDiscountPaise(1.5, 1), RangeError);
});
