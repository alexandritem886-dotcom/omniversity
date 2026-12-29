import type { CSSProperties } from 'react';

export function DragonGlyph({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 128 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
      <g fill="currentColor" fillRule="evenodd">
        <path d="M44 46 C34 52 24 50 16 40 C20 52 30 58 44 54 Z" />
        <path d="M17 41 L5 36 L10 46 L4 54 L18 48 Z" />
        <path className="dragon-wing dragon-wing-b" d="M70 38 C68 20 58 8 42 2 C52 14 56 26 58 40 Z" />
        <path d="M56 53 L52 66 L59 66 L63 54 Z" />
        <path d="M76 53 L74 66 L81 65 L83 52 Z" />
        <ellipse cx="66" cy="46" rx="26" ry="11" />
        <path className="dragon-wing dragon-wing-a" d="M63 40 C54 18 38 8 14 6 C26 16 32 26 36 38 C44 34 54 36 63 40 Z" />
        <path d="M84 42 Q92 34 101 35 Q108 27 117 32 Q125 37 121 45 Q114 56 102 54 Q94 54 85 53 Z M110.5 37.6 a1.7 1.7 0 1 0 3.4 0 a1.7 1.7 0 1 0 -3.4 0 Z" />
        <path d="M104 31 L97 14 L111 30 Z" />
      </g>
    </svg>
  );
}

interface DragonSpec {
  top: string;
  size: number;
  duration: number;
  delay: number;
  tone: 'primary' | 'accent' | 'gold';
  alpha: number;
  reverse: boolean;
}

const FLOCK: DragonSpec[] = [
  { top: '8vh', size: 70, duration: 46, delay: -6, tone: 'primary', alpha: 0.15, reverse: false },
  { top: '23vh', size: 52, duration: 62, delay: -34, tone: 'accent', alpha: 0.12, reverse: true },
  { top: '42vh', size: 88, duration: 78, delay: -58, tone: 'gold', alpha: 0.13, reverse: false },
  { top: '61vh', size: 56, duration: 54, delay: -20, tone: 'primary', alpha: 0.11, reverse: true },
  { top: '77vh', size: 78, duration: 70, delay: -48, tone: 'accent', alpha: 0.14, reverse: false },
];

export function DragonLayer() {
  return (
    <div className="dragon-layer" aria-hidden="true">
      {FLOCK.map((d, i) => (
        <span
          key={i}
          className={`dragon dragon-tone-${d.tone} ${d.reverse ? 'reverse' : ''}`}
          style={
            {
              '--top': d.top,
              '--size': `${d.size}px`,
              '--dur': `${d.duration}s`,
              '--delay': `${d.delay}s`,
              '--alpha': d.alpha,
            } as CSSProperties
          }
        >
          <span
            className="dragon-bob"
            style={{ '--bob-dur': `${2.6 + (i % 3) * 0.7}s`, '--bob-delay': `${-i * 0.9}s` } as CSSProperties}
          >
            <DragonGlyph />
          </span>
        </span>
      ))}
    </div>
  );
}

export function HeroDragon() {
  return (
    <span className="hero-dragon" aria-hidden="true">
      <DragonGlyph />
    </span>
  );
}
