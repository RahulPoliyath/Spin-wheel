import { useEffect, useRef } from 'react';

interface SnowParticle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  opacity: number;
  wobblePhase: number;
  wobbleSpeed: number;
  warm: boolean;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  vRot: number;
  tilt: number;
  vTilt: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  shape: 'ribbon' | 'foil' | 'spark';
}

interface AtmosphereCanvasProps {
  burstKey: number;
}

const CELEBRATION_COLORS = [
  '#E9C98A', // Champagne Gold
  '#D4AB5E', // Antique Brass
  '#FAF3E6', // Warm Ivory
  '#B63A3C', // Venetian Crimson
  '#266855', // Alpine Emerald
  '#F5DFB0', // Pale Gold
  '#8C2326', // Deep Ruby
];

export function AtmosphereCanvas({ burstKey }: AtmosphereCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const confettiRef = useRef<ConfettiPiece[]>([]);
  const lastBurstRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    // Create restrained, poetic winter bokeh dust
    const snowCount = prefersReduced ? 0 : Math.min(38, Math.floor(width / 38));
    const snow: SnowParticle[] = Array.from({ length: snowCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.9 + Math.random() * 2.1,
      vx: -0.14 + Math.random() * 0.28,
      vy: 0.22 + Math.random() * 0.42,
      opacity: 0.1 + Math.random() * 0.24,
      wobblePhase: Math.random() * Math.PI * 2,
      wobbleSpeed: 0.008 + Math.random() * 0.014,
      warm: Math.random() > 0.65,
    }));

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = Math.min((now - lastTime) / 16.667, 2.2);
      lastTime = now;

      ctx.clearRect(0, 0, width, height);

      // 1. Render subtle ambient snow / golden dust
      for (let i = 0; i < snow.length; i++) {
        const s = snow[i];
        s.wobblePhase += s.wobbleSpeed * dt;
        s.x += (s.vx + Math.sin(s.wobblePhase) * 0.22) * dt;
        s.y += s.vy * dt;

        if (s.y > height + 10) {
          s.y = -10;
          s.x = Math.random() * width;
        }
        if (s.x < -10) s.x = width + 10;
        if (s.x > width + 10) s.x = -10;

        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        if (s.warm) {
          ctx.fillStyle = `rgba(233, 201, 138, ${s.opacity * 0.85})`;
        } else {
          ctx.fillStyle = `rgba(246, 239, 225, ${s.opacity})`;
        }
        ctx.fill();
      }

      // 2. Render celebratory metallic foil confetti & sparks
      const confetti = confettiRef.current;
      for (let i = confetti.length - 1; i >= 0; i--) {
        const p = confetti[i];
        p.life += dt;
        if (p.life >= p.maxLife || p.y > height + 40) {
          confetti.splice(i, 1);
          continue;
        }

        const progress = p.life / p.maxLife;
        // Gravity & realistic air drag
        p.vx *= Math.pow(0.985, dt);
        p.vy = (p.vy + (p.shape === 'spark' ? 0.08 : 0.16) * dt) * Math.pow(0.992, dt);
        p.x += (p.vx + Math.sin(p.tilt) * 0.65) * dt;
        p.y += p.vy * dt;
        p.rot += p.vRot * dt;
        p.tilt += p.vTilt * dt;

        const fade = progress > 0.7 ? 1 - (progress - 0.7) / 0.3 : 1;
        const alpha = p.alpha * Math.max(0, fade);

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = alpha;

        if (p.shape === 'spark') {
          // 4-point champagne glint star
          const s = p.w * (1 - progress * 0.45);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, -s);
          ctx.quadraticCurveTo(s * 0.18, -s * 0.18, s, 0);
          ctx.quadraticCurveTo(s * 0.18, s * 0.18, 0, s);
          ctx.quadraticCurveTo(-s * 0.18, s * 0.18, -s, 0);
          ctx.quadraticCurveTo(-s * 0.18, -s * 0.18, 0, -s);
          ctx.fill();
        } else {
          // 3D tumbling foil ribbon
          const tumble = Math.cos(p.tilt);
          ctx.scale(1, Math.max(0.18, Math.abs(tumble)));
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);

          // Subtle specular flash when flat to camera
          if (Math.abs(tumble) > 0.85) {
            ctx.fillStyle = 'rgba(255, 252, 240, 0.35)';
            ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          }
        }
        ctx.restore();
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  // Trigger dramatic dual-cannon & center-crown foil burst when burstKey increments
  useEffect(() => {
    if (burstKey === 0 || burstKey === lastBurstRef.current) return;
    lastBurstRef.current = burstKey;

    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const width = window.innerWidth;
    const height = window.innerHeight;
    const list = confettiRef.current;

    const spawn = (
      originX: number,
      originY: number,
      baseAngle: number,
      spread: number,
      count: number,
      minSpeed: number,
      maxSpeed: number
    ) => {
      for (let i = 0; i < count; i++) {
        const angle = baseAngle + (Math.random() - 0.5) * spread;
        const speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
        const r = Math.random();
        const shape: ConfettiPiece['shape'] = r > 0.82 ? 'spark' : r > 0.42 ? 'ribbon' : 'foil';
        list.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          w: shape === 'spark' ? 5 + Math.random() * 5 : shape === 'ribbon' ? 4 + Math.random() * 4 : 7 + Math.random() * 5,
          h: shape === 'ribbon' ? 11 + Math.random() * 7 : 5 + Math.random() * 4,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.24,
          tilt: Math.random() * Math.PI * 2,
          vTilt: 0.08 + Math.random() * 0.14,
          color: CELEBRATION_COLORS[Math.floor(Math.random() * CELEBRATION_COLORS.length)],
          alpha: 0.92,
          life: 0,
          maxLife: 130 + Math.random() * 95,
          shape,
        });
      }
    };

    // Central crown fountain
    spawn(width * 0.5, height * 0.42, -Math.PI / 2, Math.PI * 1.15, 72, 4.5, 13.5);
    // Left and right salon cannons
    spawn(width * 0.16, height * 0.72, -Math.PI * 0.36, 0.78, 36, 9, 17);
    spawn(width * 0.84, height * 0.72, -Math.PI * 0.64, 0.78, 36, 9, 17);

    // Delayed second shimmer wave
    const t = window.setTimeout(() => {
      spawn(width * 0.5, height * 0.36, -Math.PI / 2, Math.PI * 1.35, 36, 3.5, 9.5);
    }, 320);

    return () => window.clearTimeout(t);
  }, [burstKey]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30"
    />
  );
}
