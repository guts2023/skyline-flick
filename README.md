# Skyline Flick — Cloud9 x JetBrains (Category 3: Event Mini Game)

90-second booth challenge: **Flick** (30s) → **Tracking** (30s) → **Decision** (30s).
Mouse/touch, one hand, no tutorial. Offline local leaderboard + second-screen view.
Original name/art; no Cloud9/Riot assets. Plan: `../cloud9-plan.md`. Deadline 2027-01-13 03:00 Beijing; internal submit 2027-01-12 evening.

## Run
```bash
npm install
npm run dev      # local dev
npm run build    # tsc + vite build -> dist/ (verified 2026-12-25 evening, JS 16.5 kB / gzip 6.7 kB)
npm run preview  # serve dist/
```
Second screen leaderboard: open `?screen=leaderboard` (syncs via localStorage storage events).

## Done (2026-12-25, ahead of schedule — M1+M2 skeleton)
- TypeScript + Vite + Canvas 2D scaffold, single rAF loop, DPR-aware resize.
- Full loop: attract (with leaderboard) → 3s countdown → Flick → Tracking → Decision → results → play again.
- Flick: spawning targets, ttl ring, combo multiplier, adaptive size/spawn rate, miss/expire breaks combo.
- Tracking: Lissajous comet, speeds up, dwell scoring (~110 pts/s on target), green feedback ring.
- Decision: shape+color prompt switches every 5s (colorblind double-encoding), decoys drift/bounce,
  wrong hit = -150 + 0.5s lockout flash.
- Scoring: per-phase scores, accuracy, avg reaction ms, max combo, rank (Bronze→Skyline).
- Results: real 3-axis radar chart (canvas), 3-letter initials entry, Top-10 localStorage leaderboard.
- Booth mode: Kiosk fullscreen button, Esc → attract, Space → start, 20s idle auto-reset on attract/results,
  touch compatible (`touch-action: none`, pointer events), crosshair cursor, particles + score floaters.
- Build + preview smoke test passed (page and JS asset return 200).

## Done (2026-12-25 evening — SFX, transitions, difficulty audit)
- WebAudio synthesized SFX (`src/audio.ts`, no audio files): hit pitch climbs a pentatonic
  ladder with combo, combo-milestone sparkle (every ×10), miss thud, flick-expire sigh,
  wrong-target buzz, decision prompt-change blip, soft 250ms tick while dwelling on the
  comet, countdown beeps (3/2/1), phase-start sting, results fanfare, save jingle, UI click.
  Master gain + compressor; AudioContext created/resumed only on a user gesture
  (pointerdown/keydown/start). Mute via **M** key or 🔊/🔇 button (bottom-left),
  persisted in localStorage (`skyline-flick-muted-v1`); M is ignored while typing initials.
- Phase transition banner (non-blocking, 1.5s auto-fade): GET READY / 1·FLICK /
  2·TRACKING / 3·DECISION with one-line instructions. Attract animation: drifting
  glowing orbs in the target palette (also on the leaderboard second screen), twinkling
  skyline windows, floating title, glowing START button, staggered fade-up on
  attract/results; `prefers-reduced-motion` disables the CSS motion.
- Bugfix: after a wrong Decision hit, the "Hit only: …" prompt is restored when the
  0.5s lockout ends (previously "✖ WRONG TARGET!" stayed until the next prompt switch).
- Difficulty audit (scoring口径 unchanged; only two clear-reason fixes):
  - Tracking comet: phase time is now integrated (`t += dt*speed`), so speed really
    ramps 1×→2×. The old `sin(t*1.15*speed)` form had effective angular rate
    `1.15*(speed + t/30)`, i.e. ~3× by 30s — late-phase dwell collapsed unfairly.
  - Tracking points: fractional carry instead of `Math.round(dt*110)` per frame,
    which paid ~120 pts/s at 30/60/120Hz, ~144 at 144Hz and 0 at 240Hz.
    Now exactly the intended 110 pts/s at any refresh rate (max 3,300/phase).
  - Left as-is after checking ceilings: Flick spawns ≈45 targets/30s (interval
    0.85→0.50s, cap 3, radius ~52→~30px, ttl ~1.3→~0.95s); Decision ≈55 spawns,
    ~24 correct (40% forced + accidental matches), prompt switch every 5s is its ramp.
    Radar denominators (4000/3000/3000) and rank thresholds (Skyline 9,000) still fit:
    a strong run ≈ 3,500 + 2,000 + 2,500 ≈ 8,000 (Diamond), Skyline stays expert-only.
    Whether Flick's spawn interval leaves idle gaps for fast players needs real playtest.
- `npm run build` passed; preview smoke test 200 with mute/banner markup present.
  Local only — not pushed/published (awaiting user confirmation).

## Done (2026-12-26 evening — score card + board tools)
- `src/scorecard.ts`: results screen downloads a 1200×630 score-card PNG
  (rank/total/phase scores/accuracy/reaction/combo/tag, skyline art, all local)
  and copies a one-line English result text to the clipboard.
- Attract screen board tools: EXPORT BOARD (JSON backup), IMPORT (validated/
  sanitized restore), CLEAR DAY (two-tap confirm). Board names HTML-escaped.
- `npm run build` passed (JS 20.87 kB / gzip 8.07 kB); preview smoke 200.
  Local only — not pushed/published (awaiting user confirmation).

## Next steps
1. Playtest feel (human): Flick idle gaps at high skill, comet 2× end-speed, SFX volume
   on booth speakers; verify 90s pacing end-to-end.
3. Vitest unit tests (scoring/difficulty/board) + Playwright smoke (start→results→save).
4. JetBrains evidence: open in WebStorm once trial code arrives, add real `.idea/` + `.junie/rules`,
   record workflow for `AI_SHOWCASE.md` (do not fabricate).
5. Deploy GitHub Pages + itch.io, MIT LICENSE — push/deploy **waiting on user confirmation**
   (public repo `guts2023/skyline-flick` exists; nothing pushed in this session).
