(function () {
    'use strict';

    const { DB, Config, Utils } = window.App;

    const state = {
        accounts: [],
        transactions: [],
        currentAccountId: null,
        settings: { chartMode: 'category' },
        ready: false,
    };

    const listeners = new Set();
    function notify() { listeners.forEach((fn) => fn(state)); }

    async function persistSettings() {
        await DB.put(Config.STORES.SETTINGS, { key: 'app', value: state.settings });
    }

    async function loadSettings() {
        const row = await DB.get(Config.STORES.SETTINGS, 'app');
        if (row && row.value && typeof row.value === 'object') {
            Object.assign(state.settings, row.value);
        }
    }

    /* ---------- Счета ---------- */

    async function createAccount(data) {
        const account = {
            id: Utils.uid(),
            name: String(data.name || 'Счёт').trim() || 'Счёт',
            type: data.type === 'savings' ? 'savings' : 'regular',
            currency: Config.CURRENCIES[data.currency] ? data.currency : Config.DEFAULT_CURRENCY,
            createdAt: new Date().toISOString(),
        };

        await DB.put(Config.STORES.ACCOUNTS, account);
        state.accounts.push(account);

        const initial = Utils.parseAmount(data.initial != null ? data.initial : data.budget);
        if (initial > 0) {
            await addTransaction({
                accountId: account.id,
                type: 'topup',
                name: account.type === 'savings' ? 'Начальный взнос' : 'Начальный бюджет',
                category: null,
                amount: initial,
                date: new Date().toISOString(),
            });
        }

        if (!state.currentAccountId) {
            state.currentAccountId = account.id;
            await persistSettings();
        }

        notify();
        return account;
    }

    async function deleteAccount(id) {
        if (state.accounts.length <= 1) {
            return { ok: false, msg: 'Нельзя удалить единственный счёт' };
        }
        const acc = state.accounts.find((a) => a.id === id);
        if (!acc) return { ok: false, msg: 'Счёт не найден' };

        const txs = state.transactions.filter((t) => t.accountId === id);
        for (const t of txs) await DB.delete(Config.STORES.TRANSACTIONS, t.id);
        await DB.delete(Config.STORES.ACCOUNTS, id);

        state.transactions = state.transactions.filter((t) => t.accountId !== id);
        state.accounts = state.accounts.filter((a) => a.id !== id);

        if (state.currentAccountId === id) {
            state.currentAccountId = state.accounts[0].id;
            await persistSettings();
        }

        notify();
        return { ok: true };
    }

    async function updateAccountCurrency(id, currency) {
        const acc = state.accounts.find((a) => a.id === id);
        if (!acc || !Config.CURRENCIES[currency]) return;
        acc.currency = currency;
        await DB.put(Config.STORES.ACCOUNTS, acc);
        notify();
    }

    async function setCurrentAccount(id) {
        if (!state.accounts.find((a) => a.id === id)) return;
        state.currentAccountId = id;
        await persistSettings();
        notify();
    }

    /* ---------- Транзакции ---------- */

    async function addTransaction(data) {
        const t = {
            id: Utils.uid(),
            accountId: data.accountId,
            type: data.type === 'topup' ? 'topup' : 'expense',
            name: String(data.name || '').trim() || '—',
            category: data.category || null,
            amount: Utils.parseAmount(data.amount),
            date: data.date || new Date().toISOString(),
        };
        await DB.put(Config.STORES.TRANSACTIONS, t);
        state.transactions.push(t);
        notify();
        return t;
    }

    async function updateTransaction(id, patch) {
        const t = state.transactions.find((x) => x.id === id);
        if (!t) return null;
        if ('name' in patch) t.name = String(patch.name || '').trim() || '—';
        if ('category' in patch) t.category = patch.category || null;
        if ('amount' in patch) t.amount = Utils.parseAmount(patch.amount);
        await DB.put(Config.STORES.TRANSACTIONS, t);
        notify();
        return t;
    }

    async function deleteTransaction(id) {
        await DB.delete(Config.STORES.TRANSACTIONS, id);
        state.transactions = state.transactions.filter((t) => t.id !== id);
        notify();
    }

    async function setChartMode(mode) {
        state.settings.chartMode = mode === 'month' ? 'month' : 'category';
        await persistSettings();
        notify();
    }

    /* ---------- Геттеры ---------- */

    function getCurrentAccount() {
        return state.accounts.find((a) => a.id === state.currentAccountId)
            || state.accounts[0] || null;
    }

    function getAccountTransactions(accountId) {
        return state.transactions.filter((t) => t.accountId === accountId);
    }

    function getAccountSummary(accountId) {
        const acc = state.accounts.find((a) => a.id === accountId);
        if (!acc) return { total: 0, spent: 0, remaining: 0 };
        const txs = getAccountTransactions(accountId);
        let total = 0, spent = 0;
        for (const t of txs) {
            if (t.type === 'topup') total += t.amount;
            else spent += t.amount;
        }
        return { total, spent, remaining: total - spent };
    }

    /* ---------- Инициализация ---------- */

    async function init() {
        await loadSettings();
        state.accounts = await DB.getAll(Config.STORES.ACCOUNTS);
        state.transactions = await DB.getAll(Config.STORES.TRANSACTIONS);

        state.accounts.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));

        if (!state.accounts.find((a) => a.id === state.currentAccountId)) {
            state.currentAccountId = state.accounts[0] ? state.accounts[0].id : null;
        }

        state.ready = true;
        notify();
    }

    /* ---------- Экспорт / импорт ---------- */

    async function exportData() {
        return {
            version: 1,
            exportedAt: new Date().toISOString(),
            accounts: state.accounts.slice(),
            transactions: state.transactions.slice(),
            settings: Object.assign({}, state.settings),
        };
    }

    async function importData(data) {
        if (!data || typeof data !== 'object' || !Array.isArray(data.accounts)) {
            throw new Error('Некорректный формат файла');
        }

        await DB.clear(Config.STORES.ACCOUNTS);
        await DB.clear(Config.STORES.TRANSACTIONS);
        await DB.clear(Config.STORES.SETTINGS);

        state.accounts = [];
        state.transactions = [];
        state.settings = { chartMode: 'category' };

        for (const raw of data.accounts) {
            if (!raw || !raw.id) continue;
            const acc = {
                id: String(raw.id),
                name: String(raw.name || 'Счёт'),
                type: raw.type === 'savings' ? 'savings' : 'regular',
                currency: Config.CURRENCIES[raw.currency] ? raw.currency : Config.DEFAULT_CURRENCY,
                createdAt: raw.createdAt || new Date().toISOString(),
            };
            state.accounts.push(acc);
            await DB.put(Config.STORES.ACCOUNTS, acc);
        }

        for (const raw of (data.transactions || [])) {
            if (!raw || !raw.id || !raw.accountId) continue;
            if (!state.accounts.find((a) => a.id === String(raw.accountId))) continue;
            const t = {
                id: String(raw.id),
                accountId: String(raw.accountId),
                type: raw.type === 'topup' ? 'topup' : 'expense',
                name: String(raw.name || '—'),
                category: raw.category || null,
                amount: Utils.parseAmount(raw.amount),
                date: raw.date || new Date().toISOString(),
            };
            state.transactions.push(t);
            await DB.put(Config.STORES.TRANSACTIONS, t);
        }

        if (data.settings && (data.settings.chartMode === 'category' || data.settings.chartMode === 'month')) {
            state.settings.chartMode = data.settings.chartMode;
        }
        await persistSettings();

        state.currentAccountId = state.accounts[0] ? state.accounts[0].id : null;
        await persistSettings();
        notify();
    }

    window.App = window.App || {};
    window.App.Store = {
        state,
        subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
        init,
        createAccount,
        deleteAccount,
        updateAccountCurrency,
        setCurrentAccount,
        addTransaction,
        updateTransaction,
        deleteTransaction,
        setChartMode,
        getCurrentAccount,
        getAccountTransactions,
        getAccountSummary,
        exportData,
        importData,
    };
})();