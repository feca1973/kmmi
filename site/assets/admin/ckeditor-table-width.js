import { openTableWidthDialog } from './ckeditor-table-dialog.js';

// The width and height of a table on the <table> element, as the legacy CKEditor 4 wrote them (`<table style="width:
// 480px">`). Without this the General HTML Support would move them to the <figure class="table"> around it, where the
// table no longer gets that width on the public site. The tables saved that way are read back from the figure too.
// The TableProperties plugin (which has a width field) is not allowed by the free license key.
//
// Model attribute of the table => its style.
const STYLES = { kmmiTableWidth: 'width', kmmiTableHeight: 'height' };
const KEYS = Object.keys(STYLES);

// After the element converters of the tables (normal: 0), before the General HTML Support (low: -1000).
const UPCAST_PRIORITY = -500;

function upcast(viewName) {
    return (dispatcher) => dispatcher.on(`element:${viewName}`, (evt, data, { consumable, writer }) => {
        const table = data.modelRange?.start.nodeAfter;
        if (!table?.is('element', 'table')) {
            return;
        }
        KEYS.forEach((key) => {
            const value = data.viewItem.getStyle(STYLES[key]);
            const match = { styles: [STYLES[key]] };
            if (value && !table.hasAttribute(key) && consumable.test(data.viewItem, match)) {
                writer.setAttribute(key, value, table);
                consumable.consume(data.viewItem, match);
            }
        });
    }, { priority: UPCAST_PRIORITY });
}

// In the data the style is on the <table>; in the editing view on the figure (the widget), so that the editor shows the
// width (its own CSS makes the table as wide as the figure).
function downcast(onTable) {
    return (dispatcher) => KEYS.forEach((key) => {
        dispatcher.on(`attribute:${key}:table`, (evt, data, { consumable, mapper, writer }) => {
            if (!consumable.consume(data.item, evt.name)) {
                return;
            }
            const figure = mapper.toViewElement(data.item);
            const target = onTable
                ? [...figure.getChildren()].find((child) => child.is('element', 'table'))
                : figure;
            if (!target) {
                return;
            }
            if (data.attributeNewValue) {
                writer.setStyle(STYLES[key], data.attributeNewValue, target);
            } else {
                writer.removeStyle(STYLES[key], target);
            }
        });
    });
}

// The "Szélesség" button of the table toolbar: a dialog that sets the width of the table the selection is in.
export function tableWidthPlugin({ Plugin, Command, ButtonView }) {
    class TableWidthCommand extends Command {
        refresh() {
            const table = this.table();
            this.isEnabled = Boolean(table);
            this.value = table?.getAttribute('kmmiTableWidth') ?? null;
        }

        table() {
            return this.editor.model.document.selection.getFirstPosition()?.findAncestor('table') ?? null;
        }

        // The table is the one the selection is in, or the given one (the dialog keeps it while it is open).
        execute({ width, table = this.table() }) {
            if (!table) {
                return;
            }
            this.editor.model.change((writer) => {
                if (width) {
                    writer.setAttribute('kmmiTableWidth', width, table);
                } else {
                    writer.removeAttribute('kmmiTableWidth', table);
                }
            });
        }
    }

    return class KmmiTableWidth extends Plugin {
        afterInit() {
            const editor = this.editor;
            editor.model.schema.extend('table', { allowAttributes: KEYS });
            editor.conversion.for('upcast').add(upcast('table'));
            editor.conversion.for('upcast').add(upcast('figure'));
            editor.conversion.for('dataDowncast').add(downcast(true));
            editor.conversion.for('editingDowncast').add(downcast(false));

            const command = new TableWidthCommand(editor);
            editor.commands.add('kmmiTableWidth', command);
            editor.ui.componentFactory.add('kmmiTableWidth', (locale) => {
                const view = new ButtonView(locale);
                view.set({ label: 'Szélesség', withText: true, tooltip: 'A táblázat szélessége' });
                view.bind('isEnabled').to(command, 'isEnabled');
                view.on('execute', () => this.openDialog());

                return view;
            });
        }

        async openDialog() {
            const editor = this.editor;
            const command = editor.commands.get('kmmiTableWidth');
            const table = command.table();
            if (!table) {
                return;
            }
            const result = await openTableWidthDialog(command.value);
            if (result && table.isAttached()) {
                editor.execute('kmmiTableWidth', { ...result, table });
            }
            editor.editing.view.focus();
        }
    };
}
