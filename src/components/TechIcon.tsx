import { useEffect, useState } from 'react';
import type { NodeTechnology } from '../types';

const PALETTE = [
  '#4F7CFF',
  '#38BDF8',
  '#2DD4BF',
  '#A78BFA',
  '#F59E0B',
  '#34D399',
  '#FB7185',
  '#60A5FA',
];

function colorForName(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return PALETTE[hash % PALETTE.length];
}

function monogramForName(name: string): string {
  const words = name.trim().split(/[\s/.-]+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 2).toUpperCase() || 'T';
}

interface TechIconProps {
  tech: Pick<NodeTechnology, 'name' | 'iconUrl'>;
  size?: 'sm' | 'md';
}

export function TechIcon({ tech, size = 'sm' }: TechIconProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [tech.iconUrl]);

  const boxClass = size === 'md' ? 'h-7 w-7 rounded-lg' : 'h-6 w-6 rounded-md';
  const imgClass = size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5';
  const accent = colorForName(tech.name);

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden border ${boxClass}`}
      style={{
        backgroundColor: `${accent}14`,
        borderColor: `${accent}3d`,
        color: accent,
      }}
      aria-hidden="true"
    >
      {tech.iconUrl && !failed ? (
        <img
          src={tech.iconUrl}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`${imgClass} rounded-sm object-contain`}
        />
      ) : (
        <span className="font-mono text-[9.5px] font-bold leading-none">
          {monogramForName(tech.name)}
        </span>
      )}
    </span>
  );
}
