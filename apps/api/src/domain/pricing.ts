/**
 * Price and refund rules from the AUI Smart Sports SRS (interviews with Athletics):
 *  - courts: 40 MAD per hour, plus a lights fee after dark
 *  - cancelling early gives a full refund, cancelling late gives half the fee back
 * Pure functions: they are the unit tests' equivalence partitions and boundaries.
 */
export interface PriceInput {
  pricePerHour: number;
  lightsFee: number;
  lightsFrom: number; // hour when lights are needed
  startHour: number;
}

export function slotPrice({ pricePerHour, lightsFee, lightsFrom, startHour }: PriceInput): number {
  if (!Number.isInteger(startHour) || startHour < 0 || startHour > 23) {
    throw new RangeError("startHour must be an integer from 0 to 23");
  }
  if (pricePerHour < 0 || lightsFee < 0) throw new RangeError("prices cannot be negative");
  return pricePerHour + (startHour >= lightsFrom ? lightsFee : 0);
}

/** Refund when a booking is cancelled `hoursBefore` hours before it starts. */
export function refundAmount(price: number, hoursBefore: number, fullRefundHours: number): number {
  if (hoursBefore < 0) return 0; // the game already started
  if (hoursBefore >= fullRefundHours) return price;
  return Math.floor(price / 2);
}
