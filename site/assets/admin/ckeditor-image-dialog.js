// The dialog of the "Pontos méret" button of the image toolbar (ckeditor-image-layout.js), with the fields of the
// legacy CKEditor 4 image dialog: width and height in pixels (keeping the aspect ratio if asked, or the original
// size), the side the text wraps around the image and the spaces around it. An empty field means "not set".
const TEMPLATE = `
<form method="dialog">
    <h2 class="h5 mb-3">Kép mérete és elhelyezése</h2>
    <div class="row g-2">
        <label class="col">
            <span class="form-label d-block">Szélesség (px)</span>
            <input type="number" class="form-control" name="kmmiWidth" min="1" step="1">
        </label>
        <label class="col">
            <span class="form-label d-block">Magasság (px)</span>
            <input type="number" class="form-control" name="kmmiHeight" min="1" step="1">
        </label>
    </div>
    <div class="d-flex align-items-center justify-content-between gap-2 mt-2">
        <label class="form-check mb-0">
            <input type="checkbox" class="form-check-input" name="keepRatio" checked>
            <span class="form-check-label">Arányok megtartása</span>
        </label>
        <button type="button" class="btn btn-link p-0" data-action="natural">Eredeti méret</button>
    </div>
    <label class="d-block mt-3">
        <span class="form-label d-block">Igazítás</span>
        <select class="form-select" name="kmmiFloat">
            <option value="">Nincs</option>
            <option value="left">Balra, a szöveg körbefutja</option>
            <option value="right">Jobbra, a szöveg körbefutja</option>
        </select>
    </label>
    <div class="row g-2 mt-1">
        <label class="col">
            <span class="form-label d-block">Vízszintes térköz (px)</span>
            <input type="number" class="form-control" name="kmmiHspace" min="0" step="1">
        </label>
        <label class="col">
            <span class="form-label d-block">Függőleges térköz (px)</span>
            <input type="number" class="form-control" name="kmmiVspace" min="0" step="1">
        </label>
    </div>
    <div class="d-flex flex-wrap justify-content-end gap-2 mt-4">
        <button type="button" class="btn btn-link text-danger me-auto px-0" data-action="clear">
            Méret és elhelyezés törlése
        </button>
        <button type="button" class="btn btn-secondary" data-action="cancel">Mégse</button>
        <button type="submit" class="btn btn-primary">Mentés</button>
    </div>
</form>`;

const SIZE_KEYS = ['kmmiWidth', 'kmmiHeight', 'kmmiHspace', 'kmmiVspace'];

// A whole number of pixels from a field, or null (empty or not valid); a space of 0 pixels is no space.
function pixels(field) {
    const value = Number.parseInt(field.value, 10);

    return Number.isInteger(value) && value > 0 ? value : null;
}

/**
 * @param {Object<string, number|string|null>} layout the current values (kmmiWidth, kmmiHeight, kmmiFloat, ...)
 * @param {{width: number, height: number}|null} natural the original size of the image, if known
 * @returns {Promise<Object<string, number|string|null>|null>} the new values, or null if cancelled
 */
export function openImageLayoutDialog(layout, natural) {
    return new Promise((resolve) => {
        const dialog = document.createElement('dialog');
        dialog.className = 'kmmi-image-layout';
        dialog.innerHTML = TEMPLATE;
        const form = dialog.querySelector('form');
        const field = (name) => form.elements.namedItem(name);
        const width = field('kmmiWidth');
        const height = field('kmmiHeight');
        const keepRatio = field('keepRatio');
        const naturalButton = form.querySelector('[data-action="natural"]');

        SIZE_KEYS.forEach((key) => {
            field(key).value = layout[key] ?? '';
        });
        field('kmmiFloat').value = layout.kmmiFloat ?? '';

        // The aspect ratio kept: the original one of the image, or else the one of the current size.
        const ratio = natural
            ? natural.width / natural.height
            : (layout.kmmiWidth && layout.kmmiHeight ? layout.kmmiWidth / layout.kmmiHeight : null);
        const follow = (source, target, toTarget) => {
            source.addEventListener('input', () => {
                const value = pixels(source);
                if (keepRatio.checked && ratio && value) {
                    target.value = Math.max(1, Math.round(toTarget(value)));
                }
            });
        };
        follow(width, height, (value) => value / ratio);
        follow(height, width, (value) => value * ratio);

        if (natural) {
            naturalButton.textContent = `Eredeti méret (${natural.width} × ${natural.height} px)`;
            naturalButton.addEventListener('click', () => {
                width.value = natural.width;
                height.value = natural.height;
            });
        } else {
            naturalButton.hidden = true;
        }

        let result = null;
        const close = (value) => {
            result = value;
            dialog.close();
        };
        form.addEventListener('submit', (event) => {
            event.preventDefault();
            const values = Object.fromEntries(SIZE_KEYS.map((key) => [key, pixels(field(key))]));
            close({ ...values, kmmiFloat: field('kmmiFloat').value || null });
        });
        form.querySelector('[data-action="clear"]').addEventListener('click', () => {
            close(Object.fromEntries([...SIZE_KEYS, 'kmmiFloat'].map((key) => [key, null])));
        });
        form.querySelector('[data-action="cancel"]').addEventListener('click', () => close(null));
        dialog.addEventListener('close', () => {
            dialog.remove();
            resolve(result);
        });

        document.body.append(dialog);
        dialog.showModal();
        width.focus();
    });
}
