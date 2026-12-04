(function () {
    'use strict';

    /* ---------- Пресеты звуков ---------- */
    /* Каждая нота: { f — частота (Гц), d — длительность (с),
       v — громкость (0..1), type — форма волны, delay — задержка старта } */

    const PRESETS = {
        // базовый клик
        click: {
            notes: [{ f: 880, d: 0.04, v: 0.05, type: 'sine' }],
        },
        // переключатели (фильтры, режимы графика)
        toggle: {
            notes: [
                { f: 660, d: 0.05, v: 0.05, type: 'triangle' },
                { f: 990, d: 0.05, v: 0.05, type: 'triangle', delay: 0.05 },
            ],
        },
        // открытие / закрытие (модалки, кнопки [data-close])
        close: {
            notes: [
                { f: 780, d: 0.05, v: 0.04, type: 'sine' },
                { f: 520, d: 0.06, v: 0.04, type: 'sine', delay: 0.04 },
            ],
        },
        // добавление (расход, счёт)
        add: {
            notes: [
                { f: 523, d: 0.07, v: 0.06, type: 'sine' },
                { f: 659, d: 0.07, v: 0.06, type: 'sine', delay: 0.06 },
                { f: 784, d: 0.11, v: 0.06, type: 'sine', delay: 0.12 },
            ],
        },
        // удаление (счёт, запись, кнопка подтверждения)
        delete: {
            notes: [
                { f: 330, d: 0.08, v: 0.07, type: 'sawtooth' },
                { f: 220, d: 0.16, v: 0.07, type: 'sawtooth', delay: 0.07 },
            ],
        },
        // успех (тост)
        success: {
            notes: [
                { f: 660, d: 0.08, v: 0.05, type: 'triangle' },
                { f: 880, d: 0.12, v: 0.05, type: 'triangle', delay: 0.06 },
            ],
        },
        // ошибка (тост, валидация формы)
        error: {
            notes: [
                { f: 220, d: 0.14, v: 0.07, type: 'square' },
                { f: 165, d: 0.18, v: 0.07, type: 'square', delay: 0.12 },
            ],
        },
        // звон монеты (пополнение бюджета / взнос)
        coin: {
            notes: [
                { f: 988, d: 0.06, v: 0.06, type: 'square' },
                { f: 1319, d: 0.14, v: 0.06, type: 'square', delay: 0.05 },
            ],
        },
        // загрузка / импорт / экспорт
        load: {
            notes: [
                { f: 440, d: 0.05, v: 0.05, type: 'sine' },
                { f: 660, d: 0.07, v: 0.05, type: 'sine', delay: 0.05 },
            ],
        },
        // сортировка
        sort: {
            notes: [{ f: 700, d: 0.05, v: 0.045, type: 'triangle' }],
        },
        // переключение счёта / чипа
        switch: {
            notes: [
                { f: 600, d: 0.05, v: 0.05, type: 'sine' },
                { f: 900, d: 0.05, v: 0.05, type: 'sine', delay: 0.05 },
            ],
        },
        // настройки
        settings: {
            notes: [
                { f: 880, d: 0.05, v: 0.05, type: 'sine' },
                { f: 1100, d: 0.05, v: 0.05, type: 'sine', delay: 0.06 },
            ],
        },
        // редактирование
        edit: {
            notes: [
                { f: 740, d: 0.05, v: 0.05, type: 'triangle' },
                { f: 990, d: 0.06, v: 0.05, type: 'triangle', delay: 0.05 },
            ],
        },
        // сброс фильтров
        reset: {
            notes: [
                { f: 500, d: 0.04, v: 0.045, type: 'sine' },
                { f: 350, d: 0.06, v: 0.045, type: 'sine', delay: 0.04 },
            ],
        },
    };

    const STORAGE_KEY = 'expenses.sounds.enabled';
    const VOLUME_KEY = 'expenses.sounds.volume';
    const DEFAULT_VOLUME = 0.6;

    const Sounds = {
        ctx: null,
        master: null,
        enabled: localStorage.getItem(STORAGE_KEY) !== '0',
        volume: (() => {
            const v = parseFloat(localStorage.getItem(VOLUME_KEY));
            return isNaN(v) ? DEFAULT_VOLUME : Math.max(0, Math.min(1, v));
        })(),

        _ensure() {
            if (!this.ctx) {
                const Ctx = window.AudioContext || window.webkitAudioContext;
                if (!Ctx) return null;
                this.ctx = new Ctx();
                this.master = this.ctx.createGain();
                this.master.gain.value = this.volume;
                this.master.connect(this.ctx.destination);
            }
            if (this.ctx.state === 'suspended') {
                this.ctx.resume().catch(() => { });
            }
            return this.ctx;
        },

        setEnabled(v) {
            this.enabled = !!v;
            localStorage.setItem(STORAGE_KEY, this.enabled ? '1' : '0');
        },

        isEnabled() { return this.enabled; },

        setVolume(v) {
            v = Number(v);
            if (isNaN(v)) v = DEFAULT_VOLUME;
            this.volume = Math.max(0, Math.min(1, v));
            localStorage.setItem(VOLUME_KEY, String(this.volume));
            if (this.master) {
                const now = this.ctx.currentTime;
                this.master.gain.cancelScheduledValues(now);
                this.master.gain.setTargetAtTime(this.volume, now, 0.02);
            }
        },

        getVolume() { return this.volume; },

        play(name) {
            if (!this.enabled) return;
            const preset = PRESETS[name] || PRESETS.click;
            const ctx = this._ensure();
            if (!ctx) return;

            const now = ctx.currentTime;

            preset.notes.forEach((n) => {
                const start = now + (n.delay || 0);
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();

                osc.type = n.type || 'sine';
                osc.frequency.setValueAtTime(n.f, start);

                const vol = n.v != null ? n.v : 0.05;
                gain.gain.setValueAtTime(0.0001, start);
                gain.gain.exponentialRampToValueAtTime(vol, start + 0.006);
                gain.gain.exponentialRampToValueAtTime(0.0001, start + n.d);

                osc.connect(gain);
                gain.connect(this.master);

                osc.start(start);
                osc.stop(start + n.d + 0.03);
            });
        },


        attach() {
            // Делегированный обработчик клика (фаза захвата — срабатывает раньше UI).
            document.addEventListener('click', (e) => {
                // Клик по подложке модального окна — считаем «закрыть».
                if (e.target.classList &&
                    e.target.classList.contains('modal') &&
                    !e.target.classList.contains('modal--locked')) {
                    this.play('close');
                    return;
                }

                const el = e.target.closest(
                    'button, .chip, .account, .seg__btn, .tx-sort, .tx-act, [data-close]'
                );
                if (!el) return;
                if (el.disabled) return;

                this.play(this._soundFor(el));
            }, true);
        },
    };

    window.App = window.App || {};
    window.App.Sounds = Sounds;
})();