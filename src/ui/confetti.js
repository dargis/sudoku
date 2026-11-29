// Confettis de victoire sur <canvas> (léger, ~2,5 s, 60 i/s).
export function confetti(canvas, { reduced = false } = {}) {
  if (reduced) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = (canvas.width = innerWidth * dpr), h = (canvas.height = innerHeight * dpr);
  canvas.style.display = 'block';
  const g = canvas.getContext('2d');
  const css = getComputedStyle(document.documentElement);
  const colors = ['--accent', '--c1', '--c2', '--c3', '--c4'].map((v) => css.getPropertyValue(v).trim() || '#5b7cfa');
  const parts = [...Array(160)].map(() => ({
    x: w / 2 + (Math.random() - 0.5) * w * 0.3, y: h * 0.42,
    vx: (Math.random() - 0.5) * 22 * dpr, vy: (-Math.random() * 20 - 8) * dpr,
    s: (Math.random() * 6 + 4) * dpr, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.4,
    c: colors[(Math.random() * colors.length) | 0], shape: Math.random() < 0.5,
  }));
  const t0 = performance.now();
  function frame(t) {
    const life = (t - t0) / 2600;
    g.clearRect(0, 0, w, h);
    for (const p of parts) {
      p.vy += 0.55 * dpr; p.vx *= 0.985; p.vy *= 0.985;
      p.x += p.vx; p.y += p.vy; p.r += p.vr;
      g.save();
      g.globalAlpha = Math.max(0, 1 - life * life);
      g.translate(p.x, p.y); g.rotate(p.r);
      g.fillStyle = p.c;
      if (p.shape) g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      else { g.beginPath(); g.arc(0, 0, p.s / 3, 0, Math.PI * 2); g.fill(); }
      g.restore();
    }
    if (life < 1) requestAnimationFrame(frame);
    else { g.clearRect(0, 0, w, h); canvas.style.display = 'none'; }
  }
  requestAnimationFrame(frame);
}
