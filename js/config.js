(function () {
    'use strict';

    const Config = {
        DB_NAME: 'expenses_app_db',
        DB_VERSION: 1,

        STORES: {
            ACCOUNTS: 'accounts',
            TRANSACTIONS: 'transactions',
            SETTINGS: 'settings',
        },

        DEFAULT_CURRENCY: 'RUB',

        CURRENCIES: {
            RUB: { code: 'RUB', symbol: '₽', label: 'Рубли', locale: 'ru-RU' },
            USD: { code: 'USD', symbol: '$', label: 'Доллары', locale: 'en-US' },
            EUR: { code: 'EUR', symbol: '€', label: 'Евро', locale: 'de-DE' },
        },

        EXPENSE_CATEGORIES: [
            'Продукты',
            'Транспорт',
            'Жильё',
            'Развлечения',
            'Здоровье',
            'Одежда',
            'Образование',
            'Техника',
            'Прочее',
        ],

        /* Минимальный остаток в долях от бюджета, ниже которого
           расход блокируется (правило «оставшаяся сумма маленькая»). */
        SMALL_REMAINING_PCT: 0.02,
        SMALL_REMAINING_MIN_ABS: 0.01,
    };

    window.App = window.App || {};
    window.App.Config = Config;
})();