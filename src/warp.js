// Tunnel temporel dessiné sur un canvas 2D : des traits de lumière qui fuient depuis le centre.
// Sert à la fois sur la page d'accueil (départ) et pendant le chargement du musée (arrivée).
export function startWarp(canvas) {
  const ctx = canvas.getContext('2d');
  const stars = Array.from({ length: 420 }, () => ({ a: Math.random() * Math.PI * 2, r: Math.random(), w: 0.4 + Math.random() * 1.6, hue: Math.random() < 0.7 ? 190 : 42 }));
  let speed = 0.25, target = 0.25, raf = 0, last = performance.now(), running = true;
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(canvas.clientWidth * dpr); canvas.height = Math.round(canvas.clientHeight * dpr);
  }
  resize();
  addEventListener('resize', resize);
  function frame(now) {
    if (!running) return;
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    speed += (target - speed) * Math.min(1, dt * 2.5);
    const w = canvas.width, h = canvas.height, cx = w / 2, cy = h / 2, R = Math.hypot(cx, cy);
    ctx.fillStyle = `rgba(4,6,12,${0.28 + 0.2 / (1 + speed)})`; ctx.fillRect(0, 0, w, h);
    ctx.lineCap = 'round';
    for (const s of stars) {
      const r0 = s.r;
      s.r += dt * speed * (0.15 + s.r * 1.6);
      if (s.r > 1) { s.r = Math.random() * 0.08; s.a = Math.random() * Math.PI * 2; continue; }
      const x0 = cx + Math.cos(s.a) * r0 * R, y0 = cy + Math.sin(s.a) * r0 * R;
      const x1 = cx + Math.cos(s.a) * s.r * R, y1 = cy + Math.sin(s.a) * s.r * R;
      ctx.strokeStyle = `hsla(${s.hue},95%,${62 + s.r * 25}%,${Math.min(1, 0.15 + s.r * 1.2)})`;
      ctx.lineWidth = s.w * (0.4 + s.r * 2.4) * (w / 1400);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.35);
    g.addColorStop(0, `rgba(160,240,255,${Math.min(0.5, 0.05 * speed)})`); g.addColorStop(1, 'rgba(160,240,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return {
    setSpeed(v) { target = v; },
    stop() { running = false; cancelAnimationFrame(raf); removeEventListener('resize', resize); },
  };
}
