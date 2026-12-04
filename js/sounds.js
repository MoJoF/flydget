(function () {
  'use strict';

  /* ---------- Пресеты звуков ---------- */
  const PRESETS = {
    click:   { notes: [{ f: 880, d: 0.04, v: 0.05, type: 'sine' }] },
    toggle:  { notes: [{ f: 660, d: 0.05, v: 0.05, type: 'triangle' }, { f: 990, d: 0.05, v: 0.05, type: 'triangle', delay: 0.05 }] },
    close:   { notes: [{ f: 780, d: 0.05, v: 0.04, type: 'sine' }, { f: 520, d: 0.06, v: 0.04, type: 'sine', delay: 0.04 }] },
    add:     { notes: [{ f: 523, d: 0.07, v: 0.06, type: 'sine' }, { f: 659, d: 0.07, v: 0.06, type: 'sine', delay: 0.06 }, { f: 784, d: 0.11, v: 0.06, type: 'sine', delay: 0.12 }] },
    delete:  { notes: [{ f: 330, d: 0.08, v: 0.07, type: 'sawtooth' }, { f: 220, d: 0.16, v: 0.07, type: 'sawtooth', delay: 0.07 }] },
    success: { notes: [{ f: 660, d: 0.08, v: 0.05, type: 'triangle' }, { f: 880, d: 0.12, v: 0.05, type: 'triangle', delay: 0.06 }] },
    error:   { notes: [{ f: 220, d: 0.14, v: 0.07, type: 'square' }, { f: 165, d: 0.18, v: 0.07, type: 'square', delay: 0.12 }] },
    coin:    { notes: [{ f: 988, d: 0.06, v: 0.06, type: 'square' }, { f: 1319, d: 0.14, v: 0.06, type: 'square', delay: 0.05 }] },
    load:    { notes: [{ f: 440, d: 0.05, v: 0.05, type: 'sine' }, { f: 660, d: 0.07, v: 0.05, type: 'sine', delay: 0.05 }] },
    sort:    { notes: [{ f: 700, d: 0.05, v: 0.045, type: 'triangle' }] },
    switch:  { notes: [{ f: 600, d: 0.05, v: 0.05, type: 'sine' }, { f: 900, d: 0.05, v: 0.05, type: 'sine', delay: 0.05 }] },
    settings:{ notes: [{ f: 880, d: 0.05, v: 0.05, type: 'sine' }, { f: 1100, d: 0.05, v: 0.05, type: 'sine', delay: 0.06 }] },
    edit:    { notes: [{ f: 740, d: 0.05, v: 0.05, type: 'triangle' }, { f: 990, d: 0.06, v: 0.05, type: 'triangle', delay: 0.05 }] },
    reset:   { notes: [{ f: 500, d: 0.04, v: 0.045, type: 'sine' }, { f: 350, d: 0.06, v: 0.045, type: 'sine', delay: 0.04 }] },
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
        this.ctx.resume().catch(() => {});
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

    _soundFor(el) {
      if (el.dataset && el.dataset.sound) return el.dataset.sound;

      if (el.matches('[data-close]')) return 'close';
      if (el.id === 'confirm-yes') return 'delete';
      if (el.classList.contains('tx-act--del')) return 'delete';
      if (el.classList.contains('tx-act')) return 'edit';
      if (el.classList.contains('tx-sort')) return 'sort';
      if (el.classList.contains('seg__btn')) return 'toggle';
      if (el.classList.contains('chip')) return 'switch';
      if (el.classList.contains('icon-btn')) return 'settings';

      if (el.id === 'btn-add-tx' || el.id === 'btn-add-account') return 'add';
      if (el.id === 'btn-topup') return 'coin';
      if (el.id === 'btn-load-earlier') return 'load';
      if (el.id === 'btn-export') return 'load';
      if (el.id === 'btn-import') return 'load';
      if (el.id === 'btn-reset-filters') return 'reset';
      if (el.id === 'btn-toggle-filters') return 'toggle';
      if (el.id === 'btn-settings') return 'settings';

      if (el.closest('.account')) return 'switch';
      if (el.classList.contains('btn--danger')) return 'delete';
      if (el.classList.contains('btn--primary')) return 'add';
      if (el.classList.contains('btn')) return 'click';

      return 'click';
    },

    attach() {
      document.addEventListener('click', (e) => {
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

        // ИСПРАВЛЕНО: используем метод из объекта
        this.play(this._soundFor(el));
      }, true);
    },
  };

  window.App = window.App || {};
  window.App.Sounds = Sounds;
})();