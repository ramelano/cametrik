// Conservative, deterministic flat-background removal for logos. No image leaves
// the browser until the owner chooses which preview to upload.
export type BackgroundResult = "removed" | "transparent" | "uncertain";
type RGB = [number, number, number];
const distance = (data: Uint8ClampedArray, offset: number, rgb: RGB) =>
  Math.max(Math.abs(data[offset] - rgb[0]), Math.abs(data[offset + 1] - rgb[1]), Math.abs(data[offset + 2] - rgb[2]));

export function cleanFlatBackground(data: Uint8ClampedArray, width: number, height: number): BackgroundResult {
  const count = width * height;
  if (width < 2 || height < 2 || data.length !== count * 4) return "uncertain";
  // Preserve the original artwork if it is already transparent.
  for (let i = 3; i < data.length; i += 4) if (data[i] < 245) return "transparent";
  const edge: number[] = [];
  const step = Math.max(1, Math.ceil(Math.max(width, height) / 128));
  for (let x = 0; x < width; x += step) {
    edge.push(x * 4, ((height - 1) * width + x) * 4);
  }
  for (let y = 0; y < height; y += step) {
    edge.push(y * width * 4, (y * width + width - 1) * 4);
  }
  // Estimate the background from a consensus around the perimeter rather than
  // assuming the top-left pixel is background (it may contain the mark).
  let best: RGB = [0, 0, 0], support = 0;
  for (const offset of edge) {
    const rgb: RGB = [data[offset], data[offset + 1], data[offset + 2]];
    let hits = 0;
    for (const sample of edge) if (distance(data, sample, rgb) <= 18) hits++;
    if (hits > support) { support = hits; best = rgb; }
  }
  if (support < edge.length * 0.76) return "uncertain";
  const similar = edge.filter(offset => distance(data, offset, best) <= 18);
  const bg = [0, 1, 2].map(channel => Math.round(similar.reduce((sum, offset) => sum + data[offset + channel], 0) / similar.length)) as RGB;
  let cleared = 0, visible = 0;
  for (let i = 0; i < data.length; i += 4) {
    const delta = distance(data, i, bg);
    if (delta <= 18) cleared++;
    if (delta >= 42) visible++;
  }
  // Don't produce an empty or nearly empty image; complex backgrounds are
  // deliberately left untouched. Exact matching also removes enclosed holes.
  if (cleared < count * 0.015 || visible < count * 0.01) return "uncertain";
  for (let i = 0; i < data.length; i += 4) {
    const delta = distance(data, i, bg);
    if (delta <= 18) data[i + 3] = 0;
    else if (delta < 42) data[i + 3] = Math.round(255 * (delta - 18) / 24);
  }
  return "removed";
}

export type LogoChoice = { file: File; dataUrl: string };
export type LogoPreview = { original: LogoChoice; cleaned?: LogoChoice; note: string };
const readDataUrl = (file: File): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result || ""));
  reader.onerror = () => reject(new Error("Logo dosyası okunamadı."));
  reader.readAsDataURL(file);
});

export async function prepareLogoPreview(file: File): Promise<LogoPreview> {
  if (!["image/png", "image/jpeg", "image/svg+xml"].includes(file.type)) throw new Error("PNG, JPG veya SVG dosyası seçin.");
  if (!file.size || file.size > 3 * 1024 * 1024) throw new Error("Logo dosyası 3 MB veya daha küçük olmalıdır.");
  const original = { file, dataUrl: await readDataUrl(file) };
  const image = new Image();
  image.src = original.dataUrl;
  await image.decode();
  if (!image.naturalWidth || !image.naturalHeight) throw new Error("Geçerli bir logo görseli seçin.");
  if (file.type === "image/svg+xml") return { original, note: "SVG vektör kalitesi ve mevcut saydamlığı korunur." };
  const scale = Math.min(1, 1024 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { original, note: "Arka plan analizi bu cihazda kullanılamıyor. Orijinali yükleyebilirsiniz." };
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const result = cleanFlatBackground(pixels.data, canvas.width, canvas.height);
  if (result !== "removed") return { original, note: result === "transparent"
    ? "Görsel zaten saydam alan içeriyor. Orijinali değişmeden yükleyebilirsiniz."
    : "Tek renkli bir arka plan güvenle algılanamadı. Orijinal görsel korunuyor." };
  ctx.putImageData(pixels, 0, 0);
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
  if (!blob || blob.size > 3 * 1024 * 1024) return { original, note: "Temizlenmiş görsel çok büyük. Orijinali yükleyebilirsiniz." };
  const cleaned = { file: new File([blob], "firma-logo-seffaf.png", { type: "image/png" }), dataUrl: canvas.toDataURL("image/png") };
  return { original, cleaned, note: "Düz renkli arka plan temizlendi. Logonun beyaz veya arka planla aynı renkteki ayrıntılarını önizlemeden kontrol edin." };
}
