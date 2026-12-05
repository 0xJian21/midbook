# Midbook v2 assets (for HANDOVER_V2)

Unzip into the repo as `design/` (keep it out of `public/` except what you ship).

- brand-kit/ : the mascot (teal dome/blob with two eyes) and its states, logo (mono and color), app icon, color/type tokens, brand sheet. Use mascot SVG for the orbit hero centre and the favicon (public/favicon.svg).
- references/gaoshan-landing/ : frames of the orbit landing vibe (https://x.com/GaoShanZkk/status/2128040860269076676).
- references/kompose/ : Kompose (kompose.xyz) chat/tool-card UI.
- references/console-prev/ : the earlier chat-first console design Jian liked (mascot in chat, sidebar). Match this layout for Track 2.

Answers to Claude's questions:
1. Mascot/brand kit = brand-kit/ here. Commit it as a new asset in the repo (re-exported now, so it's in hackathon commit history).
2. Plugins: build new from existing connectors. OK.
3. Connector status: show the real status (live / read-only / not configured). No fake green. OK.
4. Mock /api/execute in Playwright. A live fill only via test:live:m7, with Jian's OK each time. OK.
Go ahead: "Do Track 2".
