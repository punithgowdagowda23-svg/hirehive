export function calculateReferralRewardPaise(planPricePaise: number): number {
  if (!Number.isSafeInteger(planPricePaise) || planPricePaise < 0) {
    throw new RangeError('Plan price must be a non-negative integer number of paise.');
  }
  return Math.floor(planPricePaise / 4);
}

export function calculateReferralDiscountPaise(planPricePaise: number, availableCreditPaise: number): number {
  if (!Number.isSafeInteger(planPricePaise) || planPricePaise < 0) {
    throw new RangeError('Plan price must be a non-negative integer number of paise.');
  }
  if (!Number.isSafeInteger(availableCreditPaise) || availableCreditPaise < 0) {
    throw new RangeError('Available referral credit must be a non-negative integer number of paise.');
  }
  return Math.min(planPricePaise, availableCreditPaise);
}
