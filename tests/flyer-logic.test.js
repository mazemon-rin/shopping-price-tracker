const test = require("node:test");
const assert = require("node:assert/strict");
require("../flyer-logic.js");
require("../shopping-logic.js");

const { validateFlyerImport, normalizeAmount, isPastRetentionPeriod, groupActiveFlyerOffers, pruneExpiredFlyerOffers } = global.FlyerLogic;
const today = "2026-10-20";

function payload(overrides = {}) {
  return {
    schemaVersion: 1,
    flyer: { id: "flyer-1", storeName: "テストスーパー", startsOn: "2026-10-18", endsOn: "2026-10-22" },
    items: [{ productName: "牛乳", amount: 198, tax: "税込", quantityUnit: "本", reviewStatus: "confirmed" }],
    ...overrides
  };
}

test("current flyer passes validation and normalizes an inclusive price", () => {
  const result = validateFlyerImport(payload(), today);
  assert.equal(result.ok, true);
  assert.equal(result.items[0].comparisonAmount, 198);
});

test("old or future flyers are rejected before item processing", () => {
  for (const flyer of [
    { id: "old", storeName: "店", startsOn: "2026-10-01", endsOn: "2026-10-10" },
    { id: "future", storeName: "店", startsOn: "2026-10-21", endsOn: "2026-10-22" }
  ]) {
    const result = validateFlyerImport(payload({ flyer, items: [{ productName: "", amount: 1, tax: "税込" }] }), today);
    assert.equal(result.ok, false);
    assert.match(result.reason, /販売期間/);
  }
});

test("unknown product names and unknown exclusive tax rates are not filled in", () => {
  const missingName = validateFlyerImport(payload({ items: [{ productName: "", amount: 100, tax: "税込" }] }), today);
  const missingRate = validateFlyerImport(payload({ items: [{ productName: "商品", amount: 100, tax: "税抜" }] }), today);
  assert.equal(missingName.ok, false);
  assert.equal(missingRate.ok, false);
});

test("unreviewed flyer products and invalid individual dates cannot be registered", () => {
  const unreviewed = validateFlyerImport(payload({ items: [{ productName: "商品", amount: 100, tax: "税込", reviewStatus: "needs-review" }] }), today);
  const invalidDate = validateFlyerImport(payload({ items: [{ productName: "商品", amount: 100, tax: "税込", reviewStatus: "confirmed", itemSaleStart: "2026-10-23" }] }), today);
  assert.equal(unreviewed.ok, false);
  assert.equal(invalidDate.ok, false);
});

test("unknown product unit cannot be registered even if price is available", () => {
  const result = validateFlyerImport(payload({ items: [{ productName: "商品", amount: 100, tax: "税込", reviewStatus: "confirmed" }] }), today);
  assert.equal(result.ok, false);
  assert.match(result.reason, /単位/);
});

test("tax-exclusive amounts compare at rounded tax-inclusive values", () => {
  assert.equal(normalizeAmount({ amount: 100, tax: "税抜", taxRate: 8 }), 108);
  assert.equal(normalizeAmount({ amount: 169, tax: "税抜", taxRate: 8 }), 183);
  assert.equal(normalizeAmount({ amount: 100, tax: "税抜", taxRate: 10 }), 110);
  assert.equal(normalizeAmount({ amount: 100, tax: "税抜" }), null);
});

test("flyer cleanup begins 14 days after its end date", () => {
  assert.equal(isPastRetentionPeriod("2026-10-01", "2026-10-14"), false);
  assert.equal(isPastRetentionPeriod("2026-10-01", "2026-10-15"), true);
});

