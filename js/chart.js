(function () {
    'use strict';

    function drawChart(canvas, data, opts) {
        opts = opts || {};
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        const W = Math.max(rect.width, 50);
        const H = Math.max(rect.height, 40);

        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);

        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);

        if (!data || !data.length) {
            ctx.fillStyle = 'rgba(255,255,255,.32)';
            ctx.font = '13px system-ui, -apple-system, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('Нет данных', W / 2, H / 2);
            return;
        }

        if (opts.mode === 'vbar') {
            drawVertical(ctx, W, H, data, opts);
        } else {
            drawHorizontal(ctx, W, H, data, opts);
        }
    }

    function drawHorizontal(ctx, W, H, data, opts) {
        const pad = { top: 8, bottom: 8, left: 8, right: 8 };
        const labelW = Math.min(120, W * 0.34);
        const gap = 6;
        const n = data.length;
        const barH = Math.max(10, Math.min(24, (H - pad.top - pad.bottom - gap * (n - 1)) / n));
        const max = Math.max.apply(null, data.map((d) => d.value).concat(1));
        const innerW = W - pad.left - pad.right - labelW;

        ctx.font = '12px system-ui, -apple-system, sans-serif';

        data.forEach((d, i) => {
            const y = pad.top + i * (barH + gap);

            ctx.fillStyle = '#8b95a8';
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            ctx.fillText(truncate(ctx, d.label, labelW - 10), pad.left + labelW - 10, y + barH / 2);

            ctx.fillStyle = 'rgba(255,255,255,.05)';
            roundRect(ctx, pad.left + labelW, y, innerW, barH, 6);
            ctx.fill();

            const valW = Math.max(2, (d.value / max) * innerW);
            const grad = ctx.createLinearGradient(pad.left + labelW, 0, pad.left + labelW + valW, 0);
            grad.addColorStop(0, d.color || '#6f8cff');
            grad.addColorStop(1, d.color2 || '#9d7bff');
            ctx.fillStyle = grad;
            roundRect(ctx, pad.left + labelW, y, valW, barH, 6);
            ctx.fill();

            if (innerW - valW > 70) {
                ctx.fillStyle = '#e9edf5';
                ctx.font = '11.5px system-ui, -apple-system, sans-serif';
                ctx.textAlign = 'right';
                const label = opts.format ? opts.format(d.value) : String(d.value);
                ctx.fillText(label, pad.left + labelW + innerW - 8, y + barH / 2);
            }
            ctx.font = '12px system-ui, -apple-system, sans-serif';
        });
    }

    function drawVertical(ctx, W, H, data, opts) {
        const pad = { top: 14, bottom: 26, left: 8, right: 8 };
        const n = data.length;
        const max = Math.max.apply(null, data.map((d) => d.value).concat(1));
        const availW = W - pad.left - pad.right;
        const slot = availW / n;
        const barW = Math.max(6, Math.min(44, slot * 0.55));
        const baseY = H - pad.bottom;

        ctx.font = '11px system-ui, -apple-system, sans-serif';

        data.forEach((d, i) => {
            const x = pad.left + i * slot + (slot - barW) / 2;
            const h = Math.max(0, (d.value / max) * (H - pad.top - pad.bottom));
            const y = baseY - h;

            const grad = ctx.createLinearGradient(0, y, 0, baseY);
            grad.addColorStop(0, d.color2 || '#9d7bff');
            grad.addColorStop(1, d.color || '#6f8cff');
            ctx.fillStyle = grad;
            roundRect(ctx, x, y, barW, h, 6);
            ctx.fill();

            ctx.fillStyle = '#8b95a8';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillText(d.label, x + barW / 2, baseY + 6);
        });
    }

    function truncate(ctx, text, maxW) {
        text = String(text);
        if (ctx.measureText(text).width <= maxW) return text;
        let s = text;
        while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
        return s + '…';
    }

    function roundRect(ctx, x, y, w, h, r) {
        if (h < 2 * r) r = h / 2;
        if (w < 2 * r) r = w / 2;
        if (r < 0) r = 0;
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
    }

    window.App = window.App || {};
    window.App.Chart = { drawChart };
})();