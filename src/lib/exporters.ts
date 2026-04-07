import JSZip from 'jszip';
import type { ManifestPreset, ProcessedFrame, ProcessingSettings } from '../types/sprite';

export type SheetBuild = {
  canvas: HTMLCanvasElement;
  rows: number;
  columns: number;
  sheetWidth: number;
  sheetHeight: number;
  isPowerOfTwo: boolean;
  nearestPow2Width: number;
  nearestPow2Height: number;
};

const isPow2 = (n: number) => n > 0 && (n & (n - 1)) === 0;
const nearestPow2 = (n: number) => 2 ** Math.ceil(Math.log2(Math.max(1, n)));

export function buildSpriteSheet(frames: ProcessedFrame[], settings: ProcessingSettings, autoExpandPow2: boolean): SheetBuild {
  const rows = Math.max(1, Math.ceil(frames.length / settings.columns));
  const rawWidth = settings.columns * settings.frameWidth + Math.max(0, settings.columns - 1) * settings.padding;
  const rawHeight = rows * settings.frameHeight + Math.max(0, rows - 1) * settings.padding;
  const nearestPow2Width = nearestPow2(rawWidth);
  const nearestPow2Height = nearestPow2(rawHeight);
  const sheetWidth = autoExpandPow2 ? nearestPow2Width : rawWidth;
  const sheetHeight = autoExpandPow2 ? nearestPow2Height : rawHeight;

  const canvas = document.createElement('canvas');
  canvas.width = sheetWidth;
  canvas.height = sheetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Kan sheet-canvas niet maken');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  frames.forEach((frame, i) => {
    const col = i % settings.columns;
    const row = Math.floor(i / settings.columns);
    const x = col * (settings.frameWidth + settings.padding);
    const y = row * (settings.frameHeight + settings.padding);
    ctx.drawImage(frame.canvas, x, y);
  });

  return {
    canvas,
    rows,
    columns: settings.columns,
    sheetWidth,
    sheetHeight,
    isPowerOfTwo: isPow2(sheetWidth) && isPow2(sheetHeight),
    nearestPow2Width,
    nearestPow2Height
  };
}

export function buildManifest(
  frames: ProcessedFrame[],
  settings: ProcessingSettings,
  sheet: SheetBuild,
  preset: ManifestPreset
) {
  const list = frames.map((frame, i) => {
    const col = i % settings.columns;
    const row = Math.floor(i / settings.columns);
    const x = col * (settings.frameWidth + settings.padding);
    const y = row * (settings.frameHeight + settings.padding);
    return {
      filename: `frame_${String(i + 1).padStart(4, '0')}.png`,
      index: i,
      frame: { x, y, w: settings.frameWidth, h: settings.frameHeight },
      trimmed: frame.trimInfo.trimmed,
      spriteSourceSize: frame.trimInfo.spriteSourceSize,
      sourceSize: frame.trimInfo.sourceSize,
      anchor: frame.trimInfo.anchor,
      duration: Math.round(1000 / settings.fps)
    };
  });

  if (preset === 'phaser-like') {
    return {
      frames: Object.fromEntries(
        list.map((f) => [
          f.filename,
          {
            frame: f.frame,
            trimmed: f.trimmed,
            spriteSourceSize: f.spriteSourceSize,
            sourceSize: f.sourceSize,
            anchor: f.anchor,
            duration: f.duration
          }
        ])
      ),
      meta: {
        app: 'spritesheetmaker',
        scale: '1',
        fps: settings.fps,
        frameWidth: settings.frameWidth,
        frameHeight: settings.frameHeight,
        columns: sheet.columns,
        rows: sheet.rows,
        padding: settings.padding,
        size: { w: sheet.sheetWidth, h: sheet.sheetHeight },
        powerOfTwo: sheet.isPowerOfTwo
      }
    };
  }

  return {
    meta: {
      fps: settings.fps,
      frameWidth: settings.frameWidth,
      frameHeight: settings.frameHeight,
      columns: sheet.columns,
      rows: sheet.rows,
      padding: settings.padding,
      sheetWidth: sheet.sheetWidth,
      sheetHeight: sheet.sheetHeight,
      powerOfTwo: sheet.isPowerOfTwo
    },
    frames: list
  };
}

export async function exportFramesZip(frames: ProcessedFrame[]) {
  const zip = new JSZip();
  frames.forEach((frame, i) => {
    zip.file(`frame_${String(i + 1).padStart(4, '0')}.png`, frame.blob);
  });
  return zip.generateAsync({ type: 'blob' });
}

export const downloadBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
};
