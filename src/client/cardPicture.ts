// Written by tools/design/export-card.mjs. Do not change by hand: run that tool again.
//
// The feed card's picture: a little puzzle of five stones in a corner, with the two shadows it really
// casts. The room is flat paint, drawn by the card itself in the day's colours; the stones are pictures.

/** The size of the picture, in its own points. */
export const CARD_W = 640;
export const CARD_H = 600;
/** How many moments of the chip there are in one second. */
export const CARD_FPS = 30;

type Corner = readonly [number, number];
type Shape = readonly Corner[];

/** Where the corners of the floor, the two walls and the painted shadows lie in the picture. */
export const CARD_ROOM: { floor: Shape; back: Shape; side: Shape; frontMarks: readonly Shape[]; sideMarks: readonly Shape[] } = {"floor":[[320,227.5],[585.2,353.7],[320,528.1],[54.8,353.7]],"back":[[320,227.5],[585.2,353.7],[613.7,110.1],[320,9.2]],"side":[[320,227.5],[54.8,353.7],[26.3,110.1],[320,9.2]],"frontMarks":[[[370.9,251.8],[439.2,284.2],[443.5,200.8],[372.7,170.5]],[[439.2,284.2],[513.2,319.4],[520.4,233.7],[443.5,200.8]],[[372.7,170.5],[443.5,200.8],[448,111.2],[374.6,83.5]]],"sideMarks":[[[269.1,251.8],[200.8,284.2],[196.5,200.8],[267.3,170.5]],[[200.8,284.2],[126.8,319.4],[119.6,233.7],[196.5,200.8]],[[267.3,170.5],[196.5,200.8],[192,111.2],[265.4,83.5]]]};

/** The strip of moments: how many, how many in a row, and the part of the picture they cover (left, top, width, height). */
export type CardStrip = { count: number; cols: number; box: readonly [number, number, number, number] };
export const CARD_STRIP: { day: CardStrip; night: CardStrip } = {"day":{"count":20,"cols":6,"box":[194,258,216,335]},"night":{"count":20,"cols":6,"box":[194,258,216,335]}};
