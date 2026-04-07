export type PivotMode = 'center' | 'bottom-center' | 'top-left' | 'custom';

export type FrameRecord = {
  id: string;
  index: number;
  time: number;
  blob: Blob;
  url: string;
  width: number;
  height: number;
  selected: boolean;
  removed: boolean;
  duplicateScore?: number;
};

export type ProcessingSettings = {
  fps: number;
  startTime: number;
  endTime: number;
  backgroundRemoval: boolean;
  bgThreshold: number;
  trim: boolean;
  stabilize: boolean;
  pivotMode: PivotMode;
  customPivotX: number;
  customPivotY: number;
  frameWidth: number;
  frameHeight: number;
  padding: number;
  columns: number;
  loopPreview: boolean;
};

export type TrimInfo = {
  trimmed: boolean;
  spriteSourceSize: { x: number; y: number; w: number; h: number };
  sourceSize: { w: number; h: number };
  bbox: { x: number; y: number; w: number; h: number };
  anchor: { x: number; y: number };
};

export type ProcessedFrame = {
  id: string;
  index: number;
  canvas: HTMLCanvasElement;
  blob: Blob;
  url: string;
  trimInfo: TrimInfo;
};

export type ManifestPreset = 'generic' | 'phaser-like';
