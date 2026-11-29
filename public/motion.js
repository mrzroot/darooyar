// Section motion for Darooyar (#schedule): drifting medicine capsules; when two that interact collide (or a click throws a pair together) a coral interaction warning lights up and they are pushed apart.
(function boot(tries) {
  // the intro page is rendered by React after this deferred script runs, so wait for the section
  const hero = document.querySelector('#schedule');
  if (!hero) { if (tries) setTimeout(boot, 100, tries - 1); return; }
  const canvas = document.createElement('canvas');
  canvas.className = 'site-motion';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;border-radius:inherit';
  hero.style.position = 'relative';
  hero.style.isolation = 'isolate';
  hero.prepend(canvas);
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = { x: 0.5, y: 0.5, inside: false };
  let w = 0, h = 0, raf = 0, visible = true, t = 0;
  const color = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    w = hero.clientWidth; h = hero.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  // --- subject-specific state and drawing ---
  const card = hero.querySelector('.fridge-card');
  const R = 13, L = 30, CR = 7;
  // kind 0 = levothyroxine; it interacts with 1 (calcium) and 2 (iron); 3 and 4 interact with each other
  const clash = new Set(['0-1', '0-2', '3-4']);
  const bad = (a, b) => clash.has(Math.min(a.kind, b.kind) + '-' + Math.max(a.kind, b.kind));
  const caps = Array.from({ length: 5 }, (_, i) => ({ kind: i, x: 40 + i * 50, y: 30 + (i % 2) * 30, vx: Math.cos(i * 2.4) * 0.35, vy: Math.sin(i * 2.4) * 0.35, a: i, flash: 0 }));
  const alerts = [];
  const region = () => ({ x1: Math.min(Math.max(w * 0.4, 260), 420), y1: Math.max(card ? card.offsetTop - 6 : h * 0.3, 70) });

  function warn(a, b) {
    a.flash = b.flash = 50;
    if (!alerts.some(al => al.life > 40)) alerts.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, life: 70 });
  }

  function step() {
    const { x1, y1 } = region();
    for (const c of caps) {
      if (pointer.inside) {
        const dx = c.x - pointer.x * w, dy = c.y - pointer.y * h, d = Math.hypot(dx, dy);
        if (d < 60 && d > 0) { c.vx += dx / d * 0.12; c.vy += dy / d * 0.12; }
      }
      const s = Math.hypot(c.vx, c.vy);
      if (s > 0.4) { c.vx *= 0.985; c.vy *= 0.985; }
      c.x += c.vx; c.y += c.vy; c.a += c.vx * 0.02;
      if (c.x < R + 6 || c.x > x1 - R) { c.vx = c.x < R + 6 ? Math.abs(c.vx) : -Math.abs(c.vx); c.x = Math.min(Math.max(c.x, R + 6), x1 - R); }
      if (c.y < R + 6 || c.y > y1 - R) { c.vy = c.y < R + 6 ? Math.abs(c.vy) : -Math.abs(c.vy); c.y = Math.min(Math.max(c.y, R + 6), y1 - R); }
      if (c.flash) c.flash--;
    }
    for (let i = 0; i < caps.length; i++) for (let j = i + 1; j < caps.length; j++) {
      const a = caps[i], b = caps[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
      if (d >= 2 * R) continue;
      const nx = dx / d, ny = dy / d, push = (2 * R - d) / 2;
      a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) { a.vx += rel * nx; a.vy += rel * ny; b.vx -= rel * nx; b.vy -= rel * ny; if (bad(a, b)) warn(a, b); }
    }
  }

  function draw() {
    const tones = [color('--teal', '#0b4f54'), color('--mint', '#147855'), color('--amber', '#c77a12'), color('--wire', '#5db898'), color('--muted', '#496768')];
    const coral = color('--coral', '#c83e2b'), line = color('--line', 'rgba(11,79,84,.16)');
    ctx.clearRect(0, 0, w, h);
    if (!reduced.matches) step();
    ctx.lineWidth = 1.4;
    for (const c of caps) {
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a);
      ctx.globalAlpha = 0.26;
      ctx.beginPath(); ctx.arc(-L / 2 + CR, 0, CR, Math.PI / 2, Math.PI * 1.5); ctx.lineTo(0, -CR); ctx.lineTo(0, CR); ctx.closePath();
      ctx.fillStyle = tones[c.kind]; ctx.fill();
      ctx.beginPath(); ctx.arc(-L / 2 + CR, 0, CR, Math.PI / 2, Math.PI * 1.5); ctx.arc(L / 2 - CR, 0, CR, -Math.PI / 2, Math.PI / 2); ctx.closePath();
      ctx.strokeStyle = c.flash ? coral : line; ctx.globalAlpha = c.flash ? 0.55 : 0.3; ctx.stroke();
      ctx.restore();
    }
    for (let i = alerts.length - 1; i >= 0; i--) {
      const al = alerts[i], k = al.life / 70;
      ctx.globalAlpha = 0.45 * k; ctx.strokeStyle = coral; ctx.fillStyle = coral;
      ctx.beginPath(); ctx.arc(al.x, al.y, R + (1 - k) * 26, 0, Math.PI * 2); ctx.stroke();
      // warning triangle with "!" above the collision point
      const ty = al.y - R - 14;
      ctx.beginPath(); ctx.moveTo(al.x, ty - 9); ctx.lineTo(al.x + 9, ty + 7); ctx.lineTo(al.x - 9, ty + 7); ctx.closePath(); ctx.stroke();
      ctx.fillRect(al.x - 1, ty - 3, 2, 6); ctx.fillRect(al.x - 1, ty + 4, 2, 2);
      if (!reduced.matches && --al.life <= 0) alerts.splice(i, 1);
    }
    ctx.globalAlpha = 1;
  }

  function loop() {
    raf = 0;
    if (!visible || document.hidden || reduced.matches) return;
    t++; draw();
    raf = requestAnimationFrame(loop);
  }
  const start = () => { if (!raf) raf = requestAnimationFrame(loop); };

  hero.addEventListener('pointermove', e => {
    const b = hero.getBoundingClientRect();
    pointer.x = (e.clientX - b.left) / b.width; pointer.y = (e.clientY - b.top) / b.height; pointer.inside = true;
  });
  hero.addEventListener('pointerleave', () => { pointer.inside = false; });
  hero.addEventListener('pointerdown', e => {
    if (e.target.closest('button, a, input')) return;
    // throw the capsule nearest the pointer at its closest interacting partner
    const near = c => Math.hypot(c.x - pointer.x * w, c.y - pointer.y * h);
    const a = caps.reduce((m, c) => (near(c) < near(m) ? c : m));
    const b = caps.filter(c => bad(a, c)).reduce((m, c) => (Math.hypot(c.x - a.x, c.y - a.y) < Math.hypot(m.x - a.x, m.y - a.y) ? c : m));
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
    a.vx = dx / d * 2.2; a.vy = dy / d * 2.2; b.vx = -a.vx; b.vy = -a.vy;
    if (reduced.matches) { alerts.length = 0; caps.forEach(c => { c.flash = 0; }); alerts.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, life: 70 }); a.flash = b.flash = 1; draw(); }
  });
  new ResizeObserver(resize).observe(hero);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; start(); }).observe(hero);
  document.addEventListener('visibilitychange', start);
  reduced.addEventListener('change', () => { draw(); start(); });
  resize(); start();
})(50);
