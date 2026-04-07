import { useMemo, useState } from 'react';
import { extractFramesFromVideo } from '../lib/frameExtraction';
import { findDuplicates } from '../lib/imageProcessing';
import type { FrameRecord, ProcessingSettings } from '../types/sprite';

export function useVideoFrames() {
  const [file, setFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string>('');
  const [duration, setDuration] = useState<number>(0);
  const [extracting, setExtracting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [frames, setFrames] = useState<FrameRecord[]>([]);
  const [originalFrames, setOriginalFrames] = useState<FrameRecord[]>([]);
  const [error, setError] = useState<string>('');

  const activeFrames = useMemo(() => frames.filter((f) => !f.removed), [frames]);

  const setVideoFile = (next: File) => {
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const url = URL.createObjectURL(next);
    setVideoUrl(url);
    setFile(next);
    setFrames([]);
    setOriginalFrames([]);
    setError('');
  };

  const extract = async (settings: ProcessingSettings) => {
    if (!file) return;
    try {
      setExtracting(true);
      setProgress(0);
      const output = await extractFramesFromVideo(file, settings.startTime, settings.endTime || duration, settings.fps, setProgress);
      setFrames(output);
      setOriginalFrames(output);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Onbekende fout bij extractie');
    } finally {
      setExtracting(false);
    }
  };

  const markDuplicates = async () => {
    const scores = await findDuplicates(frames);
    setFrames((prev) =>
      prev.map((frame) => ({
        ...frame,
        duplicateScore: scores.get(frame.id)
      }))
    );
  };

  const removeDuplicates = (threshold = 6) => {
    setFrames((prev) => prev.map((f) => ({ ...f, removed: (f.duplicateScore ?? 999) < threshold ? true : f.removed })));
  };

  const toggleSelect = (id: string) => {
    setFrames((prev) => prev.map((f) => (f.id === id ? { ...f, selected: !f.selected } : f)));
  };

  const selectAll = () => setFrames((prev) => prev.map((f) => ({ ...f, selected: !f.removed })));
  const deselectAll = () => setFrames((prev) => prev.map((f) => ({ ...f, selected: false })));
  const deleteSelected = () => setFrames((prev) => prev.map((f) => (f.selected ? { ...f, removed: true, selected: false } : f)));

  const restoreAll = () => {
    setFrames(originalFrames.map((f, i) => ({ ...f, index: i, selected: false, removed: false })));
  };

  const reverseOrder = () => {
    setFrames((prev) => [...prev].reverse().map((f, i) => ({ ...f, index: i })));
  };

  const decimate = (every = 2) => {
    setFrames((prev) => prev.map((f, i) => ({ ...f, removed: i % every === every - 1 ? true : f.removed })));
  };

  return {
    file,
    videoUrl,
    duration,
    setDuration,
    extracting,
    progress,
    frames,
    activeFrames,
    error,
    setVideoFile,
    extract,
    toggleSelect,
    selectAll,
    deselectAll,
    deleteSelected,
    restoreAll,
    markDuplicates,
    removeDuplicates,
    reverseOrder,
    decimate
  };
}
