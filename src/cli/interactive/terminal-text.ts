/** Control characters, bidirectional marks and overrides, and Unicode line separators. */
const UNSAFE = /[\p{Cc}\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/gu;
const ZERO_WIDTH = /^[\p{Mn}\p{Me}\p{Cf}]$/u;
const DOUBLE_WIDTH = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Emoji_Presentation}\u3000-\u303e\uff01-\uff60\uffe0-\uffe6]$/u;
const ELLIPSIS = '…';
/** Splits text into what a person sees as characters, so a cut never leaves a loose accent or emoji joiner. */
const segmenter = new Intl.Segmenter();
const visibleCharacters = (value: string): string[] => Array.from(segmenter.segment(value), ({ segment }) => segment);

/** Names and paths come from files on disk: without this they could send escape sequences to the terminal. */
export function printable(value: string): string {
  return value.replace(UNSAFE, '?');
}

function characterWidth(character: string): number {
  if (ZERO_WIDTH.test(character)) return 0;
  return DOUBLE_WIDTH.test(character) ? 2 : 1;
}

/** Terminal columns the text takes. An estimate: terminals differ on some symbols. */
export function textWidth(value: string): number {
  let width = 0;
  for (const character of value) width += characterWidth(character);
  return width;
}

function takeWithin(characters: readonly string[], width: number): string[] {
  const taken: string[] = [];
  let used = 0;
  for (const character of characters) {
    used += textWidth(character);
    if (used > width) break;
    taken.push(character);
  }
  return taken;
}

/** Keeps the start of the text and marks the cut. */
export function truncateEnd(value: string, width: number): string {
  if (textWidth(value) <= width) return value;
  if (width < 1) return '';
  return takeWithin(visibleCharacters(value), width - 1).join('') + ELLIPSIS;
}

/** Keeps the end of the text and marks the cut, for a line that is being typed. */
export function truncateStart(value: string, width: number): string {
  if (textWidth(value) <= width) return value;
  if (width < 1) return '';
  return ELLIPSIS + takeWithin(visibleCharacters(value).reverse(), width - 1).reverse().join('');
}
