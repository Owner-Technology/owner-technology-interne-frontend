import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronDown, Globe } from 'lucide-react';
import { useMotionPrefs } from './motion.js';

// Le globe de l'équipe, vu à travers une arche. L'iframe (three.js, chargé depuis un
// CDN) n'est montée que lorsque la carte entre dans le champ : le haut de page ne
// l'attend jamais. Le choix « Cabinet partenaire › Opti'Lex » (GlobeViewSelect, dans
// l'en-tête de la section) remplace le globe par le plan d'Opti'Lex (mapbox, chargé à
// la demande).
export function GlobeViewSelect({ value, onChange }) {
  return (
    <label className="an-period">
      <Globe size={15} aria-hidden="true" />
      <select aria-label="Vue de la carte de l’équipe" value={value || 'globe'} onChange={(e) => onChange(e.target.value === 'globe' ? null : e.target.value)}>
        <option value="globe">Globe</option>
        <optgroup label="Cabinet partenaire"><option value="optilex">Opti’Lex</option></optgroup>
      </select>
      <ChevronDown size={14} aria-hidden="true" />
    </label>
  );
}

export default function GlobeArch({ avatarMap, cabinet }) {
  const { item } = useMotionPrefs();
  const hostRef = useRef(null);
  const [visible, setVisible] = useState(false);
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || visible) return undefined;
    if (typeof IntersectionObserver === 'undefined') { setVisible(true); return undefined; }
    const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { setVisible(true); io.disconnect(); } }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);

  useEffect(() => {
    if (cabinet !== 'optilex' || !mapContainerRef.current) return undefined;
    let cancelled = false;
    (async () => {
      const mapboxgl = (await import('mapbox-gl')).default;
      await import('mapbox-gl/dist/mapbox-gl.css');
      if (cancelled) return;
      mapboxgl.accessToken = import.meta.env.VITE_MAPBOX_TOKEN;
      if (mapInstanceRef.current) { mapInstanceRef.current.remove(); mapInstanceRef.current = null; }
      const map = new mapboxgl.Map({
        container: mapContainerRef.current,
        style: 'mapbox://styles/mapbox/light-v11',
        center: [2.3485, 48.8595], zoom: 11, pitch: 0, bearing: 10,
        antialias: true, attributionControl: false, logoPosition: 'bottom-left',
      });
      mapInstanceRef.current = map;
      map.on('load', () => {
        map.setLight({ anchor: 'viewport', color: '#ffffff', intensity: 0.4, position: [1.5, 210, 30] });
        map.addLayer({
          id: '3d-buildings', source: 'composite', 'source-layer': 'building', filter: ['==', 'extrude', 'true'], type: 'fill-extrusion', minzoom: 14,
          paint: {
            'fill-extrusion-color': ['interpolate', ['linear'], ['get', 'height'], 0, '#f1eee9', 30, '#e3ded6', 80, '#cfc9c0', 150, '#b5aea4'],
            'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 15, 0, 15.05, ['get', 'height']],
            'fill-extrusion-base': ['interpolate', ['linear'], ['zoom'], 15, 0, 15.05, ['get', 'min_height']],
            'fill-extrusion-opacity': 0.94, 'fill-extrusion-vertical-gradient': true,
          },
        });
        map.once('idle', () => {
          map.flyTo({ center: [2.3485, 48.8595], zoom: 16.2, pitch: 52, bearing: -22, duration: 3200, curve: 1.4, easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2), essential: true });
          map.once('moveend', () => {
            if (cancelled) return;
            const labelEl = document.createElement('div');
            labelEl.style.cssText = 'display:flex;flex-direction:column;align-items:center;pointer-events:none;';
            labelEl.innerHTML = `
              <div style="background:#2b2927;color:#fff;font-family:Inter,system-ui,sans-serif;font-size:11px;font-weight:500;letter-spacing:-0.01em;padding:4px 9px;border-radius:10px;box-shadow:0 4px 12px rgba(28,27,25,0.28);white-space:nowrap;margin-bottom:2px;">Opti'Lex</div>
              <div style="width:10px;height:10px;background:#2b2927;border:2px solid #fff;border-radius:50%;box-shadow:0 2px 6px rgba(0,0,0,0.25);"></div>`;
            new mapboxgl.Marker({ element: labelEl, anchor: 'bottom' }).setLngLat([2.3485, 48.8595]).addTo(map);
          });
        });
      });
    })();
    return () => { cancelled = true; if (mapInstanceRef.current) { mapInstanceRef.current.remove(); mapInstanceRef.current = null; } };
  }, [cabinet]);

  return (
    <motion.div ref={hostRef} className="an-panel an-arch" variants={item} style={{ aspectRatio: '1 / 1' }} aria-label="Globe de l’équipe">
      <span className="an-arch-frame" aria-hidden="true" />
      <div className="an-arch-globe">
        {visible ? (
          <iframe
            src="/globe.html"
            title="Globe"
            loading="lazy"
            ref={(el) => {
              if (el && Object.keys(avatarMap).length > 0) {
                el.onload = () => el.contentWindow.postMessage({ type: 'avatars', data: avatarMap }, '*');
              }
            }}
            style={{ opacity: cabinet === 'optilex' ? 0 : 1, pointerEvents: cabinet === 'optilex' ? 'none' : 'auto', transition: 'opacity 0.5s cubic-bezier(0.4,0,0.2,1)' }}
          />
        ) : <div className="an-arch-wait" aria-hidden="true" />}
        {cabinet === 'optilex' && (
          <div ref={mapContainerRef} className="ceo-optilex-map" style={{ position: 'absolute', inset: 0, borderRadius: 12, overflow: 'hidden', animation: 'ceoFadeIn 0.5s cubic-bezier(0.16,1,0.3,1) both' }} />
        )}
      </div>
    </motion.div>
  );
}
