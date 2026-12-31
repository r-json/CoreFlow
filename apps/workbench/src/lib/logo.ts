// The CoreFlow mark as exact curves, fitted to the original 698 x 344 px artwork.
// All four strokes are one curve, mirrored about the centre of the ring, and so are the
// braces. Upper strokes stop at the centre line, so each pair joins edge to edge at its tip. `tint` colours show where a brace covers a stroke.

export const MARK_VIEWBOX = '0 0 699 345';
export const STROKE_WIDTH = 33.2;
export const RING = { cx: 349.5, cy: 172.5, r: 66, width: 56.3 };

/** Upper strokes are clipped to this half, over the lower ones. */
export const UPPER_HALF = 'M-20-20H719V172.5H-20Z';
/** Overlaps the upper half by half a unit, so no gap shows at the seam. */
export const LOWER_HALF = 'M-20 172H719V365H-20Z';

/** In drawing order: lower strokes, then upper. */
export const STROKES = [
  {
    id: 'bl',
    d: 'M20 172.5C72.3 241.8 131.3 324.3 213.8 324.3C269 324.3 305 261.2 328.8 228.9',
    from: '#0e4f96',
    to: '#0c6696',
    tintFrom: '#e8eef5',
    tintTo: '#e8f1f5',
    line: { x1: 107.4, y1: 105.8, x2: 244.6, y2: 391.2 },
  },
  {
    id: 'br',
    d: 'M679 172.5C626.7 241.8 567.7 324.3 485.2 324.3C430 324.3 394 261.2 370.2 228.9',
    from: '#009aff',
    to: '#01c9fe',
    tintFrom: '#e7f5ff',
    tintTo: '#e7faff',
    line: { x1: 456.8, y1: 106.3, x2: 589.2, y2: 390.7 },
  },
  {
    id: 'tl',
    d: 'M20 172.5C72.3 103.2 131.3 20.7 213.8 20.7C269 20.7 305 83.8 328.8 116.1',
    from: '#006eff',
    to: '#009efe',
    tintFrom: '#e7f1ff',
    tintTo: '#e7f6ff',
    line: { x1: 110.4, y1: -45.6, x2: 241.6, y2: 238.6 },
  },
  {
    id: 'tr',
    d: 'M679 172.5C626.7 103.2 567.7 20.7 485.2 20.7C430 20.7 394 83.8 370.2 116.1',
    from: '#0d4f96',
    to: '#0d6796',
    tintFrom: '#e8eef5',
    tintTo: '#e8f1f5',
    line: { x1: 459, y1: -45.2, x2: 587, y2: 238.2 },
  },
] as const;

export const RING_GRADIENT = { from: '#7a00fe', to: '#ff007a', line: { x1: 443.5, y1: 266.5, x2: 255.5, y2: 78.5 } };

export const BRACE_COLOR = '#e8e8ea';
export const LEFT_BRACE =
  'M220.6 20.9L193.9 20.9C141.6 20.9 129.7 35.4 129.7 77L129.7 114.5C129.7 164.7 94 156.9 79.6 156.9L79.6 188.1C94 188.1 129.7 180.3 129.7 230.5L129.7 268C129.7 309.6 141.6 324.1 193.9 324.1L220.6 324.1L220.6 293.6L196.7 293.6C182.9 293.6 173.7 286 173.7 271.8L173.7 230.5C173.7 195.7 161.9 175.5 139.9 172.5C161.9 169.5 173.7 149.3 173.7 114.5L173.7 73.2C173.7 59 182.9 51.4 196.7 51.4L220.6 51.4Z';
export const RIGHT_BRACE =
  'M478.4 20.9L505.1 20.9C557.4 20.9 569.3 35.4 569.3 77L569.3 114.5C569.3 164.7 605 156.9 619.4 156.9L619.4 188.1C605 188.1 569.3 180.3 569.3 230.5L569.3 268C569.3 309.6 557.4 324.1 505.1 324.1L478.4 324.1L478.4 293.6L502.3 293.6C516.1 293.6 525.3 286 525.3 271.8L525.3 230.5C525.3 195.7 537.1 175.5 559.1 172.5C537.1 169.5 525.3 149.3 525.3 114.5L525.3 73.2C525.3 59 516.1 51.4 502.3 51.4L478.4 51.4Z';
