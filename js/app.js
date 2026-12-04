(function () {
    'use strict';

    function registerServiceWorker() {
        if (!('serviceWorker' in navigator)) return;
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('sw.js', { scope: './' })
                .then((reg) => {
                    console.info('[PWA] Service Worker зарегистрирован:', reg.scope);
                })
                .catch((err) => {
                    console.warn('[PWA] Не удалось зарегистрировать SW:', err);
                });
        });
    }

    document.addEventListener('DOMContentLoaded', async () => {
        const { Store, UI, Sounds } = window.App;

        registerServiceWorker();
        Sounds.attach();
        UI.init();

        try {
            await Store.init();
            if (Store.state.accounts.length === 0) {
                UI.openModal('modal-onboarding');
            }
        } catch (err) {
            console.error('Ошибка инициализации:', err);
            UI.toast('Не удалось загрузить данные: ' + err.message, 'error');
        }
    });
})();