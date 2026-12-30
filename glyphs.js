// Small drawings of each hand sign, made from lines
const line = (x1, y1, x2, y2) => `<path d="M${x1} ${y1}L${x2} ${y2}"/>`;
const PALM = '<path d="M33 60Q50 52 67 60L65 84Q50 92 37 84Z" fill="currentColor"/>';
const UP = [line(36, 60, 30, 27), line(46, 56, 45, 17), line(56, 57, 60, 22), line(65, 61, 74, 35)];
const DOWN = [line(36, 60, 36, 55), line(46, 57, 46, 52), line(56, 57, 56, 52), line(65, 61, 65, 57)];
const thumb = (out) => (out ? line(38, 78, 15, 59) : `<g class="cut">${line(35, 73, 53, 68)}</g>${line(35, 73, 53, 68)}`);
const hand = (fingers, out) => fingers.split('').map((f, i) => (f === '1' ? UP : DOWN)[i]).join('') + PALM + thumb(out);
const SIDE = '<path d="M34 48H62Q72 48 72 58V74Q72 84 62 84H40Q32 84 32 74Z" fill="currentColor"/><path d="M38 52Q34 40 43 20"/><g class="cut thin"><path d="M52 57H78M52 66H78M52 75H78"/></g>';
const DRAW = { 'Open palm': hand('1111', true), Fist: hand('0000', false), 'Pointing up': hand('1000', false), Victory: hand('1100', false), 'I love you': hand('1001', true), 'Thumbs up': SIDE, 'Thumbs down': `<g transform="rotate(180 50 52)">${SIDE}</g>` };
export const glyph = (sign) => `<svg viewBox="0 0 100 100" aria-hidden="true">${DRAW[sign] ?? '<path d="M50 24V70M50 24L36 38M50 24L64 38" opacity="0"/><path d="M50 18l8.500 19 20.500 2-15.500 13.800 4.700 20.200L50 62.500 31.800 73l4.700-20.200L21 39l20.500-2z" fill="currentColor"/>'}</svg>`;
