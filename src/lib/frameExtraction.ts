import type { FrameRecord } from '../types/sprite';

const seekTo = (video: HTMLVideoElement, time: number) =>
  new Promise<void>((resolve, reject) => {
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('Failed to seek video frame'));
    };
    const cleanup = () => {
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
    };
    video.addEventListener('seeked', onSeeked);
    video.addEventListener('error', onError);
    video.currentTime = Math.min(time, Math.max(0, video.duration - 0.01));
  });

const canvasToBlob = async (canvas: HTMLCanvasElement): Promise<Blob> => {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Canvas export failed');
  return blob;
};

export async function extractFramesFromVideo(
  file: File,
  startTime: number,
  endTime: number,
  fps: number,
  onProgress: (value: number) => void
): Promise<FrameRecord[]> {
  const video = document.createElement('video');
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  video.src = URL.createObjectURL(file);
  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error('Kan video metadata niet lezen.'));
  });

  const safeStart = Math.max(0, Math.min(startTime, video.duration));
  const safeEnd = Math.max(safeStart, Math.min(endTime || video.duration, video.duration));
  const step = 1 / Math.max(1, fps);
  const times: number[] = [];
  for (let t = safeStart; t <= safeEnd + 0.0001; t += step) {
    times.push(Number(t.toFixed(5)));
  }

  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Kan canvas context niet maken');

  const frames: FrameRecord[] = [];
  for (let i = 0; i < times.length; i += 1) {
    await seekTo(video, times[i]);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await canvasToBlob(canvas);
    const url = URL.createObjectURL(blob);
    frames.push({
      id: crypto.randomUUID(),
      index: i,
      time: times[i],
      blob,
      url,
      width: canvas.width,
      height: canvas.height,
      selected: false,
      removed: false
    });
    onProgress((i + 1) / times.length);
  }
  URL.revokeObjectURL(video.src);
  return frames;
}
