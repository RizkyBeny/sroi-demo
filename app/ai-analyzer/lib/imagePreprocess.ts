/**
 * Client-side adaptive image preprocessing for photographed paper SROI forms:
 * 1. Proportional upscale/cap to 2400px width for crisp handwriting detail.
 * 2. Local background illumination normalization (removes paper shadows/uneven lighting).
 * 3. Contrast stretch so pen ink & checkboxes stand out clearly for Tesseract.js.
 */
export async function preprocessSurveyPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const maxWidth = 2400;
  const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return file;
  }

  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const imgData = ctx.getImageData(0, 0, width, height);
  const d = imgData.data;

  // Convert to grayscale array
  const gray = new Float32Array(width * height);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    gray[p] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  }

  // Coarse block-based background estimation (grid ~32px) to neutralize uneven shadows
  const blockSize = 32;
  const gw = Math.ceil(width / blockSize);
  const gh = Math.ceil(height / blockSize);
  const blockMax = new Float32Array(gw * gh);

  for (let by = 0; by < gh; by++) {
    for (let bx = 0; bx < gw; bx++) {
      let localMax = 140;
      const yStart = by * blockSize;
      const xStart = bx * blockSize;
      const yEnd = Math.min(height, yStart + blockSize);
      const xEnd = Math.min(width, xStart + blockSize);
      for (let y = yStart; y < yEnd; y += 2) {
        const rowOffset = y * width;
        for (let x = xStart; x < xEnd; x += 2) {
          const v = gray[rowOffset + x];
          if (v > localMax) localMax = v;
        }
      }
      blockMax[by * gw + bx] = localMax;
    }
  }

  // Normalize against local paper brightness & stretch contrast
  const contrast = 1.45;
  const intercept = 128 * (1 - contrast);

  for (let y = 0; y < height; y++) {
    const by = Math.min(gh - 1, Math.floor(y / blockSize));
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      const bx = Math.min(gw - 1, Math.floor(x / blockSize));
      const bg = blockMax[by * gw + bx];
      const normalized = Math.min(255, (gray[rowOffset + x] / bg) * 245);
      const boosted = Math.max(
        0,
        Math.min(255, normalized * contrast + intercept)
      );
      const idx = (rowOffset + x) * 4;
      d[idx] = boosted;
      d[idx + 1] = boosted;
      d[idx + 2] = boosted;
    }
  }

  ctx.putImageData(imgData, 0, 0);

  return new Promise<Blob>((resolve) => {
    canvas.toBlob((blob) => resolve(blob ?? file), "image/png", 0.95);
  });
}
