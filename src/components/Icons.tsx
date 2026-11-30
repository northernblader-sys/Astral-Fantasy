import React from 'react';
import type { ElementType, MonsterEntry, ShopEntry } from '../data/botData';

const PATHS: Record<string, string> = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  ball: 'M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0zM3 12h5.5M15.5 12H21M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  castle: 'M4 21V5h3v3h2V5h2v3h2V5h3v16zM10 21v-4a2 2 0 0 1 4 0v4',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21a8 8 0 0 1 16 0',
  sliders: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4v6M8 14v6',
  star: 'M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17l-5.4 2.8 1.1-6.1L3.2 9.4l6.1-.8z',
  coin: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  flame: 'M12 22c4 0 7-3 7-7 0-5-4-6-4-11-4 2-5 5-5 7-2-1-2-3-2-3-2 2-3 4-3 7 0 4 3 7 7 7z',
  drop: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  leaf: 'M5 19C5 10 10 5 20 4c0 10-5 15-14 15zM5 19l8-8',
  gem: 'M6 4h12l4 6-10 11L2 10zM2 10h20M9 4l-2 6 5 11 5-11-2-6',
  trophy: 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8 21h8M9 18h6',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
  swords: 'M4 4l9 9M4 4h4M4 4v4M20 4l-9 9M20 4h-4M20 4v4M9 15l-3 3M15 15l3 3M5 19l2-2M19 19l-2-2',
  shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM9 12l2 2 4-4',
  sparkle: 'M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z',
  plus: 'M12 5v14M5 12h14',
  music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zM20 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3z',
  bell: 'M6 17v-6a6 6 0 0 1 12 0v6l2 2H4zM10 21a2 2 0 0 0 4 0',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  chev: 'M9 6l6 6-6 6',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  cart: 'M3 4h3l2 11h10l2-8H7M9 20h.01M17 20h.01',
  chat: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z',
  send: 'M3 11l18-8-8 18-2-8z',
  close: 'M6 6l12 12M18 6L6 18',
  crown: 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z',
  image: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM3 16l5-5 4 4 3-3 6 5M8.5 9.5a1 1 0 1 0 0 .01',
  flask: 'M9 3h6M10 3v5l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3',
  wrench: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.7-3.7a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9l-3.7 3.7z',
  back: 'M15 18l-6-6 6-6',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4.2-4.2',
};

const FILLED = new Set(['star', 'bolt', 'sparkle', 'crown', 'send']);

export type GoldIconName = keyof typeof PATHS;

