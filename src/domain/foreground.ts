import type { ForegroundMask, ImageFrame } from "./models";
/** Pure preparation rule: preserve source RGB; the predicted mask only changes alpha. */
export function applyForegroundMask(
  frame: ImageFrame,
  mask: ForegroundMask,
): ImageFrame {
  if (
    mask.width !== frame.width ||
    mask.height !== frame.height ||
    mask.alpha.length !== frame.width * frame.height
  )
    throw Error("Foreground mask dimensions do not match the image.");
  const pixels = frame.pixels.slice();
  for (let i = 0; i < mask.alpha.length; i++)
    pixels[i * 4 + 3] = Math.round((pixels[i * 4 + 3]! * mask.alpha[i]!) / 255);
  return { ...frame, pixels };
}
