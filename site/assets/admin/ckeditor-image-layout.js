import { openImageLayoutDialog } from './ckeditor-image-dialog.js';

// The exact size and place of an image in pixels, written as the legacy CKEditor 4 image dialog wrote them: inline
// styles (width, height, float, margins). Without this the image plugins of CKEditor 5 would turn the width and height
// styles of the legacy images into width/height attributes, which the frontend CSS (`.article-content img`) overrides,
// so a saved legacy image would lose its size. The ImageResize plugin is not allowed by the free license key.
//
// Model attribute => the styles it is written to and where: on the img itself (size) or on the outer element of the
// image (the place: the img of an inline image, the figure of a block image, the widget in the editing view).
export const LAYOUT = {
    kmmiWidth: { styles: ['width'], onImg: true },
    kmmiHeight: { styles: ['height'], onImg: true },
    kmmiFloat: { styles: ['float'] },
    kmmiHspace: { styles: ['margin-left', 'margin-right'] },
    kmmiVspace: { styles: ['margin-top', 'margin-bottom'] },
};

const KEYS = Object.keys(LAYOUT);
const FLOATS = ['left', 'right'];
const PIXELS = /^(\d+(?:\.\d+)?)px$/;

// After the element converters of the images (normal: 0), before the width/height style converters of the
// ImageSizeAttributes plugin and the General HTML Support (low: -1000), which would take the same styles.
const UPCAST_PRIORITY = -500;

// The image styles that give a size as a share of the text width (size*, wrap*: ckeditor.js): they exclude the
// pixel layout.
const isShareStyle = (style) => typeof style === 'string' && /^(size|wrap)/.test(style);

// The value of an attribute from the styles of a view element, or null: the same number of pixels in every style of
// the attribute (both margins), or a float side.
function readStyles(viewElement, key) {
    const values = LAYOUT[key].styles.map((style) => viewElement.getStyle(style));
    if (values.some((value) => value === undefined || value !== values[0])) {
        return null;
    }
    if (key === 'kmmiFloat') {
        return FLOATS.includes(values[0]) ? values[0] : null;
    }
    const pixels = PIXELS.exec(values[0]);

    return pixels ? Number(pixels[1]) : null;
}

export function readLayout(image) {
    return Object.fromEntries(KEYS.map((key) => [key, image.getAttribute(key) ?? null]));
}

function upcast(imageUtils, viewName, keys) {
    return (dispatcher) => dispatcher.on(`element:${viewName}`, (evt, data, { consumable, schema, writer }) => {
        const image = data.modelRange?.start.nodeAfter;
        if (!image || !imageUtils.isImage(image)) {
            return;
        }
        keys.forEach((key) => {
            const value = readStyles(data.viewItem, key);
            const match = { styles: LAYOUT[key].styles };
            if (value !== null && schema.checkAttribute(image, key) && consumable.test(data.viewItem, match)) {
                writer.setAttribute(key, value, image);
                consumable.consume(data.viewItem, match);
            }
        });
    }, { priority: UPCAST_PRIORITY });
}

function downcast(imageUtils) {
    return (dispatcher) => KEYS.forEach((key) => {
        dispatcher.on(`attribute:${key}`, (evt, data, { consumable, mapper, writer }) => {
            if (!imageUtils.isImage(data.item) || !consumable.consume(data.item, evt.name)) {
                return;
            }
            const outer = mapper.toViewElement(data.item);
            const target = LAYOUT[key].onImg ? imageUtils.findViewImgElement(outer) : outer;
            if (!target) {
                return;
            }
            const value = data.attributeNewValue;
            LAYOUT[key].styles.forEach((style) => {
                if (value === null || value === undefined) {
                    writer.removeStyle(style, target);
                } else {
                    writer.setStyle(style, key === 'kmmiFloat' ? value : `${value}px`, target);
                }
            });
        });
    });
}

