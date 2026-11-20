// The medal: a star on a striped ribbon, with 1, 2 or 3 on it. Our own drawing.
// Its colours come from theme.css; the ribbon wears the colour of the day's room.
// Used on the result card, in every row of the leaderboard, and on the feed card.

import type { Medal } from '../shared/result';

const PLACE: Record<Medal, number> = { gold: 1, silver: 2, bronze: 3, none: 0 };
const WORD: Record<Medal, string> = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze', none: '' };
const STAR = 'M40 34l9.4 19 21 3-15.2 14.8 3.6 20.9L40 81.800 21.200 91.700l3.600-20.900L9.600 56l21-3z';
let made = 0;

/**
 * The drawing for a medal, or nothing for "none". `shine` lets a band of light
 * pass over the star from time to time (for one medal on a screen, not for a whole list).
 */
export function medalSvg(medal: Medal, shine = false): string {
  if (medal === 'none') return '';
  const clip = 'medal-star-' + ++made;
  return (
    '<svg class="medal ' + medal + '" viewBox="0 0 80 100" role="img" aria-label="' + WORD[medal] + '">' +
    '<path class="medal-ribbon" d="M22 2h36l-6 26H28z" />' +
    '<path class="medal-stripe" d="M33 2h6l-2 26h-4zM41 2h6l-1 26h-4z" />' +
    '<rect class="medal-deep" x="35" y="26" width="10" height="9" rx="2" />' +
    '<path class="medal-star" d="' + STAR + '" />' +
    '<path class="medal-side" d="M40 34l9.4 19 21 3-15.2 14.8 3.6 20.9L40 81.800z" />' +
    (shine
      ? '<clipPath id="' + clip + '"><path d="' + STAR + '" /></clipPath>' +
        '<g clip-path="url(#' + clip + ')"><g transform="rotate(25 40 60)"><rect class="medal-glint" x="20" y="20" width="14" height="90" /></g></g>'
      : '') +
    '<text class="medal-number" x="40" y="74" text-anchor="middle">' + PLACE[medal] + '</text>' +
    '</svg>'
  );
}
