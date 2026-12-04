(function () {
    'use strict';

    const Utils = {
        uid() {
            return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
        },

        $(sel, root) { return (root || document).querySelector(sel); },
        $$(sel, root) { return Array.from((root || document).querySelectorAll(sel)); },

        escapeHtml(s) {
            return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
                '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
            }[c]));
        },

        parseAmount(v) {
            if (v == null || v === '') return 0;
            const n = parseFloat(String(v).replace(',', '.').replace(/\s/g, ''));
            return isNaN(n) ? 0 : n;
        },

        formatMoney(amount, currencyCode) {
            const cur = window.App.Config.CURRENCIES[currencyCode]
                || window.App.Config.CURRENCIES.RUB;
            const n = Number(amount) || 0;
            try {
                return new Intl.NumberFormat(cur.locale, {
                    style: 'currency',
                    currency: cur.code,
                    maximumFractionDigits: 2,
                    minimumFractionDigits: 0,
                }).format(n);
            } catch {
                return cur.symbol + n.toFixed(2);
            }
        },

        formatDate(iso) {
            const d = new Date(iso);
            if (isNaN(d)) return '—';
            return d.toLocaleDateString('ru-RU', {
                day: '2-digit', month: '2-digit', year: 'numeric',
            });
        },

        formatDateTime(iso) {
            const d = new Date(iso);
            if (isNaN(d)) return '—';
            return d.toLocaleString('ru-RU', {
                day: '2-digit', month: '2-digit', year: 'numeric',
                hour: '2-digit', minute: '2-digit',
            });
        },

        monthKey(date) {
            const d = date instanceof Date ? date : new Date(date);
            return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
        },

        monthLabel(key) {
            const [y, m] = key.split('-').map(Number);
            const d = new Date(y, m - 1, 1);
            const raw = d.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
            return raw.charAt(0).toUpperCase() + raw.slice(1);
        },

        shortMonth(key) {
            const [y, m] = key.split('-').map(Number);
            return new Date(y, m - 1, 1).toLocaleDateString('ru-RU', { month: 'short' });
        },

        prevMonthKey(key) {
            const [y, m] = key.split('-').map(Number);
            const d = new Date(y, m - 2, 1);
            return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
        },

        pluralRecords(n) {
            if (n % 10 === 1 && n % 100 !== 11) return 'запись';
            if ([2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100)) return 'записи';
            return 'записей';
        },

        debounce(fn, ms) {
            let t;
            return function (...args) {
                clearTimeout(t);
                t = setTimeout(() => fn.apply(this, args), ms);
            };
        },
    };

    window.App = window.App || {};
    window.App.Utils = Utils;
})();