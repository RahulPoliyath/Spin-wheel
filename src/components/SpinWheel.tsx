import { useCallback, useEffect, useImperativeHandle, useRef, forwardRef, useState } from 'react';
import { WHEEL_PALETTE, type Participant } from '../types';
import { audioEngine } from '../lib/audio';
import { secureRandomInt } from '../lib/derangement';

export interface SpinWheelHandle {
  spin: (options?: { allowedWinnerIds?: string[] }) => void;
  isSpinning: () => boolean;
}

interface SpinWheelProps {
  participants: Participant[];
  durationMs: number;
  disabled?: boolean;
  onSpinStart?: () => void;
  onWinner: (participant: Participant) => void;
  onTickNameChange?: (name: string) => void;
  allowedWinnerIds?: string[];
  highlightedId?: string | null;
}

const TWO_PI = Math.PI * 2;
const POINTER_ANGLE = -Math.PI / 2; // Top 12 o'clock

function normalizeAngle(rad: number): number {
  const m = rad % TWO_PI;
  return m < 0 ? m + TWO_PI : m;
}

/**
 * Custom deceleration easing curve tuned for thrilling wheel roulette suspense:
 * brisk launch, silky momentum cruise, and an agonizingly smooth slow final glide.
 */
function easeOutRoulette(t: number): number {
  const inv = 1 - t;
  // Blend of quartic & quintic ease-out for tactile slow tail
  return 1 - (0.38 * Math.pow(inv, 4) + 0.62 * Math.pow(inv, 5));
}

function getSegmentIndexAtPointer(angle: number, count: number): number {
  if (count <= 0) return -1;
  const slice = TWO_PI / count;
  const rel = normalizeAngle(POINTER_ANGLE - angle);
  return Math.floor(rel / slice) % count;
}

