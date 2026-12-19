// Makes a file from the picture of the city: alone, or as a postcard with a border and a line of text.

/** Smallest width of the file in pixels. Each picture pixel grows in whole steps, so that the dots stay clean. */
const WIDTH = 1600;

/** Border of a postcard in picture pixels: its white edge, and the strip for the text. */
const EDGE = 24;
const STRIP = 56;

/** Draws the picture, and around it the border with two texts if there are any. */
export function postcard(picture: HTMLCanvasElement, texts: [left: string, right: string] | null): HTMLCanvasElement {
  const { width, height } = picture;
  const [edge, strip] = texts ? [EDGE, STRIP] : [0, 0];
  const card = document.createElement('canvas');
  const grow = Math.max(1, Math.ceil(WIDTH / (width + edge * 2)));
  card.width = (width + edge * 2) * grow;
  card.height = (height + edge + (strip || edge)) * grow;
  const pen = card.getContext('2d')!;
  pen.imageSmoothingEnabled = false;
  pen.scale(grow, grow);
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, card.width, card.height);
  pen.drawImage(picture, edge, edge);
  if (!texts) return card;
  pen.fillStyle = '#000';
  pen.strokeRect(edge - 3.5, edge - 3.5, width + 7, height + 7);
  pen.font = '32px ChiKareGo2';
  pen.textBaseline = 'middle';
  const line = height + edge + strip / 2 + 3;
  pen.fillText(texts[0], edge, line);
  pen.textAlign = 'right';
  pen.fillText(texts[1], width + edge, line);
  return card;
}

/** Gives a file to the player: through the share menu of a phone, or as a download. */
export async function hand(card: HTMLCanvasElement, name: string): Promise<void> {
  const blob = await new Promise<Blob | null>((done) => { card.toBlob(done); });
  if (!blob) throw new Error('The browser made no file from the picture');
  const files = [new File([blob], name, { type: blob.type })];
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files })) {
    // The player may close the menu without a choice.
    await navigator.share({ files }).catch((e: Error) => { if (e.name !== 'AbortError') throw e; });
    return;
  }
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
