// A modal dialog of the editor buttons (a form in a native <dialog>, styled by `dialog.kmmi-dialog` in admin.css). The
// form is submitted by its submit button; a button with data-action="cancel" (and the Escape key) closes it with null.

/**
 * @param {string} template the HTML of the dialog: a <form method="dialog"> with the fields and the buttons
 * @param {(form: HTMLFormElement, close: (result: *) => void) => void} setup fills the fields and adds the handlers
 * @param {(form: HTMLFormElement) => *} read the result of the submitted form
 * @returns {Promise<*>} the result, or null if the dialog was cancelled
 */
export function openFormDialog(template, setup, read) {
    return new Promise((resolve) => {
        const dialog = document.createElement('dialog');
        dialog.className = 'kmmi-dialog';
        dialog.innerHTML = template;
        const form = dialog.querySelector('form');

        let result = null;
        const close = (value) => {
            result = value;
            dialog.close();
        };
        form.addEventListener('submit', (event) => {
            event.preventDefault();
            close(read(form));
        });
        form.querySelectorAll('[data-action="cancel"]').forEach((button) => {
            button.addEventListener('click', () => close(null));
        });
        dialog.addEventListener('close', () => {
            dialog.remove();
            resolve(result);
        });
        setup(form, close);

        document.body.append(dialog);
        dialog.showModal();
        form.querySelector('[autofocus]')?.focus();
    });
}

export function formField(form, name) {
    return form.elements.namedItem(name);
}
