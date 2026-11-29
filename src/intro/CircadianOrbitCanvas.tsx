import { useEffect, useRef } from 'react';

interface OrbitNode {
  id: string;
  label: string;
  angleOffset: number;
  ring: 0 | 1;
}

const ORBIT_NODES: OrbitNode[] = [
  { id: 'levothyroxine', label: 'لووتیروکسین', angleOffset: 0, ring: 0 },
  { id: 'clopidogrel', label: 'پلاویکس', angleOffset: 1.05, ring: 0 },
  { id: 'omeprazole', label: 'امپرازول', angleOffset: 2.1, ring: 0 },
  { id: 'warfarin', label: 'وارفارین', angleOffset: 3.15, ring: 0 },
  { id: 'ibuprofen', label: 'ژلوفن', angleOffset: 4.2, ring: 0 },
  { id: 'pantoprazole', label: 'پنتوپرازول', angleOffset: 5.25, ring: 0 },
  { id: 'iron', label: 'قرص آهن', angleOffset: 0.5, ring: 1 },
  { id: 'calcium', label: 'کلسیم', angleOffset: 1.55, ring: 1 },
  { id: 'aspirin', label: 'آسپرین', angleOffset: 2.6, ring: 1 },
  { id: 'losartan', label: 'لوزارتان', angleOffset: 3.65, ring: 1 },
  { id: 'atorvastatin', label: 'آتورواستاتین', angleOffset: 4.7, ring: 1 },
  { id: 'metformin', label: 'متفورمین', angleOffset: 5.75, ring: 1 },
];

interface Pulse {
  x0: number;
  y0: number;
  t: number;
  speed: number;
  color: string;
  bend: number;
  radius: number;
}

interface CircadianOrbitCanvasProps {
  activeDrugIds: string[];
  conflictPairs: Array<[string, string]>;
}

