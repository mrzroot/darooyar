import { useEffect, useRef } from 'react';

interface FloatingCapsule {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  size: number;
  colorA: string;
  colorB: string;
  alpha: number;
}

interface PulseBurst {
  x: number;
  y: number;
  r: number;
  alpha: number;
}

interface VitalPulseCanvasProps {
  conflictCount: number;
  drugCount: number;
}

/**
 * Subject-native medical animation: a living ECG vital-heartbeat wave that flows
 * calmly in emerald when medications are compatible and spikes into coral alert
 * waves when interactions are present, paired with gently floating glass capsules
 * and a sunrise-to-moonlight circadian horizon arc.
 */
export default function VitalPulseCanvas({
  conflictCount,
  drugCount,
}: VitalPulseCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef({ conflictCount, drugCount });

  useEffect(() => {
    stateRef.current = { conflictCount, drugCount };
  }, [conflictCount, drugCount]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const host = canvas.parentElement;
    if (!host) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let visible = true;
    let running = false;
    const startTime = performance.now();
    let lastTime = startTime;

    const pointer = { x: -999, y: -999, in: false };
    const capsules: FloatingCapsule[] = [];
    const bursts: PulseBurst[] = [];

    const PALETTES: Array<[string, string]> = [
      ['#147855', '#eaf6f4'],
      ['#0b4f54', '#f6be65'],
      ['#c83e2b', '#fff1ee'],
      ['#2b8a9c', '#dff7f5'],
    ];

    const seedCapsules = () => {
      capsules.length = 0;
      const count = width < 700 ? 10 : 18;
      for (let i = 0; i < count; i++) {
        const [colorA, colorB] = PALETTES[i % PALETTES.length];
        capsules.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 16,
          vy: (Math.random() - 0.5) * 12,
          angle: Math.random() * Math.PI * 2,
          vAngle: (Math.random() - 0.5) * 0.45,
          size: 16 + Math.random() * 14,
          colorA,
          colorB,
          alpha: 0.22 + Math.random() * 0.22,
        });
      }
    };

    const resize = () => {
      const rect = host.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      seedCapsules();
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.in = true;
    };

    const onPointerLeave = () => {
      pointer.in = false;
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('a, button, input, .hero-glass')) return;
      const rect = canvas.getBoundingClientRect();
      bursts.push({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        r: 8,
        alpha: 0.85,
      });
    };

    // Synthesize a realistic P-QRS-T heartbeat waveform value for phase u in [0, 1)
    const ecgSample = (u: number, stressed: boolean): number => {
      // P wave
      if (u > 0.12 && u < 0.22) return -Math.sin(((u - 0.12) / 0.1) * Math.PI) * 9;
      // Q dip
      if (u >= 0.26 && u < 0.29) return ((u - 0.26) / 0.03) * 11;
      // R sharp peak
      if (u >= 0.29 && u < 0.34) {
        const peak = stressed ? 54 : 36;
        return -Math.sin(((u - 0.29) / 0.05) * Math.PI) * peak;
      }
      // S dip
      if (u >= 0.34 && u < 0.38) return Math.sin(((u - 0.34) / 0.04) * Math.PI) * (stressed ? 22 : 14);
      // T wave
      if (u > 0.48 && u < 0.64) return -Math.sin(((u - 0.48) / 0.16) * Math.PI) * 14;
      // Extra arrhythmia flutter when stressed
      if (stressed && u > 0.74 && u < 0.84) return Math.sin(((u - 0.74) / 0.1) * Math.PI * 2) * 12;
      return 0;
    };

    const drawCapsule = (cap: FloatingCapsule) => {
      ctx.save();
      ctx.translate(cap.x, cap.y);
      ctx.rotate(cap.angle);
      ctx.globalAlpha = cap.alpha;

      const w = cap.size;
      const h = cap.size * 0.46;
      const r = h / 2;

      // Left half
      ctx.fillStyle = cap.colorA;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w / 2 + 1, h, [r, 0, 0, r]);
      ctx.fill();

      // Right half
      ctx.fillStyle = cap.colorB;
      ctx.beginPath();
      ctx.roundRect(0, -h / 2, w / 2, h, [0, r, r, 0]);
      ctx.fill();

      // Specular glass highlight
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.roundRect(-w * 0.36, -h * 0.32, w * 0.72, h * 0.22, 99);
      ctx.fill();

      ctx.restore();
    };

    const drawFrame = (now: number) => {
      const t = (now - startTime) / 1000;
      const dt = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
      lastTime = now;

      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      const { conflictCount: conflicts } = stateRef.current;
      const stressed = conflicts > 0;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Subtle sunrise-to-moonlight 24h horizon arc
      ctx.save();
      ctx.strokeStyle = isDark ? 'rgba(246, 190, 101, 0.13)' : 'rgba(11, 79, 84, 0.1)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.arc(width * 0.5, height * 1.18, Math.min(width * 0.56, 620), Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Floating glass capsules with gentle pointer repulsion
      for (const cap of capsules) {
        if (pointer.in) {
          const dx = cap.x - pointer.x;
          const dy = cap.y - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 120 && dist > 1) {
            const push = (1 - dist / 120) * 90 * dt;
            cap.vx += (dx / dist) * push;
            cap.vy += (dy / dist) * push;
          }
        }
        cap.vx *= 0.985;
        cap.vy *= 0.985;
        cap.x += cap.vx * dt;
        cap.y += cap.vy * dt;
        cap.angle += cap.vAngle * dt;

        if (cap.x < -30) cap.x = width + 30;
        if (cap.x > width + 30) cap.x = -30;
        if (cap.y < -30) cap.y = height + 30;
        if (cap.y > height + 30) cap.y = -30;

        drawCapsule(cap);
      }

      // Live ECG Vital Heartbeat Wave sweeping across the hero
      const baselineY = height * 0.54;
      const periodPx = width < 700 ? 190 : 250;
      const speedPx = stressed ? 135 : 88;
      const waveColor = stressed
        ? isDark
          ? '#ff7b6b'
          : '#c83e2b'
        : isDark
          ? '#5ed3c6'
          : '#0b4f54';

      ctx.save();
      ctx.strokeStyle = waveColor;
      ctx.lineWidth = stressed ? 2.6 : 2.1;
      ctx.globalAlpha = isDark ? 0.52 : 0.34;
      ctx.shadowColor = waveColor;
      ctx.shadowBlur = stressed ? 12 : 6;
      ctx.beginPath();

      for (let x = 0; x <= width; x += 3) {
        const phase = (((x - t * speedPx) % periodPx) + periodPx) % periodPx;
        const u = phase / periodPx;
        const y = baselineY + ecgSample(u, stressed);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Glowing lead dot traveling along the wave
      const headX = (t * speedPx) % width;
      const headPhase = (((headX - t * speedPx) % periodPx) + periodPx) % periodPx;
      const headY = baselineY + ecgSample(headPhase / periodPx, stressed);
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = waveColor;
      ctx.beginPath();
      ctx.arc(headX, headY, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Click sonar rings
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.r += 145 * dt;
        b.alpha -= 1.05 * dt;
        if (b.alpha <= 0) {
          bursts.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.strokeStyle = waveColor;
        ctx.globalAlpha = b.alpha;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (running) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    const start = () => {
      if (running || reduceMotion || document.hidden || !visible) return;
      running = true;
      lastTime = performance.now();
      rafId = requestAnimationFrame(drawFrame);
    };

    const stop = () => {
      running = false;
      cancelAnimationFrame(rafId);
    };

    resize();
    if (reduceMotion) {
      drawFrame(startTime + 1200);
    } else {
      start();
    }

    const observer = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
        if (visible) start();
        else stop();
      },
      { threshold: 0 },
    );
    observer.observe(canvas);

    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('resize', resize);
    host.addEventListener('pointermove', onPointerMove, { passive: true });
    host.addEventListener('pointerleave', onPointerLeave);
    host.addEventListener('pointerdown', onPointerDown);

    return () => {
      stop();
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', resize);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerleave', onPointerLeave);
      host.removeEventListener('pointerdown', onPointerDown);
    };
  }, []);

  return <canvas ref={canvasRef} className="orbit-canvas" aria-hidden="true" />;
}
