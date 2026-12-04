(function () {
    'use strict';

    const Config = window.App.Config;
    let dbPromise = null;

    function openDB() {
        if (dbPromise) return dbPromise;

        dbPromise = new Promise((resolve, reject) => {
            const req = indexedDB.open(Config.DB_NAME, Config.DB_VERSION);

            req.onupgradeneeded = (e) => {
                const db = e.target.result;

                if (!db.objectStoreNames.contains(Config.STORES.ACCOUNTS)) {
                    db.createObjectStore(Config.STORES.ACCOUNTS, { keyPath: 'id' });
                }
                if (!db.objectStoreNames.contains(Config.STORES.TRANSACTIONS)) {
                    const s = db.createObjectStore(Config.STORES.TRANSACTIONS, { keyPath: 'id' });
                    s.createIndex('accountId', 'accountId', { unique: false });
                    s.createIndex('date', 'date', { unique: false });
                }
                if (!db.objectStoreNames.contains(Config.STORES.SETTINGS)) {
                    db.createObjectStore(Config.STORES.SETTINGS, { keyPath: 'key' });
                }
            };

            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });

        return dbPromise;
    }

    async function store(storeName, mode) {
        const db = await openDB();
        return db.transaction(storeName, mode).objectStore(storeName);
    }

    function wrap(req) {
        return new Promise((res, rej) => {
            req.onsuccess = () => res(req.result);
            req.onerror = () => rej(req.error);
        });
    }

    const DB = {
        async getAll(storeName) {
            const s = await store(storeName, 'readonly');
            const r = await wrap(s.getAll());
            return r || [];
        },

        async get(storeName, key) {
            const s = await store(storeName, 'readonly');
            return wrap(s.get(key));
        },

        async put(storeName, value) {
            const s = await store(storeName, 'readwrite');
            return wrap(s.put(value));
        },

        async bulkPut(storeName, arr) {
            if (!arr || !arr.length) return;
            const s = await store(storeName, 'readwrite');
            await Promise.all(arr.map((v) => wrap(s.put(v))));
        },

        async delete(storeName, key) {
            const s = await store(storeName, 'readwrite');
            return wrap(s.delete(key));
        },

        async clear(storeName) {
            const s = await store(storeName, 'readwrite');
            return wrap(s.clear());
        },
    };

    window.App = window.App || {};
    window.App.DB = DB;
})();