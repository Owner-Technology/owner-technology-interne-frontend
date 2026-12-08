// Icônes de référence du dev (captures Notion du 08/12/2026), redessinées au trait dans refIcons.json.
// Une seule source : le menu, le board et les autres pages les prennent ici.
import ICONS from './refIcons.json';

const TAGS = { path: 'path', rect: 'rect', circle: 'circle', ellipse: 'ellipse' };

export default function RefIcon({ name, size = 18, strokeWidth = 1.5, ...rest }) {
  const shapes = ICONS[name];
  if (!Array.isArray(shapes)) return null;
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...rest}>
      {shapes.map(([tag, attrs], i) => {
        const Tag = TAGS[tag];
        return Tag ? <Tag key={i} {...attrs} /> : null;
      })}
    </svg>
  );
}
