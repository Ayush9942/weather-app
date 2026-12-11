import type { WeatherCategory } from '../types/weather.ts';

interface WeatherGlyphProps {
  category: WeatherCategory;
  isDay?: boolean;
  size?: number;
  className?: string;
}

export function WeatherGlyph({
  category,
  isDay = true,
  size = 48,
  className = '',
}: WeatherGlyphProps) {
  const idPrefix = `wg-${category}-${isDay ? 'd' : 'n'}-${size}`;

  if (category === 'clear') {
    if (isDay) {
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
          className={className}
        >
          <defs>
            <radialGradient id={`${idPrefix}-sun`} cx="35%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#FFE8A3" />
              <stop offset="65%" stopColor="#F5BD52" />
              <stop offset="100%" stopColor="#E09A2E" />
            </radialGradient>
          </defs>
          <circle cx="32" cy="32" r="24" fill="#F5BD52" fillOpacity="0.14" />
          <circle cx="32" cy="32" r="15" fill={`url(#${idPrefix}-sun)`} />
          <g stroke="#F8D27C" strokeWidth="2.5" strokeLinecap="round" opacity="0.8">
            <line x1="32" y1="7" x2="32" y2="11" />
            <line x1="32" y1="53" x2="32" y2="57" />
            <line x1="7" y1="32" x2="11" y2="32" />
            <line x1="53" y1="32" x2="57" y2="32" />
            <line x1="14.3" y1="14.3" x2="17.2" y2="17.2" />
            <line x1="46.8" y1="46.8" x2="49.7" y2="49.7" />
            <line x1="49.7" y1="14.3" x2="46.8" y2="17.2" />
            <line x1="17.2" y1="46.8" x2="14.3" y2="49.7" />
          </g>
        </svg>
      );
    }

    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <defs>
          <linearGradient id={`${idPrefix}-moon`} x1="14" y1="12" x2="50" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E4EEFF" />
            <stop offset="100%" stopColor="#94B5EC" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="32" r="22" fill="#A8C7FA" fillOpacity="0.1" />
        <path
          d="M41.5 39.2A16.5 16.5 0 0 1 24.8 14.5 17 17 0 1 0 49.5 39.2a16.4 16.4 0 0 1-8 0Z"
          fill={`url(#${idPrefix}-moon)`}
        />
      </svg>
    );
  }

  if (category === 'partly-cloudy') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <defs>
          <linearGradient id={`${idPrefix}-cloud`} x1="16" y1="26" x2="48" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E6EFFB" />
            <stop offset="100%" stopColor="#9FB3CE" />
          </linearGradient>
        </defs>
        {isDay ? (
          <circle cx="42" cy="22" r="11" fill="#F5BD52" />
        ) : (
          <path
            d="M45 28a10 10 0 0 1-9.5-13.2A10.5 10.5 0 1 0 49.2 28.5 9.9 9.9 0 0 1 45 28Z"
            fill="#A8C7FA"
          />
        )}
        <path
          d="M19 48h25a10 10 0 0 0 1.4-19.9A13.5 13.5 0 0 0 19.6 26a11 11 0 0 0-.6 22Z"
          fill={`url(#${idPrefix}-cloud)`}
        />
      </svg>
    );
  }

  if (category === 'cloudy') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <defs>
          <linearGradient id={`${idPrefix}-overcast`} x1="14" y1="20" x2="50" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#D7E2F1" />
            <stop offset="100%" stopColor="#859AB6" />
          </linearGradient>
        </defs>
        <path
          d="M24 38h23a8.5 8.5 0 0 0 1.2-16.9A11.5 11.5 0 0 0 26 20a9.5 9.5 0 0 0-2 18Z"
          fill="#6C829F"
          fillOpacity="0.55"
        />
        <path
          d="M18 48h26a10.5 10.5 0 0 0 1.5-20.9A14 14 0 0 0 18.8 25a11.5 11.5 0 0 0-.8 23Z"
          fill={`url(#${idPrefix}-overcast)`}
        />
      </svg>
    );
  }

  if (category === 'fog') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <path
          d="M18 36h27a8.5 8.5 0 0 0 1.2-16.9A12 12 0 0 0 23 17a10 10 0 0 0-5 19Z"
          fill="#B6C6DC"
          fillOpacity="0.88"
        />
        <g stroke="#96ADC9" strokeWidth="3" strokeLinecap="round">
          <line x1="14" y1="43" x2="50" y2="43" />
          <line x1="19" y1="50" x2="45" y2="50" opacity="0.7" />
        </g>
      </svg>
    );
  }

  if (category === 'drizzle' || category === 'rain') {
    const heavy = category === 'rain';
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <defs>
          <linearGradient id={`${idPrefix}-raincloud`} x1="16" y1="16" x2="48" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#CFDCEE" />
            <stop offset="100%" stopColor="#7C94B4" />
          </linearGradient>
        </defs>
        <path
          d="M18 39h27a9.5 9.5 0 0 0 1.4-18.9A13 13 0 0 0 21.3 18a10.5 10.5 0 0 0-3.3 21Z"
          fill={`url(#${idPrefix}-raincloud)`}
        />
        <g stroke="#7FCFFF" strokeWidth={heavy ? '3' : '2.4'} strokeLinecap="round">
          <line x1="23" y1="45" x2="20" y2={heavy ? '54' : '51'} />
          <line x1="33" y1="45" x2="30" y2={heavy ? '56' : '52'} />
          <line x1="43" y1="45" x2="40" y2={heavy ? '54' : '51'} />
        </g>
      </svg>
    );
  }

  if (category === 'storm') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <path
          d="M17 38h28a9.5 9.5 0 0 0 1.4-18.9A13 13 0 0 0 21.3 17a10.5 10.5 0 0 0-4.3 21Z"
          fill="#9EB2CC"
        />
        <path d="M34 38l-6 11h6l-3 9 11-14h-6l4-6h-6Z" fill="#F8D27C" />
        <line x1="21" y1="44" x2="18.5" y2="51" stroke="#7FCFFF" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    );
  }

  // Snow
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M18 39h27a9.5 9.5 0 0 0 1.4-18.9A13 13 0 0 0 21.3 18a10.5 10.5 0 0 0-3.3 21Z"
        fill="#D8E5F7"
      />
      <g fill="#C6DCFD">
        <circle cx="22" cy="48" r="2.6" />
        <circle cx="32" cy="52" r="2.6" />
        <circle cx="42" cy="48" r="2.6" />
      </g>
    </svg>
  );
}
