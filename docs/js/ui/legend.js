// What the colours mean, on the picture and in an exported one.

import { QUANTITIES, unpack } from '../view/colour.js';
import { $, format, h } from './dom.js';

/** Scales in use: [{ title, swatches: [[colour, name]] } or { title, scale }] */
function active(app) {
  const { viewer, frame, scene: { view } } = app;
  if (!frame || !viewer.scale.quantity) return [];
  const list = [{ title: viewer.scale.quantity.label, scale: viewer.scale }];
  if (frame.model === 'nematic' && view.defects && frame.spots.length) list.push({ title: 'Defects', swatches: [[viewer.theme.plus, '+½'], [viewer.theme.minus, '−½']] });
  return list;
}

const gradient = (colours) => `linear-gradient(to right, ${Array.from({ length: 33 }, (_, i) => unpack(colours[Math.min(255, i * 8)])).join(', ')})`;
/** Both ends of a scale, and the middle if it means something */
const ends = ({ low, high, quantity }) => {
  if (quantity.ends) return quantity.ends;
  const middle = 0.5 * (low + high), two = quantity.centre !== undefined || quantity === QUANTITIES.density;
  const digits = Math.max(3, Math.min(6, Math.ceil(Math.log10(Math.max(Math.abs(low), Math.abs(high)) / (high - low))) + 2)) || 3;
  return (two ? [low, Math.abs(middle) < 1e-9 * (high - low) ? 0 : middle, high] : [low, high]).map((v) => format(v, digits));
};

/** One box for everything, so that little of the picture is covered */
export function updateLegends(app) {
  const parts = active(app).flatMap(({ title, swatches, scale }) => (swatches
    ? [h('div', { class: 'legend__marks' }, h('strong', {}, title), ...swatches.map(([colour, name]) => h('span', {}, h('i', { style: `background:${colour}` }), name)))]
    : [h('div', { class: 'legend__title' }, title), h('div', { class: 'legend__bar', style: `background:${gradient(scale.table)}` }), h('div', { class: 'legend__labels' }, ...ends(scale).map((text) => h('span', {}, text))),
      scale.quantity.words && h('div', { class: 'legend__words' }, ...scale.quantity.words.map((text) => h('span', {}, text)))]));
  $('legends').replaceChildren(...(parts.length ? [h('div', { class: 'legend' }, ...parts)] : []));
}

/** Draw the legends and a line of text with the main settings into an exported picture. */
export function drawLegends(ink, app, canvas, ratio) {
  const css = getComputedStyle(document.documentElement), font = css.getPropertyValue('--font-sans').trim(), { theme } = app.viewer;
  ink.save();
  ink.scale(ratio, ratio);
  const width = canvas.width / ratio, height = canvas.height / ratio;
  const box = (x, top, w, tall) => {
    ink.fillStyle = theme.paper(0.88);
    ink.beginPath();
    ink.roundRect(x, top, w, tall, 6);
    ink.fill();
    ink.fillStyle = theme.ink(1);
  };
  ink.textBaseline = 'top';
  active(app).forEach(({ title, swatches, scale }, row) => {
    const top = 12 + 60 * row;
    box(12, top, 200, 52);
    ink.font = `600 12px ${font}`;
    ink.textAlign = 'left';
    ink.fillText(title, 22, top + 7);
    const bars = swatches ? swatches.map(([colour]) => colour) : Array.from({ length: 180 }, (_, i) => unpack(scale.colour(scale.low + ((i + 0.5) / 180) * (scale.high - scale.low))));
    bars.forEach((colour, i) => {
      ink.fillStyle = colour;
      ink.fillRect(22 + (i * 180) / bars.length, top + 24, 180 / bars.length + 0.5, 9);
    });
    ink.fillStyle = theme.ink(1);
    ink.font = `11px ${font}`;
    const marks = swatches ? swatches.map(([, name]) => name) : ends(scale);
    marks.forEach((mark, i) => {
      ink.textAlign = swatches ? 'center' : i === 0 ? 'left' : i === marks.length - 1 ? 'right' : 'center';
      ink.fillText(mark, swatches ? 22 + (180 * (i + 0.5)) / marks.length : 22 + (180 * i) / (marks.length - 1), top + 37);
    });
  });
  const line = app.describe();
  ink.font = `11px ${font}`;
  ink.textAlign = 'left';
  const w = ink.measureText(line).width;
  box(width - w - 28, height - 32, w + 16, 22);
  ink.fillText(line, width - w - 20, height - 26);
  ink.restore();
}
