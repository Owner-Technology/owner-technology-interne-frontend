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

const MARKS = { meta: MetaLogo };
export const PLATFORM_NAME = { meta: 'Meta', google: 'Google Ads', chatgpt: 'ChatGPT Ads' };

export function PlatformMark({ platform, size = 18 }) {
  const Mark = MARKS[platform];
  if (Mark) return <Mark size={size} />;
  return <span className="cp-plat-initial" style={{ width: size, height: size }}>{(PLATFORM_NAME[platform] || platform || '?')[0]}</span>;
}