export default function CircadianOrbitCanvas({
  activeDrugIds,
  conflictPairs,
}: CircadianOrbitCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef({ activeDrugIds, conflictPairs });

  useEffect(() => {
    stateRef.current = { activeDrugIds, conflictPairs };
  }, [activeDrugIds, conflictPairs]);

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
    const pulses: Pulse[] = [];
    const colors = ['#5ed3c6', '#f6be65', '#34d399', '#ff7b6b'];

    const spawnPulse = (x: number, y: number, fast: boolean): Pulse => ({
      x0: x,
      y0: y,
      t: fast ? 0 : Math.random(),
      speed: fast ? 0.72 : 0.16 + Math.random() * 0.14,
      color: colors[Math.floor(Math.random() * colors.length)],
      bend: (Math.random() - 0.5) * 180,
      radius: fast ? 2.6 : 1.5 + Math.random() * 1.8,
    });

    const resize = () => {
      const rect = host.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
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
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      for (let i = 0; i < 20; i++) {
        pulses.push(
          spawnPulse(
            px + (Math.random() - 0.5) * 26,
            py + (Math.random() - 0.5) * 26,
            true,
          ),
        );
      }
    };

    const drawFrame = (now: number) => {
      const t = (now - startTime) / 1000;
      const dt = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
      lastTime = now;

      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      const { activeDrugIds: activeIds, conflictPairs: pairs } = stateRef.current;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Center of circadian orbit (aligned slightly toward the left side of RTL desktop hero)
      const cx = width < 960 ? width * 0.5 : width * 0.27;
      const cy = width < 960 ? height * 0.72 : height * 0.5;
      const rInner = Math.min(width, height) * (width < 960 ? 0.24 : 0.22);
      const rOuter = Math.min(width, height) * (width < 960 ? 0.38 : 0.36);

      // Ambient concentric rings
      ctx.save();
      ctx.strokeStyle = isDark ? 'rgba(94, 211, 198, 0.16)' : 'rgba(11, 79, 84, 0.14)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, rInner, 0, Math.PI * 2);
      ctx.stroke();

      ctx.setLineDash([5, 7]);
      ctx.beginPath();
      ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Soft radial core glow
      const hasConflict = pairs.length > 0;
      const glow = ctx.createRadialGradient(cx, cy, 8, cx, cy, rOuter * 1.15);
      glow.addColorStop(
        0,
        hasConflict ? 'rgba(255, 107, 91, 0.24)' : 'rgba(94, 211, 198, 0.22)',
      );
      glow.addColorStop(0.55, 'rgba(246, 190, 101, 0.08)');
      glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();

      // Compute current node coordinates
      const nodeCoords = new Map<string, { x: number; y: number; active: boolean; hovered: boolean }>();
      for (const node of ORBIT_NODES) {
        const speed = node.ring === 0 ? 0.075 : -0.055;
        const r = node.ring === 0 ? rInner : rOuter;
        const angle = node.angleOffset + t * speed;
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;
        const dist = pointer.in ? Math.hypot(pointer.x - x, pointer.y - y) : 999;
        nodeCoords.set(node.id, {
          x,
          y,
          active: activeIds.includes(node.id),
          hovered: dist < 44,
        });
      }

      // Ensure ambient flowing pulses from edge into circadian core
      const targetPulses = width < 700 ? 22 : 44;
      while (pulses.length < targetPulses) {
        const edgeX = Math.random() < 0.5 ? (Math.random() < 0.5 ? -10 : width + 10) : Math.random() * width;
        const edgeY = Math.random() < 0.5 ? -10 : Math.random() * height;
        pulses.push(spawnPulse(edgeX, edgeY, false));
      }

      for (let i = pulses.length - 1; i >= 0; i--) {
        const p = pulses[i];
        p.t += p.speed * dt;
        if (p.t >= 1) {
          if (pulses.length > targetPulses) {
            pulses.splice(i, 1);
            continue;
          }
          const nx = Math.random() * width;
          const ny = Math.random() < 0.5 ? -10 : height + 10;
          Object.assign(p, spawnPulse(nx, ny, false));
          p.t = 0;
          continue;
        }
        const u = p.t;
        const k = u * u * (3 - 2 * u);
        const mx = (p.x0 + cx) / 2 + p.bend;
        const my = (p.y0 + cy) / 2 - p.bend * 0.4;
        const a = 1 - k;
        const px = a * a * p.x0 + 2 * a * k * mx + k * k * cx;
        const py = a * a * p.y0 + 2 * a * k * my + k * k * cy;

        ctx.save();
        ctx.fillStyle = p.color;
        ctx.globalAlpha = 0.65 * (1 - u * 0.35);
        ctx.beginPath();
        ctx.arc(px, py, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Draw glowing conflict arcs between interacting active pairs
      for (const [idA, idB] of pairs) {
        const posA = nodeCoords.get(idA);
        const posB = nodeCoords.get(idB);
        if (!posA || !posB) continue;
        const mx = (posA.x + posB.x) / 2 + (cy - (posA.y + posB.y) / 2) * 0.25;
        const my = (posA.y + posB.y) / 2 + ((posA.x + posB.x) / 2 - cx) * 0.25;

        ctx.save();
        ctx.strokeStyle = isDark ? '#ff7b6b' : '#c83e2b';
        ctx.lineWidth = 2.4;
        ctx.shadowColor = '#ff7b6b';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(posA.x, posA.y);
        ctx.quadraticCurveTo(mx, my, posB.x, posB.y);
        ctx.stroke();
        ctx.restore();
      }

      // Draw medication pill orbs
      ctx.font = '700 11.5px Vazirmatn, Tahoma, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (const node of ORBIT_NODES) {
        const pos = nodeCoords.get(node.id);
        if (!pos) continue;
        const isInConflict = pairs.some(([a, b]) => a === node.id || b === node.id);

        ctx.save();
        const labelW = ctx.measureText(node.label).width + 22;
        const pillH = 26;

        ctx.fillStyle = isInConflict
          ? isDark
            ? 'rgba(200, 62, 43, 0.92)'
            : 'rgba(200, 62, 43, 0.94)'
          : pos.active
            ? isDark
              ? 'rgba(20, 120, 85, 0.92)'
              : 'rgba(11, 79, 84, 0.94)'
            : isDark
              ? 'rgba(16, 34, 34, 0.78)'
              : 'rgba(252, 255, 253, 0.85)';

        ctx.strokeStyle = isInConflict
          ? '#ffd4ce'
          : pos.active || pos.hovered
            ? '#5ed3c6'
            : isDark
              ? 'rgba(94, 211, 198, 0.26)'
              : 'rgba(11, 79, 84, 0.24)';

        ctx.lineWidth = pos.active || pos.hovered ? 1.8 : 1;
        ctx.beginPath();
        ctx.roundRect(pos.x - labelW / 2, pos.y - pillH / 2, labelW, pillH, 99);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle =
          isInConflict || pos.active ? '#ffffff' : isDark ? '#cbe7e3' : '#132628';
        ctx.fillText(node.label, pos.x, pos.y + 1);
        ctx.restore();
      }

      // Central 24h Circadian Core Badge
      ctx.save();
      ctx.fillStyle = isDark ? '#0e282b' : '#0b4f54';
      ctx.strokeStyle = hasConflict ? '#ff7b6b' : '#5ed3c6';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 12px Vazirmatn, Tahoma, sans-serif';
      ctx.fillText('مدار ۲۴h', cx, cy - 5);
      ctx.fillStyle = hasConflict ? '#ffb8af' : '#9bf0de';
      ctx.font = '700 10.5px Vazirmatn, Tahoma, sans-serif';
      ctx.fillText(hasConflict ? `${pairs.length} تداخل` : 'ایمن ✓', cx, cy + 11);
      ctx.restore();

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
      drawFrame(startTime + 1000);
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
