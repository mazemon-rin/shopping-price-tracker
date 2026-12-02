// PDF・画像の原本はlocalStorageではなくIndexedDBに保管する。
(function (root) {
  "use strict";
  const DB_NAME = "shoppingPriceTrackerFlyers";
  const STORE_NAME = "originals";

  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!root.indexedDB) return reject(new Error("このブラウザはIndexedDBに対応していません。"));
      const request = root.indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME, { keyPath: "hash" });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("原本ストレージを開けません。"));
    });
  }

  async function save(hash, file, metadata) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put({ hash, file, metadata, savedAt: new Date().toISOString() });
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error || new Error("原本を保存できません。")); };
      tx.onabort = () => { db.close(); reject(tx.error || new Error("原本の保存が中断されました。")); };
    });
  }

  async function get(hash) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get(hash);
      request.onsuccess = () => { db.close(); resolve(request.result || null); };
      request.onerror = () => { db.close(); reject(request.error || new Error("原本を開けません。")); };
    });
  }

  async function remove(hash) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(hash);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }

  root.FlyerStorage = { save, get, remove };
})(typeof globalThis !== "undefined" ? globalThis : window);
