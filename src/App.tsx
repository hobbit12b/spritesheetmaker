import { useEffect, useMemo, useState } from 'react';
import { Download, Play, Pause } from 'lucide-react';
import { buildManifest, buildSpriteSheet, downloadBlob, exportFramesZip } from './lib/exporters';
import { processFrames } from './lib/imageProcessing';
import { useVideoFrames } from './hooks/useVideoFrames';
import type { ManifestPreset, ProcessedFrame, ProcessingSettings } from './types/sprite';

const presets = [
  { label: '256×256', w: 256, h: 256 },
  { label: '384×384', w: 384, h: 384 },
  { label: '512×512', w: 512, h: 512 }
];

const initialSettings: ProcessingSettings = {
  fps: 12,
  startTime: 0,
  endTime: 0,
  backgroundRemoval: false,
  bgThreshold: 230,
  trim: true,
  stabilize: true,
  pivotMode: 'bottom-center',
  customPivotX: 0.5,
  customPivotY: 1,
  frameWidth: 256,
  frameHeight: 256,
  padding: 2,
  columns: 8,
  loopPreview: true
};

export default function App() {
  const vf = useVideoFrames();
  const [settings, setSettings] = useState<ProcessingSettings>(initialSettings);
  const [processed, setProcessed] = useState<ProcessedFrame[]>([]);
  const [processing, setProcessing] = useState(false);
  const [sheetUrl, setSheetUrl] = useState('');
  const [sheetInfo, setSheetInfo] = useState<ReturnType<typeof buildSpriteSheet> | null>(null);
  const [manifestPreset, setManifestPreset] = useState<ManifestPreset>('generic');
  const [autoPow2, setAutoPow2] = useState(false);
  const [previewPlaying, setPreviewPlaying] = useState(true);
  const [previewIndex, setPreviewIndex] = useState(0);

  const estimateFrames = useMemo(() => {
    const end = settings.endTime || vf.duration;
    const seconds = Math.max(0, end - settings.startTime);
    return Math.ceil(seconds * settings.fps);
  }, [settings.endTime, settings.fps, settings.startTime, vf.duration]);

  useEffect(() => {
    if (!processed.length || !previewPlaying) return;
    const timer = setInterval(() => {
      setPreviewIndex((p) => {
        const next = p + 1;
        if (next >= processed.length) return settings.loopPreview ? 0 : p;
        return next;
      });
    }, Math.round(1000 / settings.fps));
    return () => clearInterval(timer);
  }, [processed, previewPlaying, settings.fps, settings.loopPreview]);

  const runProcessing = async () => {
    setProcessing(true);
    const output = await processFrames(vf.frames, settings);
    setProcessed(output);
    if (sheetUrl) URL.revokeObjectURL(sheetUrl);
    const sheet = buildSpriteSheet(output, settings, autoPow2);
    setSheetInfo(sheet);
    const blob = await new Promise<Blob | null>((resolve) => sheet.canvas.toBlob(resolve, 'image/png'));
    if (blob) setSheetUrl(URL.createObjectURL(blob));
    setProcessing(false);
  };

  const downloadSheet = async () => {
    if (!sheetInfo) return;
    const blob = await new Promise<Blob | null>((resolve) => sheetInfo.canvas.toBlob(resolve, 'image/png'));
    if (blob) downloadBlob(blob, 'spritesheet.png');
  };

  const downloadJson = () => {
    if (!sheetInfo) return;
    const manifest = buildManifest(processed, settings, sheetInfo, manifestPreset);
    const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `manifest.${manifestPreset}.json`);
  };

  const downloadZip = async () => {
    const zip = await exportFramesZip(processed);
    downloadBlob(zip, 'frames.zip');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-7xl p-4 md:p-8">
        <h1 className="text-3xl font-bold">MP4 → SpriteSheet Maker</h1>
        <p className="mt-2 text-slate-300">Pipeline: Import → Bewerken → Export (GitHub Pages-ready, volledig browser-side).</p>

        <section className="mt-6 grid gap-4 rounded-xl border border-slate-700 bg-slate-900 p-4 md:grid-cols-3">
          <div className="md:col-span-2">
            <label className="block rounded-lg border-2 border-dashed border-slate-600 p-6 text-center hover:border-sky-400">
              <input
                type="file"
                accept="video/mp4"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) vf.setVideoFile(f);
                }}
              />
              Sleep MP4 hier of klik om te kiezen
            </label>
            {vf.videoUrl && (
              <video
                src={vf.videoUrl}
                controls
                className="mt-4 max-h-72 w-full rounded-lg"
                onLoadedMetadata={(e) => {
                  const d = e.currentTarget.duration;
                  vf.setDuration(d);
                  setSettings((s) => ({ ...s, endTime: d }));
                }}
              />
            )}
          </div>
          <div className="space-y-3 text-sm">
            <label className="block">Starttijd (s)
              <input type="number" className="mt-1 w-full rounded bg-slate-800 p-2" value={settings.startTime} min={0}
                onChange={(e) => setSettings((s) => ({ ...s, startTime: Number(e.target.value) }))} />
            </label>
            <label className="block">Eindtijd (s)
              <input type="number" className="mt-1 w-full rounded bg-slate-800 p-2" value={settings.endTime} min={0}
                onChange={(e) => setSettings((s) => ({ ...s, endTime: Number(e.target.value) }))} />
            </label>
            <label className="block">FPS ({settings.fps})
              <input type="range" min={1} max={60} value={settings.fps}
                onChange={(e) => setSettings((s) => ({ ...s, fps: Number(e.target.value) }))} className="w-full" />
            </label>
            <p>Geschatte frames: <b>{estimateFrames}</b></p>
            {estimateFrames > 500 && <p className="text-amber-300">Waarschuwing: veel frames kan traag zijn in browser.</p>}
            <button onClick={() => vf.extract(settings)} disabled={!vf.file || vf.extracting} className="w-full rounded bg-sky-600 p-2 font-semibold">
              {vf.extracting ? `Extracting ${(vf.progress * 100).toFixed(0)}%` : 'Extract Frames'}
            </button>
          </div>
        </section>

        <section className="mt-6 rounded-xl border border-slate-700 bg-slate-900 p-4">
          <div className="mb-3 flex flex-wrap gap-2 text-xs">
            <button onClick={vf.selectAll} className="rounded bg-slate-700 px-2 py-1">Select all</button>
            <button onClick={vf.deselectAll} className="rounded bg-slate-700 px-2 py-1">Deselect all</button>
            <button onClick={vf.deleteSelected} className="rounded bg-rose-700 px-2 py-1">Delete selected</button>
            <button onClick={vf.restoreAll} className="rounded bg-slate-700 px-2 py-1">Restore all</button>
            <button onClick={vf.markDuplicates} className="rounded bg-slate-700 px-2 py-1">Mark duplicates</button>
            <button onClick={() => vf.removeDuplicates()} className="rounded bg-slate-700 px-2 py-1">Remove duplicates</button>
            <button onClick={vf.reverseOrder} className="rounded bg-slate-700 px-2 py-1">Reverse</button>
            <button onClick={() => vf.decimate(2)} className="rounded bg-slate-700 px-2 py-1">Remove every 2nd</button>
            <button onClick={() => vf.decimate(3)} className="rounded bg-slate-700 px-2 py-1">Remove every 3rd</button>
          </div>
          <div className="grid max-h-72 grid-cols-4 gap-2 overflow-auto md:grid-cols-8">
            {vf.frames.map((f) => (
              <button key={f.id} onClick={() => vf.toggleSelect(f.id)}
                className={`relative rounded border p-1 ${f.selected ? 'border-sky-400' : 'border-slate-700'} ${f.removed ? 'opacity-30' : ''}`}>
                <img src={f.url} className="h-20 w-full object-contain" />
                <span className="absolute left-1 top-1 rounded bg-black/60 px-1 text-[10px]">#{f.index}</span>
                {typeof f.duplicateScore === 'number' && f.duplicateScore < 6 && (
                  <span className="absolute right-1 top-1 rounded bg-amber-600 px-1 text-[10px]">dup</span>
                )}
              </button>
            ))}
          </div>
          {vf.error && <p className="mt-2 text-rose-400">{vf.error}</p>}
        </section>

        <section className="mt-6 grid gap-4 rounded-xl border border-slate-700 bg-slate-900 p-4 md:grid-cols-4">
          <label className="text-sm">Frame preset
            <select
              className="mt-1 w-full rounded bg-slate-800 p-2"
              onChange={(e) => {
                const p = presets[Number(e.target.value)];
                setSettings((s) => ({ ...s, frameWidth: p.w, frameHeight: p.h }));
              }}
            >
              {presets.map((p, i) => <option value={i} key={p.label}>{p.label}</option>)}
            </select>
          </label>
          <label className="text-sm">Padding
            <select className="mt-1 w-full rounded bg-slate-800 p-2" value={settings.padding} onChange={(e) => setSettings((s) => ({ ...s, padding: Number(e.target.value) }))}>
              <option value={2}>2</option><option value={4}>4</option><option value={8}>8 (custom)</option>
            </select>
          </label>
          <label className="text-sm">Columns
            <select className="mt-1 w-full rounded bg-slate-800 p-2" value={settings.columns} onChange={(e) => setSettings((s) => ({ ...s, columns: Number(e.target.value) }))}>
              {[4, 8, 10, 12].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="text-sm">Pivot
            <select className="mt-1 w-full rounded bg-slate-800 p-2" value={settings.pivotMode}
              onChange={(e) => setSettings((s) => ({ ...s, pivotMode: e.target.value as ProcessingSettings['pivotMode'] }))}>
              <option value="center">center</option>
              <option value="bottom-center">bottom-center</option>
              <option value="top-left">top-left</option>
              <option value="custom">custom</option>
            </select>
          </label>
          {settings.pivotMode === 'custom' && (
            <>
              <label className="text-sm">Custom pivot X
                <input type="number" step={0.01} min={0} max={1} value={settings.customPivotX} onChange={(e) => setSettings((s) => ({ ...s, customPivotX: Number(e.target.value) }))} className="mt-1 w-full rounded bg-slate-800 p-2" />
              </label>
              <label className="text-sm">Custom pivot Y
                <input type="number" step={0.01} min={0} max={1} value={settings.customPivotY} onChange={(e) => setSettings((s) => ({ ...s, customPivotY: Number(e.target.value) }))} className="mt-1 w-full rounded bg-slate-800 p-2" />
              </label>
            </>
          )}
          <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.backgroundRemoval} onChange={(e) => setSettings((s) => ({ ...s, backgroundRemoval: e.target.checked }))} /> Background removal</label>
          <label className="col-span-2 text-sm">Threshold ({settings.bgThreshold})
            <input type="range" min={0} max={255} value={settings.bgThreshold} onChange={(e) => setSettings((s) => ({ ...s, bgThreshold: Number(e.target.value) }))} className="w-full" />
          </label>
          <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.trim} onChange={(e) => setSettings((s) => ({ ...s, trim: e.target.checked }))} /> Trim transparantie</label>
          <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.stabilize} onChange={(e) => setSettings((s) => ({ ...s, stabilize: e.target.checked }))} /> Stabiliseer animatie (anchor)</label>
          <button onClick={runProcessing} disabled={!vf.activeFrames.length || processing} className="col-span-4 rounded bg-emerald-600 p-2 font-semibold">
            {processing ? 'Processing...' : 'Apply processing & build sheet'}
          </button>
        </section>

        <section className="mt-6 grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-700 bg-slate-900 p-4">
            <h2 className="mb-2 font-semibold">Animatie preview</h2>
            <div className="flex items-center gap-2">
              <button onClick={() => setPreviewPlaying((p) => !p)} className="rounded bg-slate-700 p-2">{previewPlaying ? <Pause size={16} /> : <Play size={16} />}</button>
              <label><input type="checkbox" checked={settings.loopPreview} onChange={(e) => setSettings((s) => ({ ...s, loopPreview: e.target.checked }))} /> loop</label>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div>
                <p className="text-xs text-slate-300">Original extracted</p>
                {vf.activeFrames[previewIndex] && <img src={vf.activeFrames[previewIndex].url} className="h-48 w-full rounded bg-slate-950 object-contain" />}
              </div>
              <div>
                <p className="text-xs text-slate-300">Processed</p>
                {processed[previewIndex] && <img src={processed[previewIndex].url} className="h-48 w-full rounded bg-slate-950 object-contain" />}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-700 bg-slate-900 p-4">
            <h2 className="font-semibold">Export</h2>
            <div className="mt-2 flex items-center gap-2 text-sm">
              <label>JSON preset</label>
              <select className="rounded bg-slate-800 p-1" value={manifestPreset} onChange={(e) => setManifestPreset(e.target.value as ManifestPreset)}>
                <option value="generic">generic</option>
                <option value="phaser-like">phaser-like</option>
              </select>
            </div>
            <label className="mt-2 block text-sm"><input type="checkbox" checked={autoPow2} onChange={(e) => setAutoPow2(e.target.checked)} /> Auto expand naar nearest power-of-two</label>
            {sheetInfo && (
              <div className="mt-2 text-xs text-slate-300">
                <p>total frames: {processed.length}</p>
                <p>frame size: {settings.frameWidth} × {settings.frameHeight}</p>
                <p>columns/rows: {sheetInfo.columns}/{sheetInfo.rows}</p>
                <p>padding: {settings.padding}</p>
                <p>sheet: {sheetInfo.sheetWidth} × {sheetInfo.sheetHeight}</p>
                <p>power-of-two: {sheetInfo.isPowerOfTwo ? 'yes' : 'no'}</p>
                {!sheetInfo.isPowerOfTwo && <p className="text-amber-300">Suggestie: {sheetInfo.nearestPow2Width} × {sheetInfo.nearestPow2Height}</p>}
              </div>
            )}
            {sheetUrl && <img src={sheetUrl} className="mt-3 max-h-56 w-full rounded bg-slate-950 object-contain" />}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button onClick={downloadSheet} className="rounded bg-sky-600 p-2 text-sm font-semibold"><Download size={14} className="mr-1 inline" />PNG</button>
              <button onClick={downloadJson} className="rounded bg-sky-600 p-2 text-sm font-semibold"><Download size={14} className="mr-1 inline" />JSON</button>
              <button onClick={downloadZip} className="rounded bg-sky-600 p-2 text-sm font-semibold"><Download size={14} className="mr-1 inline" />ZIP frames</button>
              <button
                onClick={() => {
                  const packageObj = {
                    hasSheet: Boolean(sheetInfo),
                    hasManifest: processed.length > 0,
                    frameCount: processed.length,
                    frameSize: [settings.frameWidth, settings.frameHeight],
                    columns: settings.columns
                  };
                  alert(`Placeholder game-generator hook:\n${JSON.stringify(packageObj, null, 2)}`);
                }}
                className="rounded bg-emerald-700 p-2 text-sm font-semibold"
              >
                Genereer spel met deze sheet
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
