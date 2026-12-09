import { LocalFile, MAX_FILE_BYTES } from "../model";

/** Opens the phone's picker (camera / photos / files) and resolves with the chosen file, or null. */
export function pickFile(accept: string, capture = false): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    if (capture) input.setAttribute("capture", "environment");
    input.style.display = "none";
    input.onchange = () => { resolve(input.files?.[0] ?? null); input.remove(); };
    input.addEventListener("cancel", () => { resolve(null); input.remove(); });
    document.body.appendChild(input);
    input.click();
  });
}

/** Large photos are shrunk (like the Android app) so they fit the 5 MB limit and upload quickly. */
export async function toLocalFile(file: File): Promise<LocalFile> {
  let bytes: Uint8Array = new Uint8Array(await file.arrayBuffer());
  let mime = file.type || "application/octet-stream";
  let name = file.name || "file";
  if (mime.startsWith("image/") && bytes.length > 1_200_000) {
    try {
      const shrunk = await shrinkImage(file, 2000, 0.82);
      if (shrunk && shrunk.length < bytes.length) {
        bytes = shrunk;
        mime = "image/jpeg";
        name = name.replace(/\.(heic|heif|png|webp|jpe?g)$/i, "") + ".jpg";
      }
    } catch {
      /* keep the original */
    }
  }
  if (bytes.length > MAX_FILE_BYTES) throw new Error("This file is larger than 5 MB. Please choose a smaller one, or a photo instead.");
  return { name, mime, bytes };
}

async function shrinkImage(file: File, maxSide: number, quality: number): Promise<Uint8Array | null> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
  return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
}

export const blobOf = (f: LocalFile) => new Blob([f.bytes as BlobPart], { type: f.mime });

/** Shares a file through the iPhone share sheet (Save to Files, Print, Books…). */
export async function shareFile(f: LocalFile) {
  const file = new File([f.bytes as BlobPart], f.name, { type: f.mime });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: f.name });
      return;
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = f.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

export const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
