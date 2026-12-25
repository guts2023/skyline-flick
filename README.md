# Skyline Flick

A 90-second aim-training mini game built for the **Cloud9 x JetBrains Hackathon**
(Event Mini Game category) — designed for a booth/kiosk: one hand, mouse or
touch, no tutorial needed.

Three 30-second phases back to back:

1. **Flick** — targets spawn and shrink; click them before their timer ring
   empties. Combo multiplier, adaptive size/spawn rate, a miss breaks the combo.
2. **Tracking** — keep your cursor on a speeding comet (Lissajous path);
   dwell time scores, green ring when you're on target.
3. **Decision** — a shape+color prompt switches every 5 seconds; hit matching
   targets, avoid decoys. Wrong hit: -150 and a 0.5s lockout flash.
   Shape+color double-encoding keeps it colorblind-friendly.

Results show per-phase scores, accuracy, average reaction time, max combo, a
rank (Bronze to Skyline), and a 3-axis radar chart. Enter 3-letter initials to
join the offline Top-10 leaderboard (localStorage).

## Booth mode

- **Kiosk** button: fullscreen attract screen; **Space** starts, **Esc**
  returns to attract, 20s idle auto-resets.
- Second-screen leaderboard: open the same page with `?screen=leaderboard`
  (syncs live via localStorage storage events).
- Fully offline once loaded; no accounts, no tracking.

## Run it

```bash
npm install
npm run dev      # local development
npm run build    # type-check + production build into dist/
npm run preview  # serve the production build
```

Built with TypeScript + Vite + Canvas 2D. Original name and art; no
Cloud9/Riot assets.