export const SpinWheel = forwardRef<SpinWheelHandle, SpinWheelProps>(function SpinWheel(
  {
    participants,
    durationMs,
    disabled = false,
    onSpinStart,
    onWinner,
    onTickNameChange,
    allowedWinnerIds,
    highlightedId = null,
  },
  ref
) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [hubHover, setHubHover] = useState(false);
  const [hubPressed, setHubPressed] = useState(false);

  // Mutable animation state inside refs for silky 60-120fps without React re-renders
  const stateRef = useRef({
    angle: 0.12,
    isSpinning: false,
    spinStartTime: 0,
    spinStartAngle: 0,
    spinTargetAngle: 0,
    spinDuration: durationMs,
    plannedWinnerIndex: -1,
    lastPegIndex: -1,
    // Physical spring-damped brass flapper arm
    flapperAngle: 0,
    flapperVel: 0,
    // Highlight flash after stopping
    glowIndex: -1,
    glowStrength: 0,
    // Idle specular glint angle
    sheenAngle: 0,
    // Drag-to-flick physics
    isDragging: false,
    dragLastAngle: 0,
    dragLastTime: 0,
    dragVelocity: 0,
    // Canvas geometry cache
    size: 560,
    cx: 280,
    cy: 280,
    outerR: 256,
  });

  const participantsRef = useRef(participants);
  participantsRef.current = participants;

  const durationRef = useRef(durationMs);
  durationRef.current = durationMs;

  const allowedRef = useRef(allowedWinnerIds);
  allowedRef.current = allowedWinnerIds;

  const onWinnerRef = useRef(onWinner);
  onWinnerRef.current = onWinner;

  const onSpinStartRef = useRef(onSpinStart);
  onSpinStartRef.current = onSpinStart;

  const onTickNameRef = useRef(onTickNameChange);
  onTickNameRef.current = onTickNameChange;

  const highlightedIdRef = useRef(highlightedId);
  highlightedIdRef.current = highlightedId;

  // Launch a spin with optional candidate filtering (for deadlock-free Secret Santa pairing)
  const triggerSpin = useCallback(
    (options?: { allowedWinnerIds?: string[]; extraTurns?: number }) => {
      const list = participantsRef.current;
      if (stateRef.current.isSpinning || list.length === 0) return;

      audioEngine.unlock();
      audioEngine.playSpinLaunch();

      const allowedIds = options?.allowedWinnerIds ?? allowedRef.current;
      let candidateIndices: number[] = [];
      if (allowedIds && allowedIds.length > 0) {
        const set = new Set(allowedIds);
        candidateIndices = list
          .map((p, i) => (set.has(p.id) ? i : -1))
          .filter((i) => i >= 0);
      }
      if (candidateIndices.length === 0) {
        candidateIndices = list.map((_, i) => i);
      }

      const winnerIndex = candidateIndices[secureRandomInt(candidateIndices.length)];
      const slice = TWO_PI / list.length;

      // Pick a natural-looking resting position inside the winning wedge (avoid right on a peg)
      const safeMargin = slice * 0.14;
      const randomWithinSlice = safeMargin + Math.random() * (slice - safeMargin * 2);
      const targetAngleMod = normalizeAngle(POINTER_ANGLE - (winnerIndex * slice + randomWithinSlice));

      const currentMod = normalizeAngle(stateRef.current.angle);
      let deltaToTarget = targetAngleMod - currentMod;
      if (deltaToTarget <= 0) deltaToTarget += TWO_PI;

      // Dramatic full rotations scaled by duration setting
      const baseTurns =
        durationRef.current >= 8500 ? 11 : durationRef.current >= 6000 ? 8 : 5;
      const turns = options?.extraTurns ?? baseTurns + secureRandomInt(3);
      const totalDelta = turns * TWO_PI + deltaToTarget;

      stateRef.current.isSpinning = true;
      stateRef.current.spinStartTime = performance.now();
      stateRef.current.spinStartAngle = stateRef.current.angle;
      stateRef.current.spinTargetAngle = stateRef.current.angle + totalDelta;
      stateRef.current.spinDuration = durationRef.current;
      stateRef.current.plannedWinnerIndex = winnerIndex;
      stateRef.current.glowIndex = -1;
      stateRef.current.glowStrength = 0;

      // Initialize peg tracking accurately
      stateRef.current.lastPegIndex = Math.floor(
        normalizeAngle(POINTER_ANGLE - stateRef.current.angle) / slice
      );

      setSpinning(true);
      onSpinStartRef.current?.();
    },
    []
  );

  useImperativeHandle(ref, () => ({
    spin: (opts) => triggerSpin(opts),
    isSpinning: () => stateRef.current.isSpinning,
  }));

  // Pointer helpers for direct drag-to-flick spinning on the canvas rim
  const getPointerAngleFromCenter = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return 0;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - (rect.left + rect.width / 2);
    const y = clientY - (rect.top + rect.height / 2);
    return Math.atan2(y, x);
  };

  const getPointerDistFromCenter = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return 9999;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - (rect.left + rect.width / 2);
    const y = clientY - (rect.top + rect.height / 2);
    return Math.hypot(x, y);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled || stateRef.current.isSpinning || participants.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const dist = getPointerDistFromCenter(e.clientX, e.clientY);
    const hubRadius = rect.width * 0.13;

    if (dist <= hubRadius) {
      setHubPressed(true);
      return;
    }

    if (dist <= rect.width * 0.48) {
      audioEngine.unlock();
      stateRef.current.isDragging = true;
      stateRef.current.dragLastAngle = getPointerAngleFromCenter(e.clientX, e.clientY);
      stateRef.current.dragLastTime = performance.now();
      stateRef.current.dragVelocity = 0;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const dist = getPointerDistFromCenter(e.clientX, e.clientY);
    setHubHover(!disabled && !stateRef.current.isSpinning && dist <= rect.width * 0.13);

    if (!stateRef.current.isDragging) return;
    const now = performance.now();
    const current = getPointerAngleFromCenter(e.clientX, e.clientY);
    let diff = current - stateRef.current.dragLastAngle;
    if (diff > Math.PI) diff -= TWO_PI;
    if (diff < -Math.PI) diff += TWO_PI;

    const dt = Math.max(8, now - stateRef.current.dragLastTime);
    stateRef.current.angle += diff;
    stateRef.current.dragVelocity = diff / dt; // rad per ms
    stateRef.current.dragLastAngle = current;
    stateRef.current.dragLastTime = now;

    // Live peg tick during manual drag!
    const count = participantsRef.current.length;
    if (count > 0) {
      const slice = TWO_PI / count;
      const peg = Math.floor(normalizeAngle(POINTER_ANGLE - stateRef.current.angle) / slice);
      if (peg !== stateRef.current.lastPegIndex) {
        stateRef.current.lastPegIndex = peg;
        stateRef.current.flapperAngle = diff >= 0 ? -0.34 : 0.34;
        stateRef.current.flapperVel = 0;
        audioEngine.playTick(0.25, false);
        const idx = getSegmentIndexAtPointer(stateRef.current.angle, count);
        if (idx >= 0 && participantsRef.current[idx]) {
          onTickNameRef.current?.(participantsRef.current[idx].name);
        }
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (hubPressed) {
      setHubPressed(false);
      const dist = getPointerDistFromCenter(e.clientX, e.clientY);
      const rect = e.currentTarget.getBoundingClientRect();
      if (dist <= rect.width * 0.145 && !disabled && !stateRef.current.isSpinning) {
        triggerSpin();
      }
      return;
    }

    if (!stateRef.current.isDragging) return;
    stateRef.current.isDragging = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }

    // If user gave a brisk flick, trigger a full physics spin!
    if (Math.abs(stateRef.current.dragVelocity) > 0.0022) {
      const boost = Math.min(13, Math.max(5, Math.round(Math.abs(stateRef.current.dragVelocity) * 1400)));
      triggerSpin({ extraTurns: boost });
    }
  };

  // Main high-DPI Canvas render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const rect = wrapper.getBoundingClientRect();
      const size = Math.max(260, Math.floor(Math.min(rect.width, rect.height || rect.width)));
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      canvas.width = Math.floor(size * dpr);
      canvas.height = Math.floor(size * dpr);
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stateRef.current.size = size;
      stateRef.current.cx = size / 2;
      stateRef.current.cy = size / 2;
      stateRef.current.outerR = size * 0.445;
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrapper);

    let rafId = 0;
    let lastTime = performance.now();

    const drawPointerFlapper = (
      cx: number,
      cy: number,
      outerR: number,
      bezelThick: number,
      flapperAngle: number
    ) => {
      // Mounted at 12 o'clock on the outer rim housing
      const pivotX = cx;
      const pivotY = cy - outerR - bezelThick * 0.15;
      const armLen = bezelThick * 1.48 + outerR * 0.095;
      const armWidth = Math.max(10, outerR * 0.068);

      ctx.save();
      ctx.translate(pivotX, pivotY);

      // Soft cast shadow beneath flapper
      ctx.save();
      ctx.translate(2, 5);
      ctx.rotate(flapperAngle);
      ctx.beginPath();
      ctx.moveTo(-armWidth * 0.52, -armWidth * 0.35);
      ctx.lineTo(armWidth * 0.52, -armWidth * 0.35);
      ctx.lineTo(0, armLen);
      ctx.closePath();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.fill();
      ctx.restore();

      // Rotate physical flapper arm around pivot
      ctx.rotate(flapperAngle);

      // Sculpted teardrop / chevron brass pointer body
      const bodyGrad = ctx.createLinearGradient(-armWidth * 0.6, 0, armWidth * 0.6, 0);
      bodyGrad.addColorStop(0, '#8A6728');
      bodyGrad.addColorStop(0.28, '#EBC982');
      bodyGrad.addColorStop(0.5, '#FFF0C2');
      bodyGrad.addColorStop(0.76, '#C79C4D');
      bodyGrad.addColorStop(1, '#6D4E1A');

      ctx.beginPath();
      ctx.moveTo(0, -armWidth * 0.92);
      ctx.quadraticCurveTo(armWidth * 0.92, -armWidth * 0.72, armWidth * 0.62, armWidth * 0.05);
      ctx.lineTo(0, armLen);
      ctx.lineTo(-armWidth * 0.62, armWidth * 0.05);
      ctx.quadraticCurveTo(-armWidth * 0.92, -armWidth * 0.72, 0, -armWidth * 0.92);
      ctx.closePath();
      ctx.fillStyle = bodyGrad;
      ctx.fill();

      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(54, 34, 8, 0.75)';
      ctx.stroke();

      // Inset Venetian crimson enamel diamond strip down pointer center
      ctx.beginPath();
      ctx.moveTo(0, armWidth * 0.05);
      ctx.lineTo(armWidth * 0.28, armWidth * 0.52);
      ctx.lineTo(0, armLen * 0.8);
      ctx.lineTo(-armWidth * 0.28, armWidth * 0.52);
      ctx.closePath();
      const rubyGrad = ctx.createLinearGradient(0, armWidth * 0.05, 0, armLen * 0.8);
      rubyGrad.addColorStop(0, '#D44245');
      rubyGrad.addColorStop(0.45, '#962225');
      rubyGrad.addColorStop(1, '#5C1113');
      ctx.fillStyle = rubyGrad;
      ctx.fill();

      // Jeweled pivot screw cap
      const capR = armWidth * 0.48;
      const capGrad = ctx.createRadialGradient(-capR * 0.3, -capR * 0.3, capR * 0.1, 0, 0, capR);
      capGrad.addColorStop(0, '#FFF5D6');
      capGrad.addColorStop(0.55, '#CFA254');
      capGrad.addColorStop(1, '#5A3E12');
      ctx.beginPath();
      ctx.arc(0, -armWidth * 0.12, capR, 0, TWO_PI);
      ctx.fillStyle = capGrad;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(40, 26, 6, 0.7)';
      ctx.stroke();

      // Tiny inner crimson cabochon jewel
      ctx.beginPath();
      ctx.arc(0, -armWidth * 0.12, capR * 0.38, 0, TWO_PI);
      ctx.fillStyle = '#B82E31';
      ctx.fill();

      ctx.restore();
    };

    const drawWheel = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const s = stateRef.current;
      const list = participantsRef.current;
      const count = list.length;

      // Advance idle sheen gently
      s.sheenAngle = (s.sheenAngle + dt * 0.22) % TWO_PI;

      // Update spin physics if active
      if (s.isSpinning && count > 0) {
        const elapsed = now - s.spinStartTime;
        const progress = Math.min(1, elapsed / s.spinDuration);
        const eased = easeOutRoulette(progress);
        const prevAngle = s.angle;
        s.angle = s.spinStartAngle + (s.spinTargetAngle - s.spinStartAngle) * eased;

        // Instantaneous velocity normalized roughly to [0,1]
        const instVel = Math.abs(s.angle - prevAngle) / Math.max(dt, 0.008);
        const speedNorm = Math.max(0, Math.min(1, instVel / 18));

        // Detect brass peg collision under 12 o'clock flapper
        const slice = TWO_PI / count;
        const pegIndex = Math.floor(normalizeAngle(POINTER_ANGLE - s.angle) / slice);
        if (pegIndex !== s.lastPegIndex) {
          s.lastPegIndex = pegIndex;
          // Physical backward deflection scaled by speed
          s.flapperAngle = -Math.min(0.68, 0.26 + speedNorm * 0.38);
          s.flapperVel = 0;

          const isFinalTicks = progress > 0.82 && speedNorm < 0.22;
          audioEngine.playTick(speedNorm, isFinalTicks);

          const activeIdx = getSegmentIndexAtPointer(s.angle, count);
          if (activeIdx >= 0 && list[activeIdx]) {
            onTickNameRef.current?.(list[activeIdx].name);
          }
        }

        // Complete spin!
        if (progress >= 1) {
          s.isSpinning = false;
          const finalIdx = getSegmentIndexAtPointer(s.angle, count);
          const winner = list[finalIdx];
          s.glowIndex = finalIdx;
          s.glowStrength = 1;
          setSpinning(false);
          if (winner) {
            onWinnerRef.current(winner);
          }
        }
      }

      // Spring-damper integration for pointer flapper arm (gives authentic rubbery-brass snap!)
      const stiffness = 240;
      const damping = 18;
      const force = -stiffness * s.flapperAngle - damping * s.flapperVel;
      s.flapperVel += force * dt;
      s.flapperAngle += s.flapperVel * dt;
      if (Math.abs(s.flapperAngle) < 0.001 && Math.abs(s.flapperVel) < 0.001) {
        s.flapperAngle = 0;
        s.flapperVel = 0;
      }

      // Gently breathe highlight glow if a winner landed
      const hiId = highlightedIdRef.current;
      if (hiId && count > 0) {
        const hiIdx = list.findIndex((p) => p.id === hiId);
        if (hiIdx >= 0) {
          s.glowIndex = hiIdx;
          s.glowStrength = 0.65 + 0.35 * Math.sin(now * 0.005);
        }
      } else if (s.glowStrength > 0 && !s.isSpinning) {
        s.glowStrength = Math.max(0, s.glowStrength - dt * 0.55);
      }

      // --- Clear & Draw ---
      const { size, cx, cy, outerR } = s;
      const bezelThick = outerR * 0.088;
      const faceR = outerR - bezelThick;
      ctx.clearRect(0, 0, size, size);

      // 1. Deep atmospheric grounding shadow behind wheel
      const haloGrad = ctx.createRadialGradient(cx, cy, faceR * 0.65, cx, cy, outerR * 1.24);
      haloGrad.addColorStop(0, 'rgba(227, 194, 126, 0.14)');
      haloGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.42)');
      haloGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.beginPath();
      ctx.arc(cx, cy, outerR * 1.24, 0, TWO_PI);
      ctx.fillStyle = haloGrad;
      ctx.fill();

      // 2. Sculpted Outer Machined Brass Bezel
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, outerR + bezelThick * 0.12, 0, TWO_PI);
      const outerRimGrad = ctx.createLinearGradient(
        cx - outerR,
        cy - outerR,
        cx + outerR,
        cy + outerR
      );
      outerRimGrad.addColorStop(0, '#5E4318');
      outerRimGrad.addColorStop(0.22, '#DFBC74');
      outerRimGrad.addColorStop(0.38, '#FBF0CB');
      outerRimGrad.addColorStop(0.55, '#B78C3E');
      outerRimGrad.addColorStop(0.78, '#E7C780');
      outerRimGrad.addColorStop(1, '#583F16');
      ctx.fillStyle = outerRimGrad;
      ctx.fill();

      // Dark recessed inner brass trough
      ctx.beginPath();
      ctx.arc(cx, cy, faceR + bezelThick * 0.42, 0, TWO_PI);
      ctx.fillStyle = '#2A1D0B';
      ctx.fill();

      // Subtle inner brass bevel ring
      ctx.beginPath();
      ctx.arc(cx, cy, faceR + bezelThick * 0.24, 0, TWO_PI);
      ctx.lineWidth = Math.max(1.5, bezelThick * 0.12);
      ctx.strokeStyle = 'rgba(243, 217, 158, 0.65)';
      ctx.stroke();

      // Rotating soft specular glint along the bezel edge
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(s.sheenAngle);
      ctx.beginPath();
      ctx.arc(0, 0, outerR - bezelThick * 0.1, -0.45, 0.45);
      ctx.lineWidth = bezelThick * 0.35;
      ctx.strokeStyle = 'rgba(255, 246, 214, 0.24)';
      ctx.stroke();
      ctx.restore();
      ctx.restore();

      // 3. Draw Enameled Wheel Face
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(s.angle);

      if (count === 0) {
        // Empty elegant velvet placeholder disc
        const emptyGrad = ctx.createRadialGradient(0, 0, faceR * 0.1, 0, 0, faceR);
        emptyGrad.addColorStop(0, '#19312B');
        emptyGrad.addColorStop(1, '#0E1C18');
        ctx.beginPath();
        ctx.arc(0, 0, faceR, 0, TWO_PI);
        ctx.fillStyle = emptyGrad;
        ctx.fill();

        ctx.rotate(-s.angle);
        ctx.font = `500 ${Math.round(faceR * 0.08)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = 'rgba(242, 235, 224, 0.55)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Add names to fill the wheel', 0, -faceR * 0.36);
      } else {
        const slice = TWO_PI / count;
        // Responsive crisp typography scaled to slice arc width
        const chordAtText = faceR * 0.65 * Math.sin(Math.min(slice / 2, Math.PI / 4));
        const baseFontPx = Math.max(
          9.5,
          Math.min(20, count <= 6 ? 19 : count <= 10 ? 16 : count <= 16 ? 13.5 : chordAtText * 1.15)
        );

        for (let i = 0; i < count; i++) {
          const p = list[i];
          const start = i * slice;
          const end = start + slice;
          const palette = WHEEL_PALETTE[p.colorIndex % WHEEL_PALETTE.length];

          // Rich enamel radial wedge gradient
          const wGrad = ctx.createRadialGradient(0, 0, faceR * 0.12, 0, 0, faceR);
          wGrad.addColorStop(0, palette.bgInner);
          wGrad.addColorStop(0.72, palette.bg);
          wGrad.addColorStop(1, palette.bgInner);

          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, faceR, start, end);
          ctx.closePath();
          ctx.fillStyle = wGrad;
          ctx.fill();

          // Winner highlight spotlight overlay
          if (i === s.glowIndex && s.glowStrength > 0.02) {
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.arc(0, 0, faceR, start, end);
            ctx.closePath();
            ctx.fillStyle = `rgba(248, 222, 160, ${0.28 * s.glowStrength})`;
            ctx.fill();
            ctx.restore();
          }

          // Subtle antique-gold hairline divider line
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(start) * faceR, Math.sin(start) * faceR);
          ctx.lineWidth = count > 20 ? 1 : 1.5;
          ctx.strokeStyle = 'rgba(232, 200, 132, 0.52)';
          ctx.stroke();

          // Delicate diamond inlay near outer rim for haute horology finish
          if (count <= 24) {
            const mid = start + slice / 2;
            const dotR = faceR * 0.92;
            ctx.save();
            ctx.translate(Math.cos(mid) * dotR, Math.sin(mid) * dotR);
            ctx.rotate(mid);
            const dSize = Math.max(2, Math.min(4.2, faceR * 0.015));
            ctx.beginPath();
            ctx.moveTo(dSize, 0);
            ctx.lineTo(0, dSize * 0.65);
            ctx.lineTo(-dSize, 0);
            ctx.lineTo(0, -dSize * 0.65);
            ctx.closePath();
            ctx.fillStyle = palette.accent;
            ctx.globalAlpha = 0.72;
            ctx.fill();
            ctx.restore();
          }

          // Participant Name Typography
          ctx.save();
          const mid = start + slice / 2;
          ctx.rotate(mid);

          const maxTextWidth = faceR * 0.57;
          ctx.font = `600 ${baseFontPx}px "Plus Jakarta Sans", sans-serif`;
          let label = p.name;
          if (ctx.measureText(label).width > maxTextWidth) {
            while (label.length > 2 && ctx.measureText(`${label}…`).width > maxTextWidth) {
              label = label.slice(0, -1);
            }
            label = `${label}…`;
          }

          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = palette.text;

          // Subtle contrast shadow only on dark wedges
          if (palette.text.startsWith('#F')) {
            ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
            ctx.shadowBlur = 3;
            ctx.shadowOffsetY = 1;
          }
          ctx.fillText(label, faceR * 0.84, 0.5);
          ctx.restore();
        }

        // Inner recessed shadow ring for genuine depth under brass bezel
        const innerShadow = ctx.createRadialGradient(0, 0, faceR * 0.88, 0, 0, faceR);
        innerShadow.addColorStop(0, 'rgba(0, 0, 0, 0)');
        innerShadow.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
        ctx.beginPath();
        ctx.arc(0, 0, faceR, 0, TWO_PI);
        ctx.fillStyle = innerShadow;
        ctx.fill();

        // Subtle decorative gold inner pinstripe ring
        ctx.beginPath();
        ctx.arc(0, 0, faceR * 0.255, 0, TWO_PI);
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(232, 200, 132, 0.35)';
        ctx.stroke();

        // Perimeter Brass Pegs on every wedge boundary!
        const pegRadius = Math.max(3, Math.min(5.8, outerR * 0.022));
        for (let i = 0; i < count; i++) {
          const ang = i * slice;
          const px = Math.cos(ang) * (faceR - 1);
          const py = Math.sin(ang) * (faceR - 1);

          // Tiny cast shadow
          ctx.beginPath();
          ctx.arc(px + 1, py + 1.5, pegRadius * 1.05, 0, TWO_PI);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
          ctx.fill();

          // 3D spherical brass peg
          const pGrad = ctx.createRadialGradient(
            px - pegRadius * 0.35,
            py - pegRadius * 0.35,
            pegRadius * 0.1,
            px,
            py,
            pegRadius
          );
          pGrad.addColorStop(0, '#FFF6DA');
          pGrad.addColorStop(0.45, '#DFBA6E');
          pGrad.addColorStop(1, '#5D4014');
          ctx.beginPath();
          ctx.arc(px, py, pegRadius, 0, TWO_PI);
          ctx.fillStyle = pGrad;
          ctx.fill();
        }
      }

      ctx.restore();

      // 4. Center Raised Brass Medallion Hub (interactive SPIN button)
      const hubBaseR = faceR * 0.215 * (hubPressed ? 0.94 : hubHover ? 1.035 : 1);
      ctx.save();
      ctx.translate(cx, cy);

      // Grounding shadow
      ctx.beginPath();
      ctx.arc(0, 4, hubBaseR + 4, 0, TWO_PI);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fill();

      // Outer brushed-gold medallion bezel
      const hubOuter = ctx.createLinearGradient(-hubBaseR, -hubBaseR, hubBaseR, hubBaseR);
      hubOuter.addColorStop(0, '#6B4E1C');
      hubOuter.addColorStop(0.3, '#F6E0AB');
      hubOuter.addColorStop(0.6, '#BA8E40');
      hubOuter.addColorStop(1, '#684A18');
      ctx.beginPath();
      ctx.arc(0, 0, hubBaseR, 0, TWO_PI);
      ctx.fillStyle = hubOuter;
      ctx.fill();

      // Matte deep-pine enamel center disc
      const hubInnerR = hubBaseR * 0.82;
      const hubDisc = ctx.createRadialGradient(
        -hubInnerR * 0.3,
        -hubInnerR * 0.35,
        hubInnerR * 0.08,
        0,
        0,
        hubInnerR
      );
      hubDisc.addColorStop(0, disabled || count === 0 ? '#182421' : '#1F4B3E');
      hubDisc.addColorStop(1, '#0B1714');
      ctx.beginPath();
      ctx.arc(0, 0, hubInnerR, 0, TWO_PI);
      ctx.fillStyle = hubDisc;
      ctx.fill();

      // Engraved inner gold hairline circle
      ctx.beginPath();
      ctx.arc(0, 0, hubInnerR * 0.88, 0, TWO_PI);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(233, 201, 138, 0.5)';
      ctx.stroke();

      // Engraved minimalist compass star above center text
      if (!s.isSpinning) {
        const starY = -hubInnerR * 0.34;
        const sr = hubInnerR * 0.14;
        ctx.fillStyle = disabled || count === 0 ? 'rgba(233, 201, 138, 0.35)' : '#E9C98A';
        ctx.beginPath();
        ctx.moveTo(0, starY - sr);
        ctx.quadraticCurveTo(sr * 0.2, starY - sr * 0.2, sr, starY);
        ctx.quadraticCurveTo(sr * 0.2, starY + sr * 0.2, 0, starY + sr);
        ctx.quadraticCurveTo(-sr * 0.2, starY + sr * 0.2, -sr, starY);
        ctx.quadraticCurveTo(-sr * 0.2, starY - sr * 0.2, 0, starY - sr);
        ctx.fill();
      }

      // Crisp hub label
      const hubFontSize = Math.max(10.5, Math.round(hubInnerR * 0.31));
      ctx.font = `600 ${hubFontSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = disabled || count === 0 ? 'rgba(242, 235, 224, 0.45)' : '#F5E9CE';
      ctx.fillText(s.isSpinning ? 'SPINNING' : 'SPIN', 0, s.isSpinning ? 0.5 : hubInnerR * 0.18);

      ctx.restore();

      // 5. Outer rim rivets (pure sculptural horology craft)
      const rivetCount = 12;
      const rivetR = Math.max(1.8, bezelThick * 0.13);
      for (let i = 0; i < rivetCount; i++) {
        const ang = (i / rivetCount) * TWO_PI + Math.PI / rivetCount;
        // Skip the very top position where the pointer sits
        if (Math.abs(normalizeAngle(ang) - normalizeAngle(POINTER_ANGLE)) < 0.22) continue;
        const rx = cx + Math.cos(ang) * (outerR - bezelThick * 0.28);
        const ry = cy + Math.sin(ang) * (outerR - bezelThick * 0.28);
        ctx.beginPath();
        ctx.arc(rx, ry, rivetR, 0, TWO_PI);
        ctx.fillStyle = 'rgba(58, 39, 10, 0.65)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(rx - 0.5, ry - 0.5, rivetR * 0.55, 0, TWO_PI);
        ctx.fillStyle = 'rgba(255, 244, 208, 0.62)';
        ctx.fill();
      }

      // 6. Top 12 o'clock physical spring-damped pointer flapper
      drawPointerFlapper(cx, cy, outerR, bezelThick, s.flapperAngle);

      rafId = requestAnimationFrame(drawWheel);
    };

    rafId = requestAnimationFrame(drawWheel);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [disabled, hubHover, hubPressed]);

  return (
    <div
      ref={wrapperRef}
      className="relative mx-auto aspect-square w-full max-w-[540px] select-none touch-none"
    >
      {/* Soft warm radial aura behind the physical wheel */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[8%] rounded-full bg-radial from-[#d4aa5e]/16 via-[#1c4639]/12 to-transparent blur-2xl"
      />
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => setHubHover(false)}
        role="img"
        aria-label={`Secret Santa spin wheel with ${participants.length} participants`}
        className={`relative z-10 h-full w-full ${
          disabled || participants.length === 0
            ? 'cursor-not-allowed'
            : spinning
            ? 'cursor-default'
            : hubHover
            ? 'cursor-pointer'
            : 'cursor-grab active:cursor-grabbing'
        }`}
      />
    </div>
  );
});