test("active flyer offers group by product and rank stores by inclusive price", () => {
  const offers = [
    { productId: "p1", storeId: "b", comparisonAmount: 120, flyerStartsOn: "2026-10-19", flyerEndsOn: "2026-10-24" },
    { productId: "p1", storeId: "a", comparisonAmount: 108, flyerStartsOn: "2026-10-20", flyerEndsOn: "2026-10-25" },
    { productId: "p2", storeId: "expired", comparisonAmount: 50, flyerStartsOn: "2026-10-01", flyerEndsOn: "2026-10-07" }
  ];
  const groups = groupActiveFlyerOffers(offers, today);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].offers.map((offer) => offer.storeId), ["a", "b"]);
});

test("expired flyer cleanup retains purchase history unchanged", () => {
  const prices = [{ id: "purchase-1", amount: 250 }];
  const result = pruneExpiredFlyerOffers({ prices, flyerOffers: [
    { flyerEndsOn: "2026-10-01" }, { flyerEndsOn: "2026-10-20" }
  ] }, today);
  assert.deepEqual(result.prices, prices);
  assert.equal(result.prices, prices);
  assert.equal(result.flyerOffers.length, 1);
});

test("real Lumiere flyer fixture reflects the visible dates, tax mark and prices", () => {
  const fixture = require("./fixtures/lumiere-flyer-2026-10.json");
  const result = validateFlyerImport(fixture, "2026-10-19");
  assert.equal(result.ok, true);
  assert.deepEqual(result.items.map((item) => item.comparisonAmount), [179, 99, 199]);
  assert.equal(fixture.flyer.endsOn, "2026-10-19");
  assert.ok(fixture.items.every((item) => item.tax === "税込"));
});

test("wanted item plans group stores and compare only active flyer offers", () => {
  const offers = [
    { productId: "p1", storeId: "a", product: { id: "p1", name: "牛乳 1L" }, store: { id: "a", name: "A店" }, comparisonAmount: 180 },
    { productId: "p1", storeId: "b", product: { id: "p1", name: "牛乳 1L" }, store: { id: "b", name: "B店" }, comparisonAmount: 170 },
    { productId: "p2", storeId: "a", product: { id: "p2", name: "卵 10個" }, store: { id: "a", name: "A店" }, comparisonAmount: 240 }
  ];
  const items = [{ id: "w1", name: "牛乳 1L", quantity: 2 }, { id: "w2", name: "卵 10個", quantity: 1 }];
  const saved = global.ShoppingLogic.planForItems(items, offers, "savings");
  assert.equal(saved.total, 580);
  assert.equal(saved.stores.length, 2);
  const few = global.ShoppingLogic.planForItems(items, offers, "fewStores");
  assert.equal(few.stores.length, 1);
  assert.equal(few.stores[0].store.name, "A店");
});

test("shopping plan quantities stay positive integers and recalculate item and store totals", () => {
  const offers = [
    { productId: "p1", storeId: "a", product: { id: "p1", name: "豚肉" }, store: { id: "a", name: "A店" }, comparisonAmount: 139 },
    { productId: "p2", storeId: "a", product: { id: "p2", name: "牛乳" }, store: { id: "a", name: "A店" }, comparisonAmount: 198 },
    { productId: "p3", storeId: "b", product: { id: "p3", name: "卵" }, store: { id: "b", name: "B店" }, comparisonAmount: 250 }
  ];
  const items = [
    { id: "w1", name: "豚肉", quantity: 2 },
    { id: "w2", name: "牛乳", quantity: 3 },
    { id: "w3", name: "卵", quantity: 1 }
  ];
  const plan = global.ShoppingLogic.planForItems(items, offers, "savings");
  assert.deepEqual(plan.stores.map((group) => [group.store.name, group.total]), [["A店", 872], ["B店", 250]]);
  assert.equal(plan.total, 1122);
  assert.deepEqual(plan.stores[0].items.map((item) => item.quantity), [2, 3]);
  assert.equal(global.ShoppingLogic.normalizeQuantity(1), 1);
  assert.equal(global.ShoppingLogic.normalizeQuantity(2.8), 2);
  assert.equal(global.ShoppingLogic.normalizeQuantity(0), 1);
  assert.equal(global.ShoppingLogic.normalizeQuantity("bad"), 1);
});
