// 買い物リストと簡易プランの計算。価格や商品情報は推測せず、名前が一致する登録情報だけを使う。
(function (root) {
  "use strict";

  function normalizeName(value) {
    return String(value || "").normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("ja-JP");
  }

  function normalizeQuantity(value) {
    const quantity = Number(value);
    return Number.isFinite(quantity) && quantity >= 1 ? Math.floor(quantity) : 1;
  }

  function findActiveOffers(offers, products, stores, today) {
    const productMap = new Map(products.map((item) => [item.id, item]));
    const storeMap = new Map(stores.map((item) => [item.id, item]));
    return (Array.isArray(offers) ? offers : [])
      .filter((offer) => FlyerLogic.isFlyerCurrent({ startsOn: offer.flyerStartsOn, endsOn: offer.flyerEndsOn }, today))
      .map((offer) => ({ ...offer, product: productMap.get(offer.productId), store: storeMap.get(offer.storeId) }))
      .filter((offer) => offer.product && offer.store && Number.isFinite(Number(offer.comparisonAmount)));
  }

  function planForItems(items, offers, mode) {
    const choices = items.filter((item) => !item.done).map((item) => {
      const matching = offers.filter((offer) => normalizeName(offer.product.name) === normalizeName(item.name));
      const byStore = new Map();
      matching.forEach((offer) => {
        const old = byStore.get(offer.storeId);
        if (!old || offer.comparisonAmount < old.comparisonAmount) byStore.set(offer.storeId, offer);
      });
      return { item, offers: [...byStore.values()].sort((a, b) => a.comparisonAmount - b.comparisonAmount) };
    });
    const assignments = [];

    if (mode === "fewStores") {
      const pending = [...choices];
      while (pending.some((choice) => choice.offers.length)) {
        const stores = new Map();
        pending.forEach((choice) => choice.offers.forEach((offer) => {
          if (!stores.has(offer.storeId)) stores.set(offer.storeId, { store: offer.store, offers: [] });
          stores.get(offer.storeId).offers.push({ choice, offer });
        }));
        const selected = [...stores.values()].sort((a, b) =>
          b.offers.length - a.offers.length
          || a.offers.reduce((sum, entry) => sum + entry.offer.comparisonAmount, 0)
            - b.offers.reduce((sum, entry) => sum + entry.offer.comparisonAmount, 0)
          || a.store.name.localeCompare(b.store.name, "ja"))[0];
        selected.offers.forEach(({ choice, offer }) => assignments.push({ ...choice, offer }));
        const assignedIds = new Set(selected.offers.map(({ choice }) => choice.item.id));
        for (let i = pending.length - 1; i >= 0; i -= 1) if (assignedIds.has(pending[i].item.id)) pending.splice(i, 1);
      }
    } else {
      const usedStores = new Set();
      choices.forEach((choice) => {
        if (!choice.offers.length) return;
        let offer = choice.offers[0];
        if (mode === "balanced") {
          offer = choice.offers.find((entry) => entry.comparisonAmount === choice.offers[0].comparisonAmount && usedStores.has(entry.storeId)) || offer;
        }
        usedStores.add(offer.storeId);
        assignments.push({ ...choice, offer });
      });
    }

    const byStore = new Map();
    assignments.forEach((entry) => {
      if (!byStore.has(entry.offer.storeId)) byStore.set(entry.offer.storeId, { store: entry.offer.store, items: [], total: 0 });
      const group = byStore.get(entry.offer.storeId);
      const quantity = normalizeQuantity(entry.item.quantity);
      group.items.push({ ...entry.item, quantity, offer: entry.offer });
      group.total += Number(entry.offer.comparisonAmount) * quantity;
    });
    return {
      stores: [...byStore.values()].sort((a, b) => a.store.name.localeCompare(b.store.name, "ja")),
      unpriced: choices.filter((choice) => !choice.offers.length).map(({ item }) => item),
      total: [...byStore.values()].reduce((sum, group) => sum + group.total, 0)
    };
  }

  root.ShoppingLogic = { normalizeName, normalizeQuantity, findActiveOffers, planForItems };
})(typeof globalThis !== "undefined" ? globalThis : window);