export function GoldIcon({
  name,
  className = 'w-5 h-5',
}: {
  name: GoldIconName;
  className?: string;
}) {
  const path = PATHS[name] ?? PATHS.sparkle;
  return (
    <svg
      viewBox="0 0 24 24"
      fill={FILLED.has(String(name)) ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path d={path} />
    </svg>
  );
}

export function AstralBrandMark({ className = 'w-10 h-10' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="astralLogoGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F7DE86" />
          <stop offset="1" stopColor="#B3821C" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r="21" fill="#0E0D0B" stroke="url(#astralLogoGrad)" strokeWidth="2" />
      <path d="M30 12a13 13 0 1 0 0 24 10 10 0 0 1 0-24z" fill="url(#astralLogoGrad)" />
      <ellipse
        cx="24"
        cy="24"
        rx="20"
        ry="7"
        transform="rotate(-25 24 24)"
        fill="none"
        stroke="#F7DE86"
        strokeOpacity="0.7"
        strokeWidth="1.5"
      />
      <path d="M35 14l1.2 3.3 3.3 1.2-3.3 1.2L35 23l-1.2-3.3-3.3-1.2 3.3-1.2z" fill="#fff" />
    </svg>
  );
}

export function CelestialCardArt({ variant = 0 }: { variant?: number }) {
  const uid = `ca_${variant}`;
  const star = 'M0-7L1.8-1.8 7 0 1.8 1.8 0 7-1.8 1.8-7 0-1.8-1.8z';
  return (
    <svg
      className="absolute inset-0 w-full h-full pointer-events-none opacity-35 sm:opacity-85"
      viewBox="0 0 340 200"
      preserveAspectRatio="xMaxYMid slice"
      aria-hidden="true"
      style={{
        WebkitMaskImage: 'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.12) 52%, #000 80%)',
        maskImage: 'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.12) 52%, #000 80%)',
      }}
    >
      <defs>
        <radialGradient id={uid} cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#FFF1B8" />
          <stop offset="0.5" stopColor="#DDAE3C" />
          <stop offset="1" stopColor="#6B4A0E" />
        </radialGradient>
        <radialGradient id={`h_${uid}`}>
          <stop offset="0" stopColor="#F7DE86" stopOpacity="0.32" />
          <stop offset="1" stopColor="#F7DE86" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="272" cy="96" r="115" fill={`url(#h_${uid})`} />
      <g transform="translate(210 38) scale(0.75)" fill="#F7DE86">
        <path d={star} />
      </g>
      <g transform="translate(202 152) scale(0.55)" fill="#F7DE86">
        <path d={star} />
      </g>
      <polyline
        points="168,148 214,116 254,132 296,86"
        fill="none"
        stroke="#F7DE86"
        strokeOpacity="0.24"
      />
      <ellipse
        cx="272"
        cy="98"
        rx="78"
        ry="18"
        transform="rotate(-18 272 98)"
        fill="none"
        stroke="#F7DE86"
        strokeOpacity="0.48"
        strokeWidth="2.5"
      />
      <circle cx="272" cy="98" r="38" fill={`url(#${uid})`} />
    </svg>
  );
}

const REGRESSOR_BACKDROP_SLIDES: ReadonlyArray<{ src: string; pos: string }> = [
  { src: '/assets/aistudio/_____on_Twitter_67e83173.jpeg', pos: 'object-[50%_26%]' },
  { src: '/assets/aistudio/1077415910894143311_aa7a9504.jpeg', pos: 'object-[50%_20%]' },
  { src: '/assets/aistudio/976014550472585124_e00877e2.jpeg', pos: 'object-[50%_22%]' },
  { src: '/assets/aistudio/698902435960109261_77c4bc00.jpeg', pos: 'object-[50%_28%]' },
  { src: '/assets/aistudio/1055742337632270405_098b26ac.jpeg', pos: 'object-[50%_20%]' },
];

export function RegressorBackdropSlider({
  align = 'right',
}: {
  align?: 'right' | 'center';
}) {
  const [activeIdx, setActiveIdx] = React.useState(0);

  React.useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      (document.documentElement.classList.contains('rm') ||
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % REGRESSOR_BACKDROP_SLIDES.length);
    }, 4800);
    return () => window.clearInterval(timer);
  }, []);

  const maskGradient =
    align === 'right'
      ? 'radial-gradient(ellipse 96% 96% at 68% 42%, rgba(0,0,0,1) 30%, rgba(0,0,0,0.68) 68%, transparent 98%)'
      : 'radial-gradient(ellipse 98% 95% at 62% 38%, rgba(0,0,0,1) 32%, rgba(0,0,0,0.72) 70%, transparent 99%)';

  return (
    <div
      className="absolute inset-0 pointer-events-none overflow-hidden select-none"
      aria-hidden="true"
    >
      <div
        className="absolute inset-0"
        style={{
          WebkitMaskImage: maskGradient,
          maskImage: maskGradient,
        }}
      >
        {REGRESSOR_BACKDROP_SLIDES.map((slide, idx) => {
          const isActive = idx === activeIdx;
          return (
            <img
              key={slide.src}
              src={slide.src}
              alt=""
              loading="eager"
              decoding="async"
              className={`absolute inset-0 w-full h-full object-cover ${slide.pos} brightness-[0.84] sm:brightness-[0.88] contrast-[1.06] saturate-[0.94] transition-opacity duration-1000 ease-in-out ${
                isActive ? 'opacity-80 sm:opacity-90' : 'opacity-0'
              }`}
            />
          );
        })}
      </div>

      {/* Left-to-right text legibility scrim + soft bottom fade into page canvas */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, color-mix(in srgb, var(--bg) 88%, transparent) 0%, color-mix(in srgb, var(--bg) 52%, transparent) 34%, rgba(0,0,0,0.06) 68%, color-mix(in srgb, var(--bg) 78%, transparent) 100%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, color-mix(in srgb, var(--bg) 28%, transparent) 0%, transparent 22%, transparent 68%, var(--bg) 100%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 65% 75% at 74% 32%, rgba(221, 174, 60, 0.16), transparent 72%)',
        }}
      />
    </div>
  );
}

export const ELEMENT_META: Record<
  ElementType,
  { label: string; color: string; dark: string; icon: GoldIconName }
> = {
  fire: { label: 'Fire', color: '#FF8A3D', dark: '#B83A12', icon: 'flame' },
  water: { label: 'Water', color: '#4FB3FF', dark: '#1B5FB5', icon: 'drop' },
  grass: { label: 'Grass', color: '#6CCB7A', dark: '#2B7A3E', icon: 'leaf' },
  elec: { label: 'Elec', color: '#FFD84A', dark: '#C99A0A', icon: 'bolt' },
};

