/**
 * Unit tests with equivalence partitioning (EP) and boundary value analysis (BVA).
 *
 * slotPrice(startHour):
 *   partitions: invalid < 0 | valid day 0..17 | valid with lights 18..23 | invalid > 23
 *   boundaries: -1, 0 | 17, 18 | 23, 24
 * refundAmount(hoursBefore), fullRefundHours = 24:
 *   partitions: game started < 0 | late 0..23.99 | early >= 24
 *   boundaries: -1, 0 | 23, 24, 25
 */
import { describe, expect, it } from "vitest";
import { refundAmount, slotPrice } from "../../src/domain/pricing.js";

const court = { pricePerHour: 40, lightsFee: 20, lightsFrom: 18 };

describe("slotPrice", () => {
  it.each([
    [0, 40], // lower boundary of the valid range
    [12, 40], // representative of the day partition
    [17, 40], // last hour without lights
    [18, 60], // first hour with lights
    [21, 60], // representative of the lights partition
    [23, 60], // upper boundary
  ])("startHour %i costs %i MAD", (startHour, price) => {
    expect(slotPrice({ ...court, startHour })).toBe(price);
  });

  it.each([-1, 24, 7.5])("rejects invalid startHour %s", (startHour) => {
    expect(() => slotPrice({ ...court, startHour })).toThrow(RangeError);
  });

  it("a field without a lights fee costs the same at night", () => {
    expect(slotPrice({ pricePerHour: 100, lightsFee: 0, lightsFrom: 18, startHour: 21 })).toBe(100);
  });
});

describe("refundAmount", () => {
  it.each([
    [-1, 0], // already started: no refund
    [0, 30], // late partition, lower boundary
    [10, 30], // late partition representative
    [23, 30], // just below the limit
    [24, 60], // exactly on the limit: full refund
    [25, 60], // early partition
  ])("cancelling %i h before a 60 MAD game refunds %i", (hours, refund) => {
    expect(refundAmount(60, hours, 24)).toBe(refund);
  });

  it("rounds half refunds down to whole dirhams", () => {
    expect(refundAmount(45, 1, 24)).toBe(22);
  });
});
