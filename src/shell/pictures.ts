import type { BoardDesign } from '../view/boards';
import { PANELS, type SailColours } from '../view/sails';

const css = (colour: number) => `#${colour.toString(16).padStart(6, '0')}`;
const idOf = (kind: string, name: string) => `${kind}-${name.toLowerCase()}`;

/** A small picture of a sail, as wide at each height as the real one looks. */
export function drawSail(sail: SailColours) {
  let bottom = 0;
  const stripes = PANELS.map(({ top, colourOn }) => {
    const stripe = `<rect y="${100 - top * 100}" width="50" height="${(top - bottom) * 100 + 0.5}" fill="${css(colourOn(sail))}" />`;
    bottom = top;
    return stripe;
  });
  const id = idOf('sail', sail.name);
  return `<svg viewBox="0 0 50 100" aria-hidden="true">
    <clipPath id="${id}"><path d="M2 100 L2 0 L14 1 C34 28 46 58 46 72 L42 95 Z" /></clipPath>
    <g clip-path="url(#${id})">${stripes.reverse().join('')}</g>
  </svg>`;
}

/** How many places along the pad its picture is drawn through. */
const PAD_PLACES = 12;
/** How long the picture of a footstrap is, in metres. */
const STRAP = 0.15;

/** A small picture of a board from above, with its nose to the right. All boards are drawn to the same scale. */
export function drawBoard({ name, outline, picture, pad, straps, strapColour }: BoardDesign) {
  /** A shape from its right edge, the same on both sides. */
  const mirrored = (edge: readonly { x: number; y: number }[]) =>
    `M${[...edge, ...edge.map(({ x, y }) => ({ x: -x, y })).reverse()].map(({ x, y }) => `${x.toFixed(3)} ${y.toFixed(3)}`).join('L')}Z`;
  const padEdge = Array.from({ length: PAD_PLACES + 1 }, (_, i) => {
    const y = pad.from + ((pad.to - pad.from) * i) / PAD_PLACES;
    return { x: outline.halfWidth(y) - pad.inset, y };
  });
  const length = outline.tail - outline.nose;
  const halfWidth = Math.max(...outline.edge.map(({ x }) => x));
  const id = idOf('board', name);
  return `<svg viewBox="${-outline.tail} ${-halfWidth} ${length} ${halfWidth * 2}" style="--length: ${length}" aria-hidden="true">
    <clipPath id="${id}"><path d="${mirrored(outline.edge)}" /></clipPath>
    <path class="rim" transform="rotate(90)" d="${mirrored(outline.edge)}" />
    <g transform="rotate(90)" clip-path="url(#${id})">
      <rect x="-1" y="${outline.nose}" width="2" height="${length}" fill="${css(picture.colour)}" />
      ${picture.marks.map(({ path, colour }) => `<path d="${path}" fill="${css(colour)}" />`).join('')}
      <path d="${mirrored(padEdge)}" fill="${css(pad.colour)}" />
      ${straps.map(({ x, z }) => `<path d="M${x} ${z - STRAP / 2}v${STRAP}" stroke="${css(strapColour)}" stroke-width="0.06" />`).join('')}
    </g>
  </svg>`;
}
