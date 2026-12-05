# Midbook brand kit — DRAFT (pre-kickoff)
Built from the console mascot (Mascot.tsx: path `M18 27 C18 9, 62 9, 62 27 C62 37, 18 37, 18 27 Z`, eyes, highlight, level line; gradient #2DD4A7 → #6E8BFF).
ETHGlobal from-scratch rule: treat as draft; re-export finals into the repo after 1:00 AM MYT Dec 4 (see src/).

- logo/    mark (color, white, black), lockup (color on dark / on light, white, black). Wordmark = Inter Bold, outlined paths.
- icon/    app icon, 1024 rounded square, dark bg.
- mascot/  idle, thinking, happy, alert.
- sheets/  brand sheet (2400x1600), colour+type, data-viz (PNG + source HTML).
- tokens/  tokens.json, tokens.css.
- src/     generator (build.mjs, wordmark.py). `npm i && python3 wordmark.py && node build.mjs`.
Every SVG has 512 and 1024 PNG (transparent, except icon corners/sheets). Fonts: Inter, JetBrains Mono (OFL, Google Fonts).
Colour = risk only (teal healthy / amber drifting / rose breached) in data; long/short are neutral greys.
