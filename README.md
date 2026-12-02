<img src="public/icon-192.png" width="72" alt="" align="left" />

# Jazzbook

A free chord-chart player for jazz standards and more. It runs in the browser on iPhone, iPad and desktop, installs as an app, and works offline.

**Live:** https://jazzbook.app

![Desktop: library, chart and player](docs/screenshots/desktop.png)

## What it does

- **2,200+ chord charts.** Chord changes only (no melodies or lyrics), decoded from the free community playlists in the open `irealb://` format. Search, sort, favorites, playlists, recently viewed and edited.
- **Charts that read like a real book.** Big condensed chord symbols with the flat raised and the quality stacked under it, repeat brackets, endings, codas, segnos, section boxes and time signatures. Crowded bars are measured and squeezed so nothing overlaps.
- **Play-along backing.** Piano or guitar comping, bass, drums and an optional pad in 35 styles (swing, bossa, samba, latin, funk, waltz, ballad and more). Repeats, tempo, transpose, half or double bar length, count-in, metronome, reverb, embellished chords.
- **Practice modes.** Raise the tempo every chorus, or move the key every chorus (up a half step, around the cycle of fourths, and so on).
- **Easy transcription.** Write a chart as plain text (`[A] Cmaj7 | Am7 | Dm7 G7 |`) with a keypad for chords and symbols and a live preview next to it.
- **Sharing.** Import and export `irealb://` links and playlists, share links, print or save as PDF, export MIDI and WAV.
- **Chord diagrams** for piano, guitar and ukulele.

<p align="center"><img src="docs/screenshots/phone.png" alt="Phone: song list and chart" width="640"></p>

![Editor with live preview](docs/screenshots/editor.png)

## Keyboard

`Space` plays and stops, arrow keys move between songs, `+` and `-` transpose, `/` focuses search, `Cmd/Ctrl+S` saves in the editor.

## Develop

```sh
bun install
bun run dev        # dev server
bun test           # form, timing and round-trip checks over the whole library
bun run build      # typecheck and production build
```

- Library data: `bun scripts/build-data.ts <saved main-playlists.html>` writes `public/data/library.json`. Built-in song ids are hashes of title and composer, so rebuilding keeps favorites and edits.
- Instrument samples: `bun scripts/fetch-samples.ts` downloads them into `public/samples/`.
- Stack: Vite, React, TypeScript, Web Audio. User data lives in IndexedDB and syncs between open tabs.
- Deploy: Vercel, personal account (`vercel -Q ~/.vercel-ytkimirti deploy --prod`).

## Credits

- Sounds: FluidR3 GM soundfont by Frank Wen (CC BY 3.0), rendered by gleitz/midi-js-soundfonts. Drums are synthesized.
- Chord font: Open Sans (SIL Open Font License).
