(function () {
    'use strict';

    const { Config, Utils, Store, Chart } = window.App;
    const { $, $$, escapeHtml, formatMoney, formatDate, parseAmount,
        monthKey, monthLabel, shortMonth, pluralRecords } = Utils;

    const UI = {
        els: {},
        loadedMonths: new Set(),
        filters: { min: null, max: null, category: '', from: null, to: null },
        sort: { field: null, dir: 'asc' },
        editingTxId: null,
        _prevAccountId: undefined,
        _confirmResolve: null,

        /* ---------- Инициализация ---------- */

        init() {
            this.cacheEls();
            this.populateStaticSelects();
            this.wireEvents();
            Store.subscribe(() => this.renderAll());
        },

        cacheEls() {
            const ids = [
                'account-chips', 'summary-title', 'summary-badge', 'summary-stats',
                'summary-progress', 'summary-bar', 'summary-hint', 'chart', 'chart-modes',
                'accounts-list', 'btn-add-account', 'btn-add-tx', 'btn-topup',
                'btn-toggle-filters', 'filters', 'f-min', 'f-max', 'f-cat', 'f-from',
                'f-to', 'btn-reset-filters', 'list-count', 'tx-head', 'tx-list',
                'btn-load-earlier', 'toasts', 'btn-settings',
                'modal-onboarding', 'form-onboarding',
                'modal-tx', 'form-tx', 'tx-modal-title',
                'modal-topup', 'form-topup', 'topup-hint',
                'modal-account', 'form-account',
                'modal-settings', 'settings-currency', 'settings-sounds',
                'settings-volume', 'settings-volume-value', 'settings-volume-field',
                'modal-confirm', 'confirm-title', 'confirm-text', 'confirm-yes',
                'btn-export', 'btn-import', 'import-file',
            ];
            ids.forEach((id) => { this.els[id] = document.getElementById(id); });
        },

        populateStaticSelects() {
            const currencyOptions = Object.keys(Config.CURRENCIES).map((code) => {
                const c = Config.CURRENCIES[code];
                return '<option value="' + code + '">' + escapeHtml(c.label) + ' (' + c.symbol + ')</option>';
            }).join('');

            $$('[data-currency-select]').forEach((sel) => {
                sel.innerHTML = currencyOptions;
                sel.value = Config.DEFAULT_CURRENCY;
            });
            this.els['settings-currency'].innerHTML = currencyOptions;

            const catOptions = Config.EXPENSE_CATEGORIES
                .map((c) => '<option value="' + escapeHtml(c) + '">' + escapeHtml(c) + '</option>')
                .join('');
            this.els['form-tx'].elements.category.innerHTML = catOptions;

            this.els['f-cat'].innerHTML = '<option value="">Все категории</option>' + catOptions;
        },

        /* ---------- События ---------- */

        wireEvents() {
            // Кнопки топ-бара / действий
            this.els['btn-settings'].addEventListener('click', () => this.openSettingsModal());
            this.els['btn-add-tx'].addEventListener('click', () => this.openTxModal(null));
            this.els['btn-topup'].addEventListener('click', () => this.openTopupModal());
            this.els['btn-add-account'].addEventListener('click', () => this.openAccountModal());
            this.els['btn-toggle-filters'].addEventListener('click', () => {
                const f = this.els['filters'];
                f.hidden = !f.hidden;
            });

            // Фильтры
            ['f-min', 'f-max', 'f-cat', 'f-from', 'f-to'].forEach((id) => {
                this.els[id].addEventListener('input', () => { this.readFilters(); this.renderChart(); this.renderTxList(); });
                this.els[id].addEventListener('change', () => { this.readFilters(); this.renderChart(); this.renderTxList(); });
            });
            this.els['btn-reset-filters'].addEventListener('click', () => {
                this.els['f-min'].value = '';
                this.els['f-max'].value = '';
                this.els['f-cat'].value = '';
                this.els['f-from'].value = '';
                this.els['f-to'].value = '';
                this.readFilters();
                this.renderChart();
                this.renderTxList();
            });

            // Сортировка
            $$('.tx-sort', this.els['tx-head']).forEach((btn) => {
                btn.addEventListener('click', () => {
                    const field = btn.dataset.sort;
                    const s = this.sort;
                    if (s.field === field) {
                        s.dir = s.dir === 'asc' ? 'desc' : 'asc';
                    } else {
                        s.field = field;
                        s.dir = 'asc';
                    }
                    this.updateSortHeaders();
                    this.renderTxList();
                });
            });

            // Режим графика
            $$('.seg__btn', this.els['chart-modes']).forEach((btn) => {
                btn.addEventListener('click', () => Store.setChartMode(btn.dataset.mode));
            });

            // Кнопка «загрузить раньше»
            this.els['btn-load-earlier'].addEventListener('click', () => {
                const key = this.els['btn-load-earlier'].dataset.month;
                if (key) {
                    this.loadedMonths.add(key);
                    this.renderTxList();
                }
            });

            // Чипы и список счетов
            this.els['account-chips'].addEventListener('click', (e) => {
                const chip = e.target.closest('.chip');
                if (chip && chip.dataset.id) Store.setCurrentAccount(chip.dataset.id);
            });
            this.els['accounts-list'].addEventListener('click', (e) => this.onAccountClick(e));

            // Список транзакций
            this.els['tx-list'].addEventListener('click', (e) => this.onTxAction(e));

            // Универсальные обработчики закрытия модалок
            document.body.addEventListener('click', (e) => {
                const closeBtn = e.target.closest('[data-close]');
                if (closeBtn) {
                    const modal = closeBtn.closest('.modal');
                    if (modal) {
                        if (modal.id === 'modal-confirm' && this._confirmResolve) {
                            this._confirmResolve(false);
                            this._confirmResolve = null;
                        }
                        this.closeModal(modal.id);
                    }
                    return;
                }
                if (e.target.classList && e.target.classList.contains('modal') &&
                    !e.target.classList.contains('modal--locked')) {
                    if (e.target.id === 'modal-confirm' && this._confirmResolve) {
                        this._confirmResolve(false);
                        this._confirmResolve = null;
                    }
                    this.closeModal(e.target.id);
                }
            });

            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    const open = $$('.modal').find((m) => !m.hidden && !m.classList.contains('modal--locked'));
                    if (open) {
                        if (open.id === 'modal-confirm' && this._confirmResolve) {
                            this._confirmResolve(false);
                            this._confirmResolve = null;
                        }
                        this.closeModal(open.id);
                    }
                }
            });

            // Окно ресайза — перерисовать график
            window.addEventListener('resize', Utils.debounce(() => this.renderChart(), 150));

            // Формы
            this.els['form-onboarding'].addEventListener('submit', (e) => this.onOnboardingSubmit(e));
            this.els['form-tx'].addEventListener('submit', (e) => this.onTxSubmit(e));
            this.els['form-topup'].addEventListener('submit', (e) => this.onTopupSubmit(e));
            this.els['form-account'].addEventListener('submit', (e) => this.onAccountSubmit(e));

            // Подтверждение
            this.els['confirm-yes'].addEventListener('click', () => {
                if (this._confirmResolve) { this._confirmResolve(true); this._confirmResolve = null; }
                this.closeModal('modal-confirm');
            });

            // Настройки
            this.els['settings-currency'].addEventListener('change', async (e) => {
                const acc = Store.getCurrentAccount();
                if (!acc) return;
                await Store.updateAccountCurrency(acc.id, e.target.value);
                this.toast('Валюта изменена', 'success');
            });

            // переключатель звуков
            this.els['settings-sounds'].addEventListener('change', (e) => {
                window.App.Sounds.setEnabled(e.target.checked);
                this.els['settings-volume-field'].style.opacity = e.target.checked ? '1' : '.4';
                this.els['settings-volume'].disabled = !e.target.checked;
                if (e.target.checked) window.App.Sounds.play('success');
            });

            // ползунок громкости
            this.els['settings-volume'].addEventListener('input', (e) => {
                const v = parseInt(e.target.value, 10) || 0;
                this.els['settings-volume-value'].textContent = v + '%';
                window.App.Sounds.setVolume(v / 100);
            });
            this.els['settings-volume'].addEventListener('change', () => {
                // Превью звука только при отпускании ползунка — чтобы не спамить.
                window.App.Sounds.play('click');
            });

            // Экспорт / импорт
            this.els['btn-export'].addEventListener('click', () => this.onExport());
            this.els['btn-import'].addEventListener('click', () => this.els['import-file'].click());
            this.els['import-file'].addEventListener('change', (e) => this.onImportFile(e));
        },

        /* ---------- Рендер ---------- */

        renderAll() {
            const acc = Store.getCurrentAccount();
            const curId = acc ? acc.id : null;

            if (this._prevAccountId !== curId) {
                this._prevAccountId = curId;
                this.initLoadedMonths();
            }

            this.renderChips();
            this.renderSummary();
            this.renderAccountsList();
            this.renderChart();
            this.renderTxList();
            this.updateSortHeaders();
            this.syncChartModeButtons();
            this.updateAddButtons();
        },

        updateAddButtons() {
            const acc = Store.getCurrentAccount();
            const isSavings = acc && acc.type === 'savings';
            const addTxBtn = this.els['btn-add-tx'];
            const topupBtn = this.els['btn-topup'];
            addTxBtn.hidden = !!isSavings;
            topupBtn.textContent = isSavings ? 'Внести накопление' : 'Пополнить бюджет';
        },

        syncChartModeButtons() {
            const mode = Store.state.settings.chartMode;
            $$('.seg__btn', this.els['chart-modes']).forEach((btn) => {
                btn.classList.toggle('is-active', btn.dataset.mode === mode);
            });
        },

        renderChips() {
            const { accounts, currentAccountId } = Store.state;
            const html = accounts.map((a) => {
                const active = a.id === currentAccountId;
                const dotCls = a.type === 'savings' ? 'chip__dot chip__dot--savings' : 'chip__dot';
                return '<button class="chip ' + (active ? 'is-active' : '') + '" data-id="' + escapeHtml(a.id) + '">' +
                    '<span class="' + dotCls + '"></span>' + escapeHtml(a.name) +
                    '</button>';
            }).join('');
            this.els['account-chips'].innerHTML = html;
        },

        renderSummary() {
            const acc = Store.getCurrentAccount();
            const statsEl = this.els['summary-stats'];
            const badgeEl = this.els['summary-badge'];
            const hintEl = this.els['summary-hint'];
            const bar = this.els['summary-bar'];
            const progress = this.els['summary-progress'];

            if (!acc) {
                this.els['summary-title'].textContent = 'Обзор';
                statsEl.innerHTML = '';
                badgeEl.textContent = '';
                hintEl.textContent = '';
                bar.style.width = '0%';
                progress.hidden = true;
                return;
            }

            this.els['summary-title'].textContent = acc.name;
            badgeEl.textContent = acc.type === 'savings' ? 'Накопительный' : 'Обычный';
            badgeEl.classList.toggle('badge--green', acc.type === 'savings');

            const cur = acc.currency;
            const s = Store.getAccountSummary(acc.id);

            if (acc.type === 'savings') {
                const depositsCount = Store.getAccountTransactions(acc.id)
                    .filter((t) => t.type === 'topup').length;
                statsEl.innerHTML =
                    statCard('Накоплено', formatMoney(s.total, cur), 'stat--accent') +
                    statCard('Взносов', String(depositsCount), '');
                progress.hidden = true;
                hintEl.textContent = 'Пополняйте счёт, чтобы откладывать средства.';
                return;
            }

            const pct = s.total > 0 ? Math.min(100, (s.spent / s.total) * 100) : 0;
            const remainingCls = s.remaining > 0 ? 'stat--accent' : 'stat--danger';

            statsEl.innerHTML =
                statCard('Бюджет', formatMoney(s.total, cur), '') +
                statCard('Потрачено', formatMoney(s.spent, cur), '') +
                statCard('Остаток', formatMoney(s.remaining, cur), remainingCls);

            progress.hidden = false;
            bar.style.width = pct + '%';
            bar.classList.toggle('is-danger', pct >= 90);

            if (s.total === 0) {
                hintEl.textContent = 'Пополните бюджет, чтобы начать учитывать расходы.';
            } else if (s.remaining <= 0) {
                hintEl.textContent = 'Бюджет полностью израсходован.';
            } else if (s.remaining < s.total * 0.1) {
                hintEl.textContent = 'Остаток бюджета подходит к концу.';
            } else {
                hintEl.textContent = '';
            }
        },

        renderAccountsList() {
            const { accounts, currentAccountId } = Store.state;
            const el = this.els['accounts-list'];
            if (!accounts.length) {
                el.innerHTML = '<div class="muted">Нет счетов</div>';
                return;
            }
            el.innerHTML = accounts.map((a) => {
                const active = a.id === currentAccountId;
                const s = Store.getAccountSummary(a.id);
                const balance = a.type === 'savings' ? s.total : s.remaining;
                const dotCls = a.type === 'savings' ? 'chip__dot chip__dot--savings' : 'chip__dot';
                const delBtn = accounts.length > 1
                    ? '<button class="tx-act tx-act--del" data-act="del" title="Удалить счёт">✕</button>'
                    : '';
                const typeLabel = a.type === 'savings' ? 'Накопительный' : 'Обычный';
                return (
                    '<div class="account ' + (active ? 'is-active' : '') + '" data-id="' + escapeHtml(a.id) + '">' +
                    '<div class="account__main">' +
                    '<div class="account__name"><span class="' + dotCls + '"></span>' + escapeHtml(a.name) + '</div>' +
                    '<div class="account__balance">' + formatMoney(balance, a.currency) + ' · ' + typeLabel + '</div>' +
                    '</div>' +
                    '<div class="account__actions">' + delBtn + '</div>' +
                    '</div>'
                );
            }).join('');
        },

        renderChart() {
            const acc = Store.getCurrentAccount();
            const canvas = this.els['chart'];
            if (!acc) {
                Chart.drawChart(canvas, [], { mode: 'hbar' });
                return;
            }
            const mode = Store.state.settings.chartMode;
            const expenses = this.getFilteredTransactions().filter((t) => t.type === 'expense');

            if (mode === 'category') {
                const byCat = new Map();
                for (const t of expenses) {
                    const cat = t.category || 'Без категории';
                    byCat.set(cat, (byCat.get(cat) || 0) + t.amount);
                }
                const data = Array.from(byCat.entries())
                    .map(([label, value]) => ({ label, value }))
                    .sort((a, b) => b.value - a.value)
                    .slice(0, 8);
                Chart.drawChart(canvas, data, {
                    mode: 'hbar',
                    format: (v) => formatMoney(v, acc.currency),
                });
            } else {
                const byMonth = new Map();
                for (const t of expenses) {
                    const k = monthKey(t.date);
                    byMonth.set(k, (byMonth.get(k) || 0) + t.amount);
                }
                const keys = Array.from(byMonth.keys()).sort().slice(-6);
                const data = keys.map((k) => ({ label: shortMonth(k), value: byMonth.get(k) }));
                Chart.drawChart(canvas, data, {
                    mode: 'vbar',
                    format: (v) => formatMoney(v, acc.currency),
                });
            }
        },

        renderTxList() {
            const acc = Store.getCurrentAccount();
            const list = this.els['tx-list'];
            const countEl = this.els['list-count'];
            const loadBtn = this.els['btn-load-earlier'];

            if (!acc) {
                list.innerHTML = '<div class="tx-empty">Создайте счёт, чтобы начать</div>';
                countEl.textContent = '';
                loadBtn.hidden = true;
                return;
            }

            const txs = this.getVisibleTransactions();
            countEl.textContent = txs.length + ' ' + pluralRecords(txs.length);

            const groups = this.groupByMonth(txs);
            if (!groups.length) {
                const msg = this.hasActiveFilters()
                    ? 'Нет записей по заданным фильтрам'
                    : 'Пока нет записей за этот период';
                list.innerHTML = '<div class="tx-empty">' + msg + '</div>';
                this.renderLoadEarlier();
                return;
            }

            const cur = acc.currency;
            list.innerHTML = groups.map(([key, items]) => {
                const sorted = this.sortTransactions(items.slice());
                const monthExpense = sorted
                    .filter((t) => t.type === 'expense')
                    .reduce((s, t) => s + t.amount, 0);
                const header = '<div class="tx-month">' +
                    '<span>' + escapeHtml(monthLabel(key)) + '</span>' +
                    '<span class="tx-month__total">−' + formatMoney(monthExpense, cur) + '</span>' +
                    '</div>';
                return header + sorted.map((t) => this.renderTxRow(t, cur)).join('');
            }).join('');

            this.renderLoadEarlier();
        },

        renderLoadEarlier() {
            const btn = this.els['btn-load-earlier'];
            if (this.hasActiveFilters()) { btn.hidden = true; return; }

            const acc = Store.getCurrentAccount();
            if (!acc || !this.loadedMonths.size) { btn.hidden = true; return; }

            const oldest = Array.from(this.loadedMonths).sort()[0];
            const olderMonths = new Set();
            for (const t of Store.getAccountTransactions(acc.id)) {
                const k = monthKey(t.date);
                if (k < oldest) olderMonths.add(k);
            }
            if (!olderMonths.size) { btn.hidden = true; return; }

            const sorted = Array.from(olderMonths).sort();
            const target = sorted[sorted.length - 1];
            btn.hidden = false;
            btn.dataset.month = target;
            btn.textContent = 'Загрузить за ' + monthLabel(target);
        },

        renderTxRow(t, currency) {
            const isIncome = t.type === 'topup';
            const sign = isIncome ? '+' : '−';
            const amountCls = isIncome ? 'tx-row__amount--pos' : 'tx-row__amount--neg';
            const cat = t.category || (isIncome ? 'Пополнение' : '—');
            const editBtn = isIncome
                ? ''
                : '<button class="tx-act" data-act="edit" title="Редактировать" aria-label="Редактировать">✎</button>';
            return (
                '<div class="tx-row" data-id="' + escapeHtml(t.id) + '">' +
                '<div class="tx-row__name" title="' + escapeHtml(t.name) + '">' + escapeHtml(t.name) + '</div>' +
                '<div class="tx-row__cat">' + escapeHtml(cat) + '</div>' +
                '<div class="tx-row__amount ' + amountCls + '">' + sign + ' ' + formatMoney(t.amount, currency) + '</div>' +
                '<div class="tx-row__date">' + formatDate(t.date) + '</div>' +
                '<div class="tx-row__actions">' +
                editBtn +
                '<button class="tx-act tx-act--del" data-act="del" title="Удалить" aria-label="Удалить">✕</button>' +
                '</div>' +
                '</div>'
            );
        },

        updateSortHeaders() {
            const s = this.sort;
            $$('.tx-sort').forEach((btn) => {
                const f = btn.dataset.sort;
                btn.classList.toggle('is-active', s.field === f);
                const arrow = btn.querySelector('.arrow');
                if (arrow) arrow.textContent = s.field === f ? (s.dir === 'asc' ? '▲' : '▼') : '';
            });
        },

        /* ---------- Данные для отображения ---------- */

        initLoadedMonths() {
            this.loadedMonths = new Set();
            const acc = Store.getCurrentAccount();
            if (!acc) return;
            const txs = Store.getAccountTransactions(acc.id);
            if (!txs.length) {
                this.loadedMonths.add(monthKey(new Date()));
                return;
            }
            const latest = txs.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
            this.loadedMonths.add(monthKey(latest.date));
        },

        hasActiveFilters() {
            const f = this.filters;
            return f.min != null || f.max != null || !!f.category || !!f.from || !!f.to;
        },

        matchFilters(t) {
            const f = this.filters;
            if (f.min != null && t.amount < f.min) return false;
            if (f.max != null && t.amount > f.max) return false;
            if (f.category && t.category !== f.category) return false;
            const d = new Date(t.date);
            if (f.from) {
                const from = new Date(f.from + 'T00:00:00');
                if (d < from) return false;
            }
            if (f.to) {
                const to = new Date(f.to + 'T23:59:59.999');
                if (d > to) return false;
            }
            return true;
        },

        readFilters() {
            const val = (id) => {
                const v = this.els[id].value;
                return v === '' ? null : v;
            };
            const num = (v) => (v == null ? null : parseFloat(v));
            this.filters = {
                min: num(val('f-min')),
                max: num(val('f-max')),
                category: this.els['f-cat'].value || '',
                from: val('f-from'),
                to: val('f-to'),
            };
        },

        getFilteredTransactions() {
            const acc = Store.getCurrentAccount();
            if (!acc) return [];
            const all = Store.getAccountTransactions(acc.id);
            if (!this.hasActiveFilters()) return all.slice();
            return all.filter((t) => this.matchFilters(t));
        },

        getVisibleTransactions() {
            const acc = Store.getCurrentAccount();
            if (!acc) return [];
            if (this.hasActiveFilters()) return this.getFilteredTransactions();
            return Store.getAccountTransactions(acc.id)
                .filter((t) => this.loadedMonths.has(monthKey(t.date)));
        },

        groupByMonth(txs) {
            const map = new Map();
            for (const t of txs) {
                const k = monthKey(t.date);
                if (!map.has(k)) map.set(k, []);
                map.get(k).push(t);
            }
            return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
        },

        sortTransactions(txs) {
            const { field, dir } = this.sort;
            if (!field) return txs.sort((a, b) => b.date.localeCompare(a.date));
            const m = dir === 'desc' ? -1 : 1;
            return txs.sort((a, b) => {
                if (field === 'name') return m * a.name.localeCompare(b.name, 'ru');
                if (field === 'amount') return m * (a.amount - b.amount);
                return 0;
            });
        },

        /* ---------- Модальные окна ---------- */

        openModal(id) {
            const el = document.getElementById(id);
            if (!el) return;
            el.hidden = false;
            document.body.classList.add('modal-open');
        },

        closeModal(id) {
            const el = document.getElementById(id);
            if (!el) return;
            el.hidden = true;
            if (!$$('.modal').some((m) => !m.hidden)) {
                document.body.classList.remove('modal-open');
            }
        },

        openTxModal(tx) {
            const form = this.els['form-tx'];
            this.editingTxId = tx ? tx.id : null;
            this.els['tx-modal-title'].textContent = tx ? 'Редактировать расход' : 'Новый расход';
            this.hideFormError(form);

            if (tx) {
                form.elements.name.value = tx.name || '';
                form.elements.category.value = tx.category || Config.EXPENSE_CATEGORIES[0];
                form.elements.amount.value = tx.amount;
            } else {
                form.reset();
                form.elements.category.value = Config.EXPENSE_CATEGORIES[0];
            }
            this.openModal('modal-tx');
            setTimeout(() => form.elements.name.focus(), 60);
        },

        openTopupModal() {
            const acc = Store.getCurrentAccount();
            if (!acc) return;
            const s = Store.getAccountSummary(acc.id);
            const form = this.els['form-topup'];
            form.reset();
            this.hideFormError(form);

            const hint = this.els['topup-hint'];
            if (acc.type === 'savings') {
                this.els['modal-topup'].querySelector('.modal__title').textContent = 'Внести накопление';
                hint.textContent = 'Текущие накопления: ' + formatMoney(s.total, acc.currency);
            } else {
                this.els['modal-topup'].querySelector('.modal__title').textContent = 'Пополнить бюджет';
                hint.textContent = 'Остаток: ' + formatMoney(s.remaining, acc.currency) +
                    ' из ' + formatMoney(s.total, acc.currency);
            }
            this.openModal('modal-topup');
            setTimeout(() => form.elements.amount.focus(), 60);
        },

        openAccountModal() {
            const form = this.els['form-account'];
            form.reset();
            form.elements.currency.value = Config.DEFAULT_CURRENCY;
            form.elements.type.value = 'regular';
            form.elements.initial.value = 0;
            this.hideFormError(form);
            this.openModal('modal-account');
            setTimeout(() => form.elements.name.focus(), 60);
        },

        openSettingsModal() {
            const acc = Store.getCurrentAccount();
            if (!acc) return;

            const Sounds = window.App.Sounds;
            this.els['settings-currency'].value = acc.currency;
            this.els['settings-sounds'].checked = Sounds.isEnabled();

            const volPct = Math.round(Sounds.getVolume() * 100);
            this.els['settings-volume'].value = volPct;
            this.els['settings-volume-value'].textContent = volPct + '%';
            this.els['settings-volume'].disabled = !Sounds.isEnabled();
            this.els['settings-volume-field'].style.opacity = Sounds.isEnabled() ? '1' : '.4';

            this.openModal('modal-settings');
        },

        confirmDialog(title, text) {
            return new Promise((resolve) => {
                this._confirmResolve = resolve;
                this.els['confirm-title'].textContent = title;
                this.els['confirm-text'].textContent = text;
                this.openModal('modal-confirm');
            });
        },

        /* ---------- Обработчики ---------- */

        async onAccountClick(e) {
            const accEl = e.target.closest('.account');
            if (!accEl) return;
            const id = accEl.dataset.id;
            const delBtn = e.target.closest('[data-act="del"]');

            if (delBtn) {
                const acc = Store.state.accounts.find((a) => a.id === id);
                if (!acc) return;
                const ok = await this.confirmDialog(
                    'Удалить счёт?',
                    'Счёт «' + acc.name + '» и все его записи будут удалены безвозвратно.'
                );
                if (!ok) return;
                const res = await Store.deleteAccount(id);
                if (res.ok) this.toast('Счёт удалён', 'info');
                else this.toast(res.msg, 'error');
            } else {
                await Store.setCurrentAccount(id);
            }
        },

        async onTxAction(e) {
            const btn = e.target.closest('[data-act]');
            if (!btn) return;
            const row = btn.closest('.tx-row');
            if (!row) return;
            const id = row.dataset.id;
            const t = Store.state.transactions.find((x) => x.id === id);
            if (!t) return;

            const act = btn.dataset.act;
            if (act === 'edit') {
                this.openTxModal(t);
            } else if (act === 'del') {
                const ok = await this.confirmDialog('Удалить запись?', '«' + t.name + '» будет удалена.');
                if (!ok) return;
                await Store.deleteTransaction(id);
                this.toast('Запись удалена', 'info');
            }
        },

        async onOnboardingSubmit(e) {
            e.preventDefault();
            const form = e.target;
            const fd = new FormData(form);
            const name = String(fd.get('name') || '').trim();
            const currency = fd.get('currency');
            const budget = parseAmount(fd.get('budget'));

            if (!name) { this.showFormError(form, 'Введите название счёта'); return; }
            if (budget < 0) { this.showFormError(form, 'Сумма не может быть отрицательной'); return; }

            await Store.createAccount({ name, currency, type: 'regular', initial: budget });
            this.hideFormError(form);
            this.closeModal('modal-onboarding');
            this.toast('Счёт создан', 'success');
        },

        async onTxSubmit(e) {
            e.preventDefault();
            const form = e.target;
            const acc = Store.getCurrentAccount();
            if (!acc) return;

            const fd = new FormData(form);
            const name = String(fd.get('name') || '').trim();
            const category = fd.get('category');
            const amount = parseAmount(fd.get('amount'));

            if (!name) { this.showFormError(form, 'Введите название записи'); return; }
            if (amount <= 0) { this.showFormError(form, 'Сумма должна быть больше нуля'); return; }

            const summary = Store.getAccountSummary(acc.id);
            const editingId = this.editingTxId;

            if (editingId) {
                const old = Store.state.transactions.find((t) => t.id === editingId);
                if (!old) { this.showFormError(form, 'Запись не найдена'); return; }
                const otherSpent = summary.spent - (old.type === 'expense' ? old.amount : 0);
                const newRemaining = summary.total - otherSpent - amount;
                if (newRemaining < 0) {
                    this.showFormError(form, 'Сумма всех расходов превысит бюджет');
                    return;
                }
                await Store.updateTransaction(editingId, { name, category, amount });
                this.toast('Запись обновлена', 'success');
            } else {
                if (amount > summary.remaining) {
                    this.showFormError(form, 'Сумма расхода превышает оставшийся бюджет (' +
                        formatMoney(summary.remaining, acc.currency) + ')');
                    return;
                }
                const threshold = Math.max(
                    summary.total * Config.SMALL_REMAINING_PCT,
                    Config.SMALL_REMAINING_MIN_ABS
                );
                if (summary.remaining - amount < threshold) {
                    this.showFormError(form,
                        'После расхода оставшаяся сумма будет слишком маленькой. Пополните бюджет.');
                    return;
                }
                await Store.addTransaction({
                    accountId: acc.id,
                    type: 'expense',
                    name, category, amount,
                    date: new Date().toISOString(),
                });
                this.toast('Расход добавлен', 'success');
            }

            this.editingTxId = null;
            this.hideFormError(form);
            this.closeModal('modal-tx');
        },

        async onTopupSubmit(e) {
            e.preventDefault();
            const form = e.target;
            const acc = Store.getCurrentAccount();
            if (!acc) return;

            const amount = parseAmount(new FormData(form).get('amount'));
            if (amount <= 0) { this.showFormError(form, 'Сумма должна быть больше нуля'); return; }

            await Store.addTransaction({
                accountId: acc.id,
                type: 'topup',
                name: acc.type === 'savings' ? 'Взнос' : 'Пополнение бюджета',
                category: null,
                amount,
                date: new Date().toISOString(),
            });

            this.hideFormError(form);
            this.closeModal('modal-topup');
            this.toast(acc.type === 'savings' ? 'Взнос добавлен' : 'Бюджет пополнен', 'success');
        },

        async onAccountSubmit(e) {
            e.preventDefault();
            const form = e.target;
            const fd = new FormData(form);
            const name = String(fd.get('name') || '').trim();
            const type = fd.get('type');
            const currency = fd.get('currency');
            const initial = parseAmount(fd.get('initial'));

            if (!name) { this.showFormError(form, 'Введите название'); return; }
            if (initial < 0) { this.showFormError(form, 'Сумма не может быть отрицательной'); return; }

            const acc = await Store.createAccount({ name, type, currency, initial });
            await Store.setCurrentAccount(acc.id);
            this.hideFormError(form);
            this.closeModal('modal-account');
            this.toast('Счёт создан', 'success');
        },

        async onExport() {
            try {
                const data = await Store.exportData();
                const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'expenses-' + new Date().toISOString().slice(0, 10) + '.json';
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(url);
                this.toast('Данные экспортированы', 'success');
            } catch (err) {
                this.toast('Ошибка экспорта: ' + err.message, 'error');
            }
        },

        async onImportFile(e) {
            const file = e.target.files && e.target.files[0];
            e.target.value = '';
            if (!file) return;

            try {
                const text = await file.text();
                const data = JSON.parse(text);
                const ok = await this.confirmDialog(
                    'Импортировать данные?',
                    'Все текущие счета и записи будут заменены данными из файла.'
                );
                if (!ok) return;
                await Store.importData(data);
                this.toast('Данные импортированы', 'success');
            } catch (err) {
                this.toast('Ошибка импорта: ' + err.message, 'error');
            }
        },

        /* ---------- Вспомогательное ---------- */

        showFormError(form, msg) {
            window.App.Sounds.play('error');   // ← добавили
            const err = form.querySelector('[data-error]');
            if (!err) return;
            err.textContent = msg;
            err.hidden = false;
        },

        hideFormError(form) {
            const err = form.querySelector('[data-error]');
            if (!err) return;
            err.textContent = '';
            err.hidden = true;
        },

        toast(message, type) {
            const Sounds = window.App.Sounds;
            if (type === 'success') Sounds.play('success');
            else if (type === 'error') Sounds.play('error');
            else if (type === 'info') Sounds.play('click');

            const el = document.createElement('div');
            el.className = 'toast' + (type ? ' toast--' + type : '');
            el.textContent = message;
            this.els['toasts'].appendChild(el);
            setTimeout(() => {
                el.style.opacity = '0';
                el.style.transition = 'opacity .25s';
                setTimeout(() => el.remove(), 260);
            }, 2600);
        },
    };

    function statCard(label, value, cls) {
        return '<div class="stat ' + (cls || '') + '">' +
            '<div class="stat__label">' + escapeHtml(label) + '</div>' +
            '<div class="stat__value">' + escapeHtml(value) + '</div>' +
            '</div>';
    }

    window.App = window.App || {};
    window.App.UI = UI;
})();