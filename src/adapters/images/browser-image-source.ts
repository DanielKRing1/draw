import type { ImageSource } from "../../application/interfaces";
import type { EncodedImage, SourceImage } from "../../domain/models";
/** Browser adapter: validates input, applies browser image orientation and caps working pixels. */
export class BrowserImageSource implements ImageSource {
  async read(input: EncodedImage): Promise<SourceImage> {
    if (input.bytes.byteLength > 25 * 1024 * 1024)
      throw Error("Please choose an image smaller than 25 MB.");
    const blob = new Blob([input.bytes.slice().buffer], { type: input.mime });
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(blob);
    } catch {
      throw Error("This image could not be opened. Try JPEG, PNG or WebP.");
    }
    try {
      const scale = Math.min(1, 960 / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale)),
        height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(bitmap, 0, 0, width, height);
      const hash = await crypto.subtle.digest(
        "SHA-256",
        input.bytes.slice().buffer,
      );
      const id = Array.from(new Uint8Array(hash), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("");
      return {
        id,
        name: input.name,
        original: input,
        frame: {
          width,
          height,
          pixels: ctx.getImageData(0, 0, width, height).data,
        },
        createdAt: Date.now(),
      };
    } finally {
      bitmap.close();
    }
  }
}
