import type { FrameRecord, PivotMode, ProcessedFrame, ProcessingSettings, TrimInfo } from '../types/sprite';

const loadBitmap = async (blob: Blob): Promise<ImageBitmap> => createImageBitmap(blob);

const detectBBox = (data: Uint8ClampedArray, width: number, height: number) => {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha > 2) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return { x: 0, y: 0, w: width, h: height, empty: true };
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1, empty: false };
};

const getPivot = (mode: PivotMode, customX: number, customY: number) => {
  if (mode === 'center') return { x: 0.5, y: 0.5 };
  if (mode === 'bottom-center') return { x: 0.5, y: 1 };
  if (mode === 'top-left') return { x: 0, y: 0 };
  return { x: customX, y: customY };
};

const applyBackgroundRemoval = (data: Uint8ClampedArray, threshold: number) => {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const brightness = (r + g + b) / 3;
    if (brightness >= threshold) {
      data[i + 3] = 0;
    }
  }
};

export const findDuplicates = async (frames: FrameRecord[], sampleSize = 32) => {
  const active = frames.filter((f) => !f.removed);
  if (active.length < 2) return new Map<string, number>();
  const map = new Map<string, number>();
  const downscale = document.createElement('canvas');
  downscale.width = sampleSize;
  downscale.height = sampleSize;
  const dctx = downscale.getContext('2d', { willReadFrequently: true });
  if (!dctx) return map;

  const hashes: { id: string; vec: Uint8ClampedArray }[] = [];
  for (const frame of active) {
    const bmp = await loadBitmap(frame.blob);
    dctx.clearRect(0, 0, sampleSize, sampleSize);
    dctx.drawImage(bmp, 0, 0, sampleSize, sampleSize);
    const pixels = dctx.getImageData(0, 0, sampleSize, sampleSize).data;
    hashes.push({ id: frame.id, vec: pixels });
    bmp.close();
  }

  for (let i = 1; i < hashes.length; i += 1) {
    const prev = hashes[i - 1].vec;
    const curr = hashes[i].vec;
    let diff = 0;
    for (let j = 0; j < prev.length; j += 16) {
      diff += Math.abs(prev[j] - curr[j]) + Math.abs(prev[j + 1] - curr[j + 1]) + Math.abs(prev[j + 2] - curr[j + 2]);
    }
    const normalized = diff / (sampleSize * sampleSize * 3);
    map.set(hashes[i].id, normalized);
  }
  return map;
};

export async function processFrames(frames: FrameRecord[], settings: ProcessingSettings): Promise<ProcessedFrame[]> {
  const active = frames.filter((f) => !f.removed);
  const pivot = getPivot(settings.pivotMode, settings.customPivotX, settings.customPivotY);

  const tempCanvas = document.createElement('canvas');
  const tctx = tempCanvas.getContext('2d', { willReadFrequently: true });
  if (!tctx) throw new Error('Kan tijdelijke context niet maken');

  type Stage = { id: string; index: number; source: HTMLCanvasElement; bbox: ReturnType<typeof detectBBox>; sourceSize: { w: number; h: number } };
  const stage: Stage[] = [];

  for (const frame of active) {
    const bmp = await loadBitmap(frame.blob);
    tempCanvas.width = bmp.width;
    tempCanvas.height = bmp.height;
    tctx.clearRect(0, 0, tempCanvas.width, tempCanvas.height);
    tctx.drawImage(bmp, 0, 0);
    bmp.close();
    const imageData = tctx.getImageData(0, 0, tempCanvas.width, tempCanvas.height);
    if (settings.backgroundRemoval) {
      applyBackgroundRemoval(imageData.data, settings.bgThreshold);
      tctx.putImageData(imageData, 0, 0);
    }
    const bbox = settings.trim
      ? detectBBox(imageData.data, tempCanvas.width, tempCanvas.height)
      : { x: 0, y: 0, w: tempCanvas.width, h: tempCanvas.height, empty: false };

    const source = document.createElement('canvas');
    source.width = tempCanvas.width;
    source.height = tempCanvas.height;
    const sctx = source.getContext('2d');
    if (!sctx) continue;
    sctx.drawImage(tempCanvas, 0, 0);
    stage.push({ id: frame.id, index: frame.index, source, bbox, sourceSize: { w: source.width, h: source.height } });
  }

  const processed: ProcessedFrame[] = [];
  const anchorGlobal = {
    x: settings.frameWidth * pivot.x,
    y: settings.frameHeight * pivot.y
  };

  for (const item of stage) {
    const out = document.createElement('canvas');
    out.width = settings.frameWidth;
    out.height = settings.frameHeight;
    const octx = out.getContext('2d');
    if (!octx) continue;
    const anchorSrc = settings.stabilize
      ? {
          x: item.bbox.x + item.bbox.w * pivot.x,
          y: item.bbox.y + item.bbox.h * pivot.y
        }
      : {
          x: anchorGlobal.x,
          y: anchorGlobal.y
        };
    const dx = Math.round(anchorGlobal.x - anchorSrc.x);
    const dy = Math.round(anchorGlobal.y - anchorSrc.y);
    octx.clearRect(0, 0, out.width, out.height);
    octx.drawImage(item.source, dx, dy);

    const trimInfo: TrimInfo = {
      trimmed: settings.trim,
      spriteSourceSize: { x: dx + item.bbox.x, y: dy + item.bbox.y, w: item.bbox.w, h: item.bbox.h },
      sourceSize: item.sourceSize,
      bbox: item.bbox,
      anchor: pivot
    };

    const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'));
    if (!blob) continue;
    processed.push({ id: item.id, index: item.index, canvas: out, blob, url: URL.createObjectURL(blob), trimInfo });
  }

  return processed;
}
