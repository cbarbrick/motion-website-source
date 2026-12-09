import { test } from "node:test";
import assert from "node:assert/strict";
import {
  giveawayOn,
  entryRate,
  subscriptionEntries,
  subscriptionEntryBreakdown,
  GIVEAWAY_START,
  GIVEAWAY_END,
} from "../lib/campaign.ts";
const at = (value) => new Date(value);

test("subscription rate stays at 50 across the former October offer cutoff", () => {
  for (const date of [
    "2026-10-16T12:00:00Z", "2026-10-17T04:00:00Z",
    "2026-10-21T03:59:59Z", "2026-10-21T04:00:00Z",
    "2026-10-22T12:00:00Z", "2026-11-01T12:00:00Z",
    "2026-11-02T12:00:00Z",
  ]) assert.equal(entryRate(at(date)), 50, date);
});

test("giveaway opening and November EST deadline still gate entries inclusively", () => {
  assert.equal(entryRate(at(Date.parse(GIVEAWAY_START) - 1)), 0);
  assert.equal(entryRate(at(GIVEAWAY_START)), 50);
  assert.equal(giveawayOn(at(GIVEAWAY_END)), true);
  assert.equal(entryRate(at("2026-11-13T04:59:59Z")), 50);
  assert.equal(entryRate(at("2026-11-13T05:00:00Z")), 0);
});

test("only whole eligible dollars earn entries in first boxes and renewals", () => {
  const during = at("2026-10-20T20:00:00Z");
  for (const [spend, expected] of [[0.99, 0], [1, 50], [25.17, 1250], [29.97, 1450], [38.95, 1900], [44.95, 2200]]) {
    assert.equal(subscriptionEntries(spend, during), expected, `$${spend}`);
  }
  assert.equal(subscriptionEntries(29.97, at("2026-10-22T12:00:00Z")), 1450);
  assert.equal(subscriptionEntries(29.97, at("2026-11-14T12:00:00Z")), 0);
});

test("invalid amounts and dates cannot create invalid entries", () => {
  const during = at("2026-10-20T20:00:00Z");
  for (const amount of [NaN, Infinity, -Infinity, -1, -99.99, 0])
    assert.equal(subscriptionEntries(amount, during), 0);
  assert.equal(subscriptionEntries(30, new Date("invalid")), 0);
});

test("shop breakdown uses a direct dollars-times-rate equation", () => {
  for (const date of ["2026-10-20T20:00:00Z", "2026-10-22T12:00:00Z"]) {
    assert.deepEqual(subscriptionEntryBreakdown(25.17, at(date)), {
      eligibleDollars: 25, entriesPerDollar: 50, totalEntries: 1250,
    });
    assert.deepEqual(subscriptionEntryBreakdown(38.95, at(date)), {
      eligibleDollars: 38, entriesPerDollar: 50, totalEntries: 1900,
    });
  }
  assert.deepEqual(subscriptionEntryBreakdown(25.17, at(Date.parse(GIVEAWAY_END) + 1)), {
    eligibleDollars: 25, entriesPerDollar: 0, totalEntries: 0,
  });
});