function naturalSize(editor, imageUtils, image) {
    const viewImg = imageUtils.findViewImgElement(editor.editing.mapper.toViewElement(image));
    const domImg = viewImg && editor.editing.view.domConverter.mapViewToDom(viewImg);

    return domImg?.naturalWidth ? { width: domImg.naturalWidth, height: domImg.naturalHeight } : null;
}

// The "Pontos méret" button of the image toolbar: a dialog (width, height, side, spaces) that sets the pixel layout of
// the selected image. A size given as a share of the text (the size and wrap buttons) and the pixel layout exclude
// each other: choosing one removes the other.
export function imageLayoutPlugin({ Plugin, Command, ButtonView }) {
    class ImageLayoutCommand extends Command {
        refresh() {
            const image = this.image();
            this.isEnabled = Boolean(image);
            this.value = image ? readLayout(image) : null;
        }

        image() {
            const imageUtils = this.editor.plugins.get('ImageUtils');

            return imageUtils.getClosestSelectedImageElement(this.editor.model.document.selection);
        }

        execute(layout) {
            const image = this.image();
            if (!image) {
                return;
            }
            this.editor.model.change((writer) => {
                if (KEYS.some((key) => layout[key] !== null) && isShareStyle(image.getAttribute('imageStyle'))) {
                    writer.removeAttribute('imageStyle', image);
                }
                KEYS.forEach((key) => {
                    if (layout[key] === null) {
                        writer.removeAttribute(key, image);
                    } else {
                        writer.setAttribute(key, layout[key], image);
                    }
                });
            });
        }
    }

    return class KmmiImageLayout extends Plugin {
        afterInit() {
            const editor = this.editor;
            const imageUtils = editor.plugins.get('ImageUtils');
            ['imageBlock', 'imageInline'].filter((name) => editor.model.schema.isRegistered(name)).forEach((name) => {
                editor.model.schema.extend(name, { allowAttributes: KEYS });
            });

            const placeKeys = KEYS.filter((key) => !LAYOUT[key].onImg);
            editor.conversion.for('upcast').add(upcast(imageUtils, 'img', KEYS));
            editor.conversion.for('upcast').add(upcast(imageUtils, 'figure', placeKeys));
            editor.conversion.for('downcast').add(downcast(imageUtils));

            editor.model.document.registerPostFixer((writer) => this.removeLayoutOfSharedImages(writer));

            const command = new ImageLayoutCommand(editor);
            editor.commands.add('kmmiImageLayout', command);
            editor.ui.componentFactory.add('kmmiImageLayout', (locale) => {
                const view = new ButtonView(locale);
                view.set({ label: 'Pontos méret', withText: true, tooltip: 'Méret és elhelyezés pixelben' });
                view.bind('isEnabled').to(command, 'isEnabled');
                view.on('execute', () => this.openDialog());

                return view;
            });
        }

        // A size given as a share of the text was chosen (an image style): the pixel layout of the image goes.
        removeLayoutOfSharedImages(writer) {
            let changed = false;
            this.editor.model.document.differ.getChanges().forEach((change) => {
                const image = change.range?.start.nodeAfter;
                if (change.type !== 'attribute' || change.attributeKey !== 'imageStyle'
                    || !isShareStyle(change.attributeNewValue) || !image) {
                    return;
                }
                KEYS.filter((key) => image.hasAttribute(key)).forEach((key) => {
                    writer.removeAttribute(key, image);
                    changed = true;
                });
            });

            return changed;
        }

        async openDialog() {
            const editor = this.editor;
            const imageUtils = editor.plugins.get('ImageUtils');
            const image = imageUtils.getClosestSelectedImageElement(editor.model.document.selection);
            if (!image) {
                return;
            }
            const layout = await openImageLayoutDialog(readLayout(image), naturalSize(editor, imageUtils, image));
            if (layout && image.isAttached()) {
                editor.model.change((writer) => writer.setSelection(image, 'on'));
                editor.execute('kmmiImageLayout', layout);
            }
            editor.editing.view.focus();
        }
    };
}
