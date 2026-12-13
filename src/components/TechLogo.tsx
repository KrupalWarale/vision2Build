import type { TechItem } from '../utils/techCatalog';

interface TechLogoProps {
  tech: TechItem;
  size?: 'sm' | 'md';
}

export function TechLogo({ tech, size = 'md' }: TechLogoProps) {
  const boxClass =
    size === 'sm'
      ? 'flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-slate-700/70 bg-slate-900/90'
      : 'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700/70 bg-slate-900/90';
  const iconSize = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';

  const renderMark = () => {
    switch (tech.id) {
      case 'stripe':
        return (
          <svg viewBox="0 0 24 24" className={iconSize} fill="none" aria-hidden="true">
            <path
              d="M11.3 8.9c0-.9.7-1.3 1.9-1.3 1.7 0 3.8.5 5.4 1.4V4.5c-1.8-.7-3.6-1-5.4-1-4.4 0-7.3 2.3-7.3 6.1 0 6 8.2 5 8.2 7.6 0 1-.9 1.4-2.1 1.4-1.8 0-4.2-.8-6-1.8v4.6c2 .9 4 1.3 6 1.3 4.5 0 7.6-2.2 7.6-6.1 0-6.4-8.3-5.3-8.3-7.7Z"
              fill={tech.color}
            />
          </svg>
        );
      case 'postgresql':
        return (
          <svg viewBox="0 0 24 24" className={iconSize} fill="none" aria-hidden="true">
            <ellipse cx="12" cy="7" rx="7" ry="3.2" stroke={tech.color} strokeWidth="2" />
            <path
              d="M5 7v5c0 1.8 3.1 3.2 7 3.2s7-1.4 7-3.2V7M5 12v5c0 1.8 3.1 3.2 7 3.2s7-1.4 7-3.2v-5"
              stroke={tech.color}
              strokeWidth="2"
            />
          </svg>
        );
      case 'mysql':
      case 'sqlite':
      case 'mongodb':
        return (
          <svg viewBox="0 0 24 24" className={iconSize} fill="none" aria-hidden="true">
            <ellipse cx="12" cy="6.5" rx="6.5" ry="2.8" stroke={tech.color} strokeWidth="1.9" />
            <path d="M5.5 6.5v11c0 1.5 2.9 2.8 6.5 2.8s6.5-1.3 6.5-2.8v-11" stroke={tech.color} strokeWidth="1.9" />
            <path d="M5.5 12c0 1.5 2.9 2.8 6.5 2.8s6.5-1.3 6.5-2.8" stroke={tech.color} strokeWidth="1.9" />
          </svg>
        );
      case 'redis':
        return (
          <svg viewBox="0 0 24 24" className={iconSize} fill="none" aria-hidden="true">
            <path d="M12 4 4 8l8 4 8-4-8-4Z" fill={tech.color} />
            <path d="M4 12.2 12 16l8-3.8" stroke={tech.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M4 16.2 12 20l8-3.8" stroke={tech.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );
      case 'react':
        return (
          <svg viewBox="0 0 24 24" className={iconSize} fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="2" fill={tech.color} />
            <ellipse cx="12" cy="12" rx="9" ry="3.8" stroke={tech.color} strokeWidth="1.5" />
            <ellipse cx="12" cy="12" rx="9" ry="3.8" stroke={tech.color} strokeWidth="1.5" transform="rotate(60 12 12)" />
            <ellipse cx="12" cy="12" rx="9" ry="3.8" stroke={tech.color} strokeWidth="1.5" transform="rotate(120 12 12)" />
          </svg>
        );
      case 'tailwind':
        return (
          <svg viewBox="0 0 24 24" className={iconSize} fill="none" aria-hidden="true">
            <path
              d="M7 10.5c1-2.7 2.8-4 5.5-4 3.6 0 4.1 2.7 6 3.1 1.2.3 2.3-.2 3.3-1.4-1 2.7-2.8 4-5.5 4-3.6 0-4.1-2.7-6-3.1-1.2-.3-2.3.2-3.3 1.4ZM2 16.5c1-2.7 2.8-4 5.5-4 3.6 0 4.1 2.7 6 3.1 1.2.3 2.3-.2 3.3-1.4-1 2.7-2.8 4-5.5 4-3.6 0-4.1-2.7-6-3.1-1.2-.3-2.3.2-3.3 1.4Z"
              fill={tech.color}
            />
          </svg>
        );
      case 'nodejs':
        return (
          <svg viewBox="0 0 24 24" className={iconSize} fill="none" aria-hidden="true">
            <path d="M12 3 4.5 7.3v9.4L12 21l7.5-4.3V7.3L12 3Z" stroke={tech.color} strokeWidth="1.9" strokeLinejoin="round" />
            <path d="M9.5 14.5c.4.8 1.3 1.3 2.5 1.3 1.6 0 2.5-.8 2.5-2V9.2" stroke={tech.color} strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        );
      case 'graphql':
        return (
          <svg viewBox="0 0 24 24" className={iconSize} fill="none" aria-hidden="true">
            <polygon points="12,3.5 19.4,7.8 19.4,16.2 12,20.5 4.6,16.2 4.6,7.8" stroke={tech.color} strokeWidth="1.7" />
            <polygon points="12,3.5 19.4,16.2 4.6,16.2" stroke={tech.color} strokeWidth="1.4" />
            <circle cx="12" cy="3.5" r="1.4" fill={tech.color} />
            <circle cx="19.4" cy="16.2" r="1.4" fill={tech.color} />
            <circle cx="4.6" cy="16.2" r="1.4" fill={tech.color} />
          </svg>
        );
      case 'firebase':
        return (
          <svg viewBox="0 0 24 24" className={iconSize} fill="none" aria-hidden="true">
            <path d="M6.2 17.5 8.6 4.5l3.6 6.2L15.4 6l2.4 11.5L12 20.6l-5.8-3.1Z" fill={tech.color} fillOpacity="0.9" />
          </svg>
        );
      case 'supabase':
        return (
          <svg viewBox="0 0 24 24" className={iconSize} fill="none" aria-hidden="true">
            <path d="M13.5 3.5 5.5 13.5h6.5l-1.5 7 8-10H12l1.5-7Z" fill={tech.color} />
          </svg>
        );
      case 'docker':
        return (
          <svg viewBox="0 0 24 24" className={iconSize} fill="none" aria-hidden="true">
            <rect x="6" y="9" width="3" height="2.5" fill={tech.color} />
            <rect x="10" y="9" width="3" height="2.5" fill={tech.color} />
            <rect x="10" y="5.8" width="3" height="2.5" fill={tech.color} />
            <rect x="14" y="9" width="3" height="2.5" fill={tech.color} />
            <path d="M3.5 13.2h15.2c1.2 0 2.3-.7 2.8-1.7-1.1 5-4.3 7.5-9.5 7.5-4.9 0-8-2.3-8.5-5.8Z" fill={tech.color} />
          </svg>
        );
      case 'owasp':
      case 'pcidss':
      case 'oauth':
      case 'jwt':
      case 'auth0':
        return (
          <svg viewBox="0 0 24 24" className={iconSize} fill="none" aria-hidden="true">
            <path
              d="M12 3.2 5.2 6.2v5.3c0 4.4 2.9 8.3 6.8 9.5 3.9-1.2 6.8-5.1 6.8-9.5V6.2L12 3.2Z"
              stroke={tech.color}
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            <path d="m9.5 12 1.7 1.7 3.5-3.6" stroke={tech.color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );
      case 'websocket':
      case 'webhook':
      case 'kafka':
      case 'rabbitmq':
        return (
          <svg viewBox="0 0 24 24" className={iconSize} fill="none" aria-hidden="true">
            <path d="M5 12h14M14 7l5 5-5 5M10 7l-5 5 5 5" stroke={tech.color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );
      case 'playwright':
      case 'vitest':
      case 'k6':
        return (
          <svg viewBox="0 0 24 24" className={iconSize} fill="none" aria-hidden="true">
            <path d="M9 4.5h6M10 4.5v4.3l-4.5 7.7A2 2 0 0 0 7.2 19.5h9.6a2 2 0 0 0 1.7-3L14 8.8V4.5" stroke={tech.color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );
      default: {
        const initials = tech.name
          .split(/[\s./-]+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase() || '')
          .join('');
        return (
          <span
            className="font-mono text-[10px] font-bold leading-none tracking-tight"
            style={{ color: tech.color }}
          >
            {initials || 'TC'}
          </span>
        );
      }
    }
  };

  return (
    <span
      className={boxClass}
      style={{ borderColor: `${tech.color}44`, backgroundColor: `${tech.color}14` }}
      title={`${tech.name} · ${tech.category}`}
    >
      {renderMark()}
    </span>
  );
}
