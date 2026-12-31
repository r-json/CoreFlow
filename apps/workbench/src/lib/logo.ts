// The CoreFlow mark as exact curves, fitted to the original 698 x 344 px artwork.
// All four strokes are one curve, mirrored about the centre of the ring, and so are the braces.
// The ends of the braces curve into the inside of the loops, so loops and braces read as one shape.
// The files in public/brand hold the same picture as two cut shapes that share edges.

export const MARK_VIEWBOX = '0 0 699 345';
/** Two colours. Both keep at least 3:1 contrast on white and on near-black. */
export const MARK_BLUE = '#0a6cff';
export const MARK_PINK = '#ff2d87';

export const STROKE_WIDTH = 33.2;
export const RING = { cx: 349.5, cy: 172.5, r: 66, width: 56.3 };

/** In drawing order: lower strokes, then upper. */
export const STROKES = [
  'M20 172.5C72.3 241.8 131.3 324.3 213.8 324.3C269 324.3 305 261.2 328.8 228.9',
  'M679 172.5C626.7 241.8 567.7 324.3 485.2 324.3C430 324.3 394 261.2 370.2 228.9',
  'M20 172.5C72.3 103.2 131.3 20.7 213.8 20.7C269 20.7 305 83.8 328.8 116.1',
  'M679 172.5C626.7 103.2 567.7 20.7 485.2 20.7C430 20.7 394 83.8 370.2 116.1',
];

export const LEFT_BRACE =
  'M243 20.9L193.9 20.9C141.6 20.9 129.7 35.4 129.7 77L129.7 114.5C129.7 164.7 94 156.9 79.6 156.9L79.6 188.1C94 188.1 129.7 180.3 129.7 230.5L129.7 268C129.7 309.6 141.6 324.1 193.9 324.1L243 324.1L243 299.78C209.65 318 173.7 295 173.7 257L173.7 230.5C173.7 195.7 161.9 175.5 139.9 172.5C161.9 169.5 173.7 149.3 173.7 114.5L173.7 88C173.7 50 209.65 27 243 45.22Z';
export const RIGHT_BRACE =
  'M456 20.9L505.1 20.9C557.4 20.9 569.3 35.4 569.3 77L569.3 114.5C569.3 164.7 605 156.9 619.4 156.9L619.4 188.1C605 188.1 569.3 180.3 569.3 230.5L569.3 268C569.3 309.6 557.4 324.1 505.1 324.1L456 324.1L456 299.78C489.35 318 525.3 295 525.3 257L525.3 230.5C525.3 195.7 537.1 175.5 559.1 172.5C537.1 169.5 525.3 149.3 525.3 114.5L525.3 88C525.3 50 489.35 27 456 45.22Z';
