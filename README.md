<img src="public/icon-192.png" width="72" alt="" align="left" />

# Jazzbook

A free chord-chart player for jazz standards and more. It runs in the browser on iPhone, iPad and desktop, installs as an app, and works offline.

**Live:** https://jazzbook.app · **Source:** https://github.com/ytkimirti/jazzbook

![Desktop: library, chart and player](docs/screenshots/desktop.png)

## What it does

- **2,200+ chord charts.** Chord changes only (no melodies or lyrics), decoded from the free community playlists in the open `irealb://` format. Search, sort, favorites, playlists, recently viewed and edited.
- **Charts that read like a real book.** Big condensed chord symbols with the flat raised and the quality stacked under it, repeat brackets, endings, codas, segnos, section boxes and time signatures. Crowded bars are measured and squeezed so nothing overlaps.
- **Play-along backing.** Piano or guitar comping, bass, drums and an optional pad in 35 styles (swing, bossa, samba, latin, funk, waltz, ballad and more). Repeats, tempo, transpose, half or double bar length, count-in, metronome, reverb, embellished chords.
- **Loop any bars.** Drag across bars (touch and hold, then drag, on a phone or tablet) to select them; play loops the selection until you tap the chart again.
- **Real recorded sounds.** A sampled grand piano, upright bass and a recorded jazz kit with ride, hi-hats, snare, kick and hand percussion.
- **Practice modes.** Raise the tempo every chorus, or move the key every chorus (up a half step, around the cycle of fourths, and so on).
- **Easy transcription.** Write a chart as plain text (`[A] Cmaj7 | Am7 | Dm7 G7 |`) with a keypad for chords and symbols and a live preview next to it.
- **Sharing.** Import and export `irealb://` links and playlists, share links, print or save as PDF, export MIDI and WAV.
- **Chord diagrams** for piano, guitar and ukulele.
- **Your data, your choice.** Everything works without an account and stays on your device. Optionally sign in to sync favorites, playlists, your songs and edits across devices, or back up everything to a file and restore it anywhere.

<p align="center"><img src="docs/screenshots/phone.png" alt="Phone: song list and chart" width="640"></p>

![Editor with live preview](docs/screenshots/editor.png)

## Keyboard

`Space` plays and stops, arrow keys move between songs, `+` and `-` transpose, `/` focuses search, `Cmd/Ctrl+S` saves in the editor.

## Develop

```sh
bun install
bun run dev        # dev server, with /api served from api/ (needs .env.local for sign-in and sync)
bun test           # form, timing and round-trip checks over the whole library
bun run build      # typecheck and production build
```

- Library data: `bun scripts/build-data.ts <saved main-playlists.html>` writes `public/data/library.json`. Built-in song ids are hashes of title and composer, so rebuilding keeps favorites and edits.
- Instrument and drum samples: `bun scripts/build-samples.ts` downloads, trims and encodes them into `public/samples/` (needs ffmpeg).
- Stack: Vite, React, TypeScript, Web Audio. User data lives in IndexedDB and syncs between open tabs.
- Optional accounts and sync: Clerk for sign-in (loaded from Clerk's CDN only when someone opens sign-in or is already signed in) and a Vercel Function, `api/sync.ts`, that stores each account's data in Upstash Redis. Local dev reads `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `VITE_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` from `.env.local` (`vercel -Q ~/.vercel-ytkimirti env pull .env.local`); `bun run dev -- --port 4565` then serves the app and `/api/sync` together. Sync design notes are at the top of `src/sync/schema.ts` and `src/sync/engine.ts`.
- Backup: Settings > Back up my data writes a versioned JSON file; Restore from file merges it in or replaces local data.
- Deploy: Vercel, personal account (`vercel -Q ~/.vercel-ytkimirti deploy --prod`).

## Credits

- Piano: [Salamander Grand Piano](https://github.com/Tonejs/audio/tree/master/salamander) by Alexander Holm (CC BY 3.0).
- Other instruments: MusyngKite soundfont (CC BY-SA 3.0), rendered by [gleitz/midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts). The derived samples in `public/samples` keep that license.
- Drums and percussion: [Virtuosity Drums](https://github.com/sfzinstruments/virtuosity_drums) by Versilian Studios and Karoryfer Samples (CC0). Brushes and clicks are synthesized.
- Chord font: Open Sans (SIL Open Font License).
