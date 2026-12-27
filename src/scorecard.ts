// Shareable 1200x630 score card (Open-Graph sized), drawn locally — no backend.
export interface ScoreCardData {
  rank: string; score: number; flick: number; tracking: number; decision: number;
  accuracy: number; avgReactionMs: number; maxCombo: number; tag?: string;
}

export function scoreCardText(d: ScoreCardData): string {
  return `SKYLINE FLICK — ${d.rank} · ${d.score.toLocaleString()} pts ` +
    `(Flick ${d.flick.toLocaleString()} / Tracking ${d.tracking.toLocaleString()} / ` +
    `Decision ${d.decision.toLocaleString()}, ${d.accuracy}% accuracy, ` +
    `${d.avgReactionMs}ms avg reaction, x${d.maxCombo} max combo). 90 seconds, three skills — beat that.`;
}

export function downloadScoreCard(d: ScoreCardData): void {
  const cv = document.createElement('canvas');
  cv.width = 1200; cv.height = 630;
  const c = cv.getContext('2d')!;
  const grad = c.createLinearGradient(0, 0, 1200, 630);
  grad.addColorStop(0, '#07182b'); grad.addColorStop(1, '#0d3a5c');
  c.fillStyle = grad; c.fillRect(0, 0, 1200, 630);
  // skyline silhouette
  c.fillStyle = 'rgba(20,70,110,.85)';
  const heights = [150, 230, 180, 300, 210, 340, 190, 260, 160, 290, 220, 170];
  heights.forEach((h, i) => c.fillRect(i * 102, 630 - h, 88, h));
  c.fillStyle = 'rgba(255,214,120,.9)';
  for (let i = 0; i < 140; i++) {
    const x = (i * 173) % 1180 + 8, y = 630 - ((i * 97) % 300) - 18;
    c.fillRect(x, y, 5, 7);
  }
  c.textAlign = 'center';
  c.fillStyle = '#7fd4ff'; c.font = '800 44px sans-serif';
  c.fillText('SKYLINE FLICK', 600, 92);
  c.fillStyle = '#ffd678'; c.font = '800 54px sans-serif';
  c.fillText(d.rank, 600, 162);
  c.fillStyle = '#ffffff'; c.font = '900 150px sans-serif';
  c.fillText(d.score.toLocaleString(), 600, 310);
  c.font = '700 34px sans-serif'; c.fillStyle = '#bfe6ff';
  c.fillText(
    `FLICK ${d.flick.toLocaleString()}   ·   TRACKING ${d.tracking.toLocaleString()}   ·   DECISION ${d.decision.toLocaleString()}`,
    600, 392);
  c.font = '600 30px sans-serif';
  c.fillText(`${d.accuracy}% accuracy   ·   ${d.avgReactionMs}ms avg reaction   ·   x${d.maxCombo} max combo`, 600, 446);
  if (d.tag) { c.fillStyle = '#ffd678'; c.font = '800 36px sans-serif'; c.fillText(d.tag, 600, 510); }
  c.fillStyle = 'rgba(191,230,255,.75)'; c.font = '600 26px sans-serif';
  c.fillText('90 seconds · three skills · one hand', 600, 578);
  cv.toBlob((blob) => {
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `skyline-flick-${d.score}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }, 'image/png');
}
