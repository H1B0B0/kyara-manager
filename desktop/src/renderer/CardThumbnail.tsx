import { normalizeKyaraAssetUrl } from './dashboard-metrics';
import './styles/card-thumbnail.css';

/** Reserve the artwork's footprint while loading and if the CDN is unavailable. */
export function CardThumbnail({ name, image }: { name: string; image?: string | null }) {
  const src = normalizeKyaraAssetUrl(image);
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join('');
  return (
    <span className="card-thumb" aria-hidden="true">
      {initials.toUpperCase()}
      {src && <img key={src} src={src} alt="" loading="lazy" decoding="async"
        onError={(event) => { event.currentTarget.hidden = true; }} />}
    </span>
  );
}
