// The blocks of the table cells follow the table, as in the legacy CKEditor 4 (Enter made a block of the same
// kind). In a table whose cells have <div> blocks (e.g. the cover tables of the periodicals: an image linked to a PDF
// and a caption under it) a new block of a cell is a <div> too (the htmlDivParagraph of the General HTML Support), not
// a <p>, so a new cell looks like the old ones on the public site. The <p> blocks of the legacy tables stay <p>: they
// are marked when they are loaded (the mark also keeps a single <p> in a cell, which CKEditor would write without it).
const FROM_P = 'kmmiFromP';
const DIV_BLOCK = 'htmlDivParagraph';

function tableOfChange(change) {
    const position = change.position ?? change.range?.start;
    if (!position) {
        return null;
    }

    return position.findAncestor('table') ?? (position.nodeAfter?.is('element', 'table') ? position.nodeAfter : null);
}

function itemsOf(model, table) {
    return [...model.createRangeIn(table).getItems()];
}

export function tableCellBlocksPlugin({ Plugin }) {
    return class KmmiTableCellBlocks extends Plugin {
        afterInit() {
            const editor = this.editor;
            editor.model.schema.extend('paragraph', { allowAttributes: [FROM_P] });
            editor.conversion.for('upcast').add((dispatcher) => dispatcher.on('element:p', (evt, data, { writer }) => {
                const paragraph = data.modelRange?.start.nodeAfter;
                if (paragraph?.is('element', 'paragraph') && paragraph.parent?.is('element', 'tableCell')) {
                    writer.setAttribute(FROM_P, true, paragraph);
                }
            }, { priority: 'low' }));
            editor.model.document.registerPostFixer((writer) => this.useDivBlocks(writer));
        }

        // After a change made by the user (not when the data is loaded): the new (not <p>) blocks of the changed
        // tables that have <div> blocks become <div> blocks.
        useDivBlocks(writer) {
            const model = this.editor.model;
            // The General HTML Support registers the <div> block when the data is loaded (if a <div> is allowed).
            if (!writer.batch.isUndoable || !model.schema.isRegistered(DIV_BLOCK)) {
                return false;
            }
            const tables = new Set(model.document.differ.getChanges().map(tableOfChange).filter(Boolean));
            let changed = false;
            tables.forEach((table) => {
                const items = table.isAttached() ? itemsOf(model, table) : [];
                if (!items.some((item) => item.is('element', DIV_BLOCK))) {
                    return;
                }
                items.filter((item) => item.is('element', 'paragraph') && !item.hasAttribute(FROM_P)
                    && item.parent.is('element', 'tableCell')).forEach((paragraph) => {
                    writer.rename(paragraph, DIV_BLOCK);
                    changed = true;
                });
            });

            return changed;
        }
    };
}
