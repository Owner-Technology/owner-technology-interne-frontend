// Marques des régies publicitaires (Meta aujourd'hui ; Google Ads et ChatGPT Ads quand leurs budgets arrivent).
// Même signature que les icônes lucide (size, strokeWidth) pour servir d'icône de carte.
import { useId } from 'react';

export function MetaLogo({ size = 18 }) {
  const id = `meta-grad-${useId().replace(/:/g, '')}`;
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id} x1="2" y1="24" x2="34" y2="12" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#0064e0" />
          <stop offset=".55" stopColor="#0073ee" />
          <stop offset="1" stopColor="#0082fb" />
        </linearGradient>
      </defs>
      <path
        d="M5 22.2c0-6.6 3.4-12.4 7.4-12.4 3.3 0 5.6 3.4 8.6 8.6 2.7 4.7 4.4 7 6.6 7 2.2 0 3.4-1.8 3.4-4.6 0-5.3-2.6-10.8-6.4-10.8-2.7 0-4.9 2.6-7.4 6.6-2.9 4.7-5 8.8-8.4 8.8-2.4 0-3.8-1.3-3.8-3.2Z"
        fill="none" stroke={`url(#${id})`} strokeWidth="3.3" strokeLinejoin="round" strokeLinecap="round"
      />
    </svg>
  );
}

// Réseaux des liens de réservation (pages /instagram, /facebook, /site-linkedin…) : au trait, comme les icônes lucide, qui n'ont pas
// de marques. Même signature (size, strokeWidth).
const stroked = (size, strokeWidth, children) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{children}</svg>
);
export const InstagramMark = ({ size = 18, strokeWidth = 2 }) => stroked(size, strokeWidth, (
  <><rect x="2.5" y="2.5" width="19" height="19" rx="5.5" /><circle cx="12" cy="12" r="4.2" /><path d="M17.4 6.6h.01" /></>
));
export const FacebookMark = ({ size = 18, strokeWidth = 2 }) => stroked(size, strokeWidth, (
  <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
));
export const LinkedinMark = ({ size = 18, strokeWidth = 2 }) => stroked(size, strokeWidth, (
  <><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z" /><path d="M2 9h4v12H2z" /><circle cx="4" cy="4" r="2" /></>
));
export const YoutubeMark = ({ size = 18, strokeWidth = 2 }) => stroked(size, strokeWidth, (
  <><path d="M2.5 17a24.1 24.1 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.6 49.6 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.1 24.1 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.6 49.6 0 0 1-16.2 0A2 2 0 0 1 2.5 17" /><path d="m10 15 5-3-5-3z" /></>
));
export const TiktokMark = ({ size = 18, strokeWidth = 2 }) => stroked(size, strokeWidth, (
  <path d="M9 12a4 4 0 1 0 4 4V3a5 5 0 0 0 5 5" />
));

const MARKS = { meta: MetaLogo };
export const PLATFORM_NAME = { meta: 'Meta', google: 'Google Ads', chatgpt: 'ChatGPT Ads' };

export function PlatformMark({ platform, size = 18 }) {
  const Mark = MARKS[platform];
  if (Mark) return <Mark size={size} />;
  return <span className="cp-plat-initial" style={{ width: size, height: size }}>{(PLATFORM_NAME[platform] || platform || '?')[0]}</span>;
}