export function MonsterArt({
  monster,
  className = 'w-24 h-24',
}: {
  monster: MonsterEntry;
  className?: string;
}) {
  const c = ELEMENT_META[monster.element];
  const gradId = `mon_${monster.dexId}_${monster.element}`;
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={gradId} cx="0.35" cy="0.3" r="0.9">
          <stop offset="0" stopColor={c.color} />
          <stop offset="1" stopColor={c.dark} />
        </radialGradient>
      </defs>
      <ellipse cx="50" cy="60" rx="31" ry="28" fill={`url(#${gradId})`} />
      <ellipse cx="50" cy="68" rx="18" ry="13" fill="#fff" opacity="0.22" />
      <circle cx="40" cy="54" r="5" fill="#17110A" />
      <circle cx="60" cy="54" r="5" fill="#17110A" />
      <circle cx="41.5" cy="52.5" r="1.6" fill="#fff" />
      <circle cx="61.5" cy="52.5" r="1.6" fill="#fff" />
      <path d="M44 66q6 5 12 0" fill="none" stroke="#17110A" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function PokemonArtwork({
  dexId,
  name,
  monster,
  className = 'w-24 h-24',
}: {
  dexId?: number;
  name?: string;
  monster?: MonsterEntry;
  className?: string;
}) {
  const [failed, setFailed] = React.useState(false);
  const resolvedDex = dexId ?? monster?.dexId ?? 25;
  const resolvedName = name ?? monster?.name ?? `Pokemon #${resolvedDex}`;
  const src = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${resolvedDex}.png`;

  if (failed && monster) {
    return <MonsterArt monster={monster} className={className} />;
  }

  return (
    <img
      src={src}
      alt={resolvedName}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={`object-contain select-none ${className}`}
    />
  );
}

function getTypeFallbackIcon(typeOrShelf: string): GoldIconName {
  const k = typeOrShelf.toLowerCase();
  if (k.includes('weapon')) return 'swords';
  if (k.includes('armor') || k.includes('shield')) return 'shield';
  if (k.includes('potion') || k.includes('consumable')) return 'flask';
  if (k.includes('tool')) return 'wrench';
  if (k.includes('relic')) return 'gem';
  return 'sparkle';
}

export function ShopItemArtwork({
  item,
  className = 'w-16 h-16',
}: {
  item: Pick<ShopEntry, 'id' | 'name' | 'type' | 'image' | 'colors'> & { shelfKey?: string };
  className?: string;
}) {
  const [loaded, setLoaded] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const icon = getTypeFallbackIcon(item.type || item.shelfKey || '');

  React.useEffect(() => {
    setLoaded(false);
    setFailed(false);
  }, [item.image]);

  return (
    <span
      className={`relative rounded-2xl flex items-center justify-center border border-white/10 text-[var(--gold1)] overflow-hidden shrink-0 ${className}`}
      style={{
        background: `radial-gradient(circle at 35% 25%, ${item.colors[0]}55, ${item.colors[1]}ee 88%)`,
      }}
    >
      {(!loaded || failed) && <GoldIcon name={icon} className="w-1/2 h-1/2 opacity-70" />}
      {item.image && !failed && (
        <img
          src={item.image}
          alt={item.name}
          referrerPolicy="no-referrer"
          loading="lazy"
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth > 0) setLoaded(true);
          }}
          onError={() => setFailed(true)}
          className={`w-full h-full object-contain p-1.5 transition-opacity duration-200 ${
            loaded ? 'opacity-100' : 'opacity-0 absolute inset-0'
          }`}
        />
      )}
    </span>
  );
}

export function CharacterPortraitImg({
  src,
  alt,
  className = 'w-full h-full',
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#0e0d0b] text-[var(--gold-ink)] ${className}`}
      >
        <GoldIcon name="sparkle" className="w-8 h-8 opacity-75" />
        <span className="mt-2 text-xs font-bold tracking-wider uppercase opacity-75 px-3 text-center">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={`object-cover object-top select-none ${className}`}
    />
  );
}

export function PlayerAvatarImg({
  src,
  name,
  className = 'w-full h-full',
}: {
  src?: string | null;
  name: string;
  className?: string;
}) {
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <span className="select-none">{(name || 'A').trim().charAt(0).toUpperCase()}</span>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover select-none ${className}`}
    />
  );
}
