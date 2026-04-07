# SpriteSheetMaker (MP4 → SpriteSheet)

Een browser-first React + TypeScript app die MP4-video omzet naar game-klare spritesheets.

## Features

- MP4 upload + videopreview
- Frame extractie met instelbare start/eind/fps
- Bulk selectie/verwijderen/herstellen
- Duplicate marking en remove-duplicates
- Achtergrondverwijdering (threshold fallback)
- Trim + stabiele anchor/pivot plaatsing (anti-jump)
- Vaste frame presets: 256/384/512
- Vaste grid layout met columns + padding
- Export:
  - PNG spritesheet
  - JSON manifest (generic + phaser-like)
  - ZIP met losse PNG frames
- Animatie preview (original vs processed)
- Power-of-two waarschuwing + optionele auto-expand
- Placeholder knop: "Genereer spel met deze sheet"

## Stack

- React 18
- TypeScript
- Vite
- Tailwind CSS
- JSZip

## Installatie

```bash
npm install
```

## Ontwikkelen

```bash
npm run dev
```

## Build

```bash
npm run build
```

## Deploy naar GitHub Pages

1. Build lokaal:
   ```bash
   npm run build
   ```
2. Publiceer inhoud van `dist/` naar je `gh-pages` branch of via GitHub Actions.
3. `vite.config.ts` gebruikt `base: './'`, dus statische hosting op GitHub Pages werkt zonder backend.

## Opmerkingen

- Extractie gebruikt browser video seeking + canvas capture (geen verplichte backend).
- Voor zeer lange/high-fps video’s wordt een performancewaarschuwing getoond.
