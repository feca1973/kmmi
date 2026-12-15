import { formField, openFormDialog } from './ckeditor-dialog.js';

// The dialog of the "Szélesség" button of the table toolbar (ckeditor-table-width.js): automatic (no width), the full
// width of the text (100%), or a width in pixels or percent, as the width field of the legacy CKEditor 4 table dialog.
const TEMPLATE = `
<form method="dialog">
    <h2 class="h5 mb-3">Táblázat szélessége</h2>
    <label class="form-check">
        <input type="radio" class="form-check-input" name="mode" value="">
        <span class="form-check-label">Automatikus (a tartalomhoz igazodik)</span>
    </label>
    <label class="form-check">
        <input type="radio" class="form-check-input" name="mode" value="full">
        <span class="form-check-label">Teljes szélesség (100%)</span>
    </label>
    <label class="form-check">
        <input type="radio" class="form-check-input" name="mode" value="custom">
        <span class="form-check-label">Egyedi szélesség</span>
    </label>
    <div class="d-flex gap-2 ms-4 mt-1">
        <input type="number" class="form-control w-auto" name="amount" min="1" step="any" aria-label="Szélesség">
        <select class="form-select w-auto" name="unit" aria-label="Mértékegység">
            <option value="px">px</option>
            <option value="%">%</option>
        </select>
    </div>
    <div class="d-flex justify-content-end gap-2 mt-4">
        <button type="button" class="btn btn-secondary" data-action="cancel">Mégse</button>
        <button type="submit" class="btn btn-primary">Mentés</button>
    </div>
</form>`;

const FULL = '100%';
const LENGTH = /^(\d+(?:\.\d+)?)([a-z%]+)$/;

/**
 * @param {string|null} width the current width of the table (a CSS length, e.g. "480px", "100%"), or null
 * @returns {Promise<{width: string|null}|null>} the new width (null: automatic), or null if cancelled
 */
export function openTableWidthDialog(width) {
    const setup = (form) => {
        const mode = (value) => form.querySelector(`input[name="mode"][value="${value}"]`);
        const amount = formField(form, 'amount');
        const unit = formField(form, 'unit');
        const custom = width && width !== FULL ? LENGTH.exec(width) : null;
        if (custom) {
            // A legacy width in another unit (e.g. pt) is offered as it is.
            if (![...unit.options].some((option) => option.value === custom[2])) {
                unit.add(new Option(custom[2], custom[2]));
            }
            amount.value = custom[1];
            unit.value = custom[2];
        }
        mode(width === FULL ? 'full' : (width ? 'custom' : '')).checked = true;
        [amount, unit].forEach((input) => input.addEventListener('input', () => {
            mode('custom').checked = true;
        }));
    };
    const read = (form) => {
        const choice = form.querySelector('input[name="mode"]:checked')?.value ?? '';
        const amount = Number.parseFloat(formField(form, 'amount').value);
        if (choice === 'full') {
            return { width: FULL };
        }
        if (choice === 'custom' && amount > 0) {
            return { width: `${amount}${formField(form, 'unit').value}` };
        }

        return { width: null };
    };

    return openFormDialog(TEMPLATE, setup, read);
}
