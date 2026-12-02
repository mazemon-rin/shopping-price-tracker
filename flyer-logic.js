// チラシJSONを保存前に検証するための副作用のない関数。
(function (root) {
  "use strict";

  const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

  function isRealDate(value) {
    if (typeof value !== "string" || !DATE_PATTERN.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }

  function isFlyerCurrent(flyer, today) {
    return Boolean(flyer && isRealDate(flyer.startsOn) && isRealDate(flyer.endsOn)
      && flyer.startsOn <= today && today <= flyer.endsOn && flyer.startsOn <= flyer.endsOn);
  }

  function normalizeAmount(item) {
    const amount = Number(item?.amount);
    if (!Number.isFinite(amount) || amount <= 0) return null;
    if (item.tax === "税込") return Math.round(amount);
    const taxRate = Number(item.taxRate);
    if (item.tax !== "税抜" || !Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) return null;
    return Math.round(amount * (1 + taxRate / 100));
  }

  function validateFlyerImport(payload, today) {
    if (!payload || payload.schemaVersion !== 1 || !payload.flyer || !Array.isArray(payload.items)) {
      return { ok: false, reason: "JSON形式が正しくありません。schemaVersion: 1、flyer、itemsが必要です。" };
    }

    // 販売期間の確認を商品データの処理より先に行う。
    if (!isFlyerCurrent(payload.flyer, today)) {
      return { ok: false, reason: "チラシの販売期間が今日を含んでいません。商品情報は取り込みません。" };
    }
    if (!String(payload.flyer.storeName || "").trim()) {
      return { ok: false, reason: "チラシJSONに店舗名がありません。" };
    }
    if (payload.items.length === 0) return { ok: false, reason: "チラシに商品がありません。" };

    const normalizedItems = [];
    for (const [index, item] of payload.items.entries()) {
      if (!item || typeof item.productName !== "string" || !item.productName.trim()) {
        return { ok: false, reason: `${index + 1}件目の商品名がありません。推測で補完せず、取り込みを中止しました。` };
      }
      const amount = normalizeAmount(item);
      if (amount === null) {
        return { ok: false, reason: `${index + 1}件目の価格または税率が不明です。税込価格か、税抜価格と税率を指定してください。` };
      }
      if (item.reviewStatus !== "confirmed") {
        return { ok: false, reason: `${index + 1}件目は確認済みではありません。読めない商品情報は推測せず、登録を中止しました。` };
      }
      if (!String(item.quantityUnit || item.unit || item.sizeText || "").trim()) {
        return { ok: false, reason: `${index + 1}件目の単位が不明です。推測せず要確認として取り込みを中止しました。` };
      }
      if ((item.itemSaleStart && (!isRealDate(item.itemSaleStart) || item.itemSaleStart < payload.flyer.startsOn || item.itemSaleStart > payload.flyer.endsOn))
          || (item.itemSaleEnd && (!isRealDate(item.itemSaleEnd) || item.itemSaleEnd < payload.flyer.startsOn || item.itemSaleEnd > payload.flyer.endsOn))
          || (item.itemSaleStart && item.itemSaleEnd && item.itemSaleStart > item.itemSaleEnd)) {
        return { ok: false, reason: `${index + 1}件目の個別販売期間が正しくありません。取り込みを中止しました。` };
      }
      normalizedItems.push({ ...item, productName: item.productName.trim(), comparisonAmount: amount });
    }
    return { ok: true, flyer: payload.flyer, items: normalizedItems };
  }

  function isPastRetentionPeriod(endsOn, today) {
    if (!isRealDate(endsOn) || !isRealDate(today)) return false;
    const end = new Date(`${endsOn}T00:00:00Z`);
    end.setUTCDate(end.getUTCDate() + 14);
    return end.toISOString().slice(0, 10) <= today;
  }

  function groupActiveFlyerOffers(offers, today) {
    const groups = new Map();
    (Array.isArray(offers) ? offers : []).filter((offer) =>
      isFlyerCurrent({ startsOn: offer.itemSaleStart || offer.flyerStartsOn, endsOn: offer.itemSaleEnd || offer.flyerEndsOn }, today)
    ).forEach((offer) => {
      if (!groups.has(offer.productId)) groups.set(offer.productId, []);
      groups.get(offer.productId).push(offer);
    });
    return [...groups.entries()].map(([productId, items]) => ({
      productId,
      offers: items.sort((left, right) => left.comparisonAmount - right.comparisonAmount)
    }));
  }

  function pruneExpiredFlyerOffers(state, today) {
    return {
      ...state,
      flyerOffers: (Array.isArray(state.flyerOffers) ? state.flyerOffers : []).filter((offer) =>
        !isPastRetentionPeriod(offer.flyerEndsOn, today))
    };
  }

  root.FlyerLogic = {
    isRealDate, isFlyerCurrent, normalizeAmount, validateFlyerImport,
    isPastRetentionPeriod, groupActiveFlyerOffers, pruneExpiredFlyerOffers
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
