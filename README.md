# Changes

Free web chord-chart player for jazz standards and more. Works offline on iPhone, iPad and desktop (installable PWA).

- 2,200+ chord charts (chord changes only) from the free community playlists in the open irealb:// format
- Play-along backing (piano/guitar, bass, drums) in 35 styles, transpose, tempo, repeats, practice modes
- Easy text transcription editor with live preview; import/export irealb:// links, MIDI and WAV export

Dev: `bun install && bun run dev`. Data: `bun scripts/build-data.ts <saved main-playlists.html>`, samples: `bun scripts/fetch-samples.ts`.

Sounds: FluidR3 GM soundfont by Frank Wen (CC BY 3.0), rendered by gleitz/midi-js-soundfonts.
