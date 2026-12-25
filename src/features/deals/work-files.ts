import { LIMITS } from "./work-reading";

export type Attached = { name: string; images: string[]; text: string };

const LONG_EDGE = 2000;

/** Redraws a picture small enough to send. This also drops its location and camera details. */
function shrink(source: CanvasImageSource, width: number, height: number) {
  const scale = Math.min(1, LONG_EDGE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.82, 0.6, 0.4]) {
    const url = canvas.toDataURL("image/jpeg", quality);
    if (url.length <= LIMITS.imageBytes) return url;
  }
  throw Error("That picture is too large. Crop it to the messages and try again.");
}

async function picture(file: File): Promise<Attached> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw Error("I couldn’t open " + file.name + ". Try a screenshot saved as JPG or PNG.");
  });
  try {
    return { name: file.name, images: [shrink(bitmap, bitmap.width, bitmap.height)], text: "" };
  } finally {
    bitmap.close();
  }
}

/** Takes the words out of a PDF on this device. A scanned one has none, so its pages become pictures. */
async function pdf(file: File, pictures: boolean): Promise<Attached> {
  const lib = await import("pdfjs-dist");
  lib.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  const task = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const doc = await task.promise.catch(() => {
      throw Error("I couldn’t open " + file.name + ". If it has a password, remove it first.");
    });
    let text = "";
    for (let n = 1; n <= Math.min(doc.numPages, 20) && text.length < LIMITS.text; n++) {
      const { items } = await (await doc.getPage(n)).getTextContent();
      text += items.map((i) => ("str" in i ? i.str + (i.hasEOL ? "\n" : " ") : "")).join("") + "\n";
    }
    if (text.trim().length > 40) return { name: file.name, images: [], text: text.trim() };
    if (!pictures)
      throw Error("That PDF is a scan, so there are no words to read. Type the details instead.");
    const images: string[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, LIMITS.images); n++) {
      const page = await doc.getPage(n);
      const viewport = page.getViewport({ scale: 1.6 });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvas, viewport }).promise;
      images.push(shrink(canvas, canvas.width, canvas.height));
    }
    return { name: file.name, images, text: "" };
  } finally {
    void task.destroy();
  }
}

export async function attach(file: File, pictures: boolean): Promise<Attached> {
  if (file.size > 20_000_000) throw Error(file.name + " is over 20 MB. Try a smaller file.");
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) return pdf(file, pictures);
  if (file.type.startsWith("image/") && pictures) return picture(file);
  throw Error(
    pictures
      ? "I can read pictures and PDFs. For anything else, copy the text and paste it."
      : "I can read PDFs. For anything else, copy the text and paste it.",
  );
}
