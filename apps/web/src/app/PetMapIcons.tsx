import type { PetVariantId } from '../world/PetCatalog';

/**
 * Distinct SVG portrait icons for all 8 campus pet breeds, rendered inside
 * circular map pins on the 2D campus overview map (全校总览).
 */
export function PetVariantMapIcon({
  variantId,
  x = 0,
  y = 0,
  following = false,
  label,
}: {
  variantId: PetVariantId;
  x?: number;
  y?: number;
  following?: boolean;
  label?: string;
}) {
  return (
    <g
      transform={`translate(${x} ${y})`}
      aria-label={label ?? variantId}
      data-pet-variant={variantId}
      className="campus-map-pet-marker"
    >
      {/* Ground drop shadow */}
      <ellipse rx="14" ry="5" fill="#173f3b" opacity="0.22" />
      {/* Pin tail */}
      <path d="M -8 -10 L 0 0 L 8 -10 Z" fill={following ? '#e2a336' : '#ffffff'} />
      {/* Outer badge ring */}
      <circle
        cy="-26"
        r="21"
        fill={following ? '#fff7df' : '#ffffff'}
        stroke={following ? '#e2a336' : '#325a52'}
        strokeWidth={following ? '4' : '3.2'}
      />
      {/* Breed portrait centered at (0, -26) */}
      <g transform="translate(0 -26)">
        <PetPortraitGlyph variantId={variantId} />
      </g>
      {following && (
        <circle cx="15" cy="-42" r="5.5" fill="#e2a336" stroke="#ffffff" strokeWidth="2" />
      )}
    </g>
  );
}

/**
 * Standalone inline SVG icon (for map legends or UI badges) matching the exact
 * portrait rendered inside campus map pins.
 */
export function PetVariantLegendBadge({ variantId }: { variantId: PetVariantId }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="-20 -20 40 40"
      aria-hidden="true"
      className="pet-map-legend-badge"
      style={{ verticalAlign: 'middle', flexShrink: 0 }}
    >
      <circle r="18" fill="#ffffff" stroke="#325a52" strokeWidth="2.5" />
      <PetPortraitGlyph variantId={variantId} />
    </svg>
  );
}

function PetPortraitGlyph({ variantId }: { variantId: PetVariantId }) {
  switch (variantId) {
    case 'cat-ginger':
      return (
        <>
          <polygon points="-12,-4 -10,-15 -3,-9" fill="#e39448" />
          <polygon points="12,-4 10,-15 3,-9" fill="#e39448" />
          <polygon points="-10,-6 -9,-12 -5,-8" fill="#f0b2b5" />
          <polygon points="10,-6 9,-12 5,-8" fill="#f0b2b5" />
          <ellipse rx="12" ry="10.5" cy="1" fill="#e39448" />
          {/* Tabby M stripes */}
          <path
            d="M -4 -8 L -4 -4 M 0 -9 L 0 -4 M 4 -8 L 4 -4"
            stroke="#b66024"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          {/* Cream cheeks */}
          <ellipse cx="-4.5" cy="5.5" rx="4.5" ry="3.2" fill="#f9efe0" />
          <ellipse cx="4.5" cy="5.5" rx="4.5" ry="3.2" fill="#f9efe0" />
          <circle cx="-4.5" cy="0.5" r="1.9" fill="#2b211b" />
          <circle cx="4.5" cy="0.5" r="1.9" fill="#2b211b" />
          <circle cx="-5.1" cy="-0.2" r="0.7" fill="#ffffff" />
          <circle cx="3.9" cy="-0.2" r="0.7" fill="#ffffff" />
          <polygon points="-2,3.5 2,3.5 0,5.5" fill="#e48990" />
          {/* Red collar + gold bell */}
          <rect x="-7" y="9.5" width="14" height="2.6" rx="1.2" fill="#c94543" />
          <circle cy="11.5" r="2.2" fill="#f2c95c" />
        </>
      );

    case 'cat-calico':
      return (
        <>
          <polygon points="-11,-4 -9,-15 -2,-9" fill="#363130" />
          <polygon points="11,-4 9,-15 2,-9" fill="#e58c42" />
          <ellipse rx="11.5" ry="10" cy="1" fill="#f8f3ea" />
          {/* Asymmetric calico patches */}
          <path d="M -11 -2 C -10 -9 -3 -10 -1 -4 C -4 -2 -8 -1 -11 -2 Z" fill="#363130" />
          <path d="M 11 -1 C 10 -8 4 -9 1 -4 C 4 -2 8 -1 11 -1 Z" fill="#e58c42" />
          <circle cx="-4.3" cy="1" r="2.1" fill="#428056" />
          <circle cx="4.3" cy="1" r="2.1" fill="#428056" />
          <circle cx="-4.3" cy="1" r="1.1" fill="#1b191d" />
          <circle cx="4.3" cy="1" r="1.1" fill="#1b191d" />
          <circle cx="-4.9" cy="0.3" r="0.65" fill="#ffffff" />
          <circle cx="3.7" cy="0.3" r="0.65" fill="#ffffff" />
          <polygon points="-1.8,4 1.8,4 0,5.8" fill="#e69199" />
          <rect x="-6.5" y="9.5" width="13" height="2.4" rx="1.2" fill="#5aa88c" />
        </>
      );

    case 'cat-tuxedo':
      return (
        <>
          <polygon points="-11,-4 -9,-15 -2,-9" fill="#2c2f36" />
          <polygon points="11,-4 9,-15 2,-9" fill="#2c2f36" />
          <ellipse rx="11.5" ry="10" cy="1" fill="#2c2f36" />
          {/* Crisp white inverted-V tuxedo muzzle */}
          <path d="M 0 0 L -8 9 Q 0 11.5 8 9 Z" fill="#f7f6f1" />
          <circle cx="-4.3" cy="0.5" r="2.1" fill="#dca73e" />
          <circle cx="4.3" cy="0.5" r="2.1" fill="#dca73e" />
          <circle cx="-4.3" cy="0.5" r="1.1" fill="#141418" />
          <circle cx="4.3" cy="0.5" r="1.1" fill="#141418" />
          <circle cx="-4.9" cy="-0.2" r="0.65" fill="#ffffff" />
          <circle cx="3.7" cy="-0.2" r="0.65" fill="#ffffff" />
          <polygon points="-1.8,4 1.8,4 0,5.8" fill="#dd858e" />
          {/* Navy bowtie */}
          <polygon points="-6,9.5 0,11.5 -6,13.5" fill="#365b82" />
          <polygon points="6,9.5 0,11.5 6,13.5" fill="#365b82" />
          <circle cy="11.5" r="1.6" fill="#233d59" />
        </>
      );

    case 'cat-ragdoll':
      return (
        <>
          <polygon points="-11,-4 -9,-15 -2,-9" fill="#5c4436" />
          <polygon points="11,-4 9,-15 2,-9" fill="#5c4436" />
          <ellipse rx="12.5" ry="10.5" cy="1.5" fill="#f5eee2" />
          {/* Seal-point diamond mask */}
          <ellipse rx="7.2" ry="5.6" cy="2" fill="#6b5040" />
          <circle cx="-4.3" cy="0.8" r="2.2" fill="#4592de" />
          <circle cx="4.3" cy="0.8" r="2.2" fill="#4592de" />
          <circle cx="-4.3" cy="0.8" r="1.1" fill="#182230" />
          <circle cx="4.3" cy="0.8" r="1.1" fill="#182230" />
          <circle cx="-4.9" cy="0.1" r="0.7" fill="#ffffff" />
          <circle cx="3.7" cy="0.1" r="0.7" fill="#ffffff" />
          <polygon points="-1.8,4 1.8,4 0,5.8" fill="#423027" />
          <rect x="-7" y="9.8" width="14" height="2.4" rx="1.2" fill="#8e6288" />
          <circle cy="11.8" r="1.9" fill="#fbf7ee" />
        </>
      );

    case 'dog-shiba':
      return (
        <>
          <polygon points="-12,-3 -10,-15 -3,-9" fill="#dc9347" />
          <polygon points="12,-3 10,-15 3,-9" fill="#dc9347" />
          <polygon points="-10,-5 -9,-12 -5,-8" fill="#f2d9c2" />
          <polygon points="10,-5 9,-12 5,-8" fill="#f2d9c2" />
          <ellipse rx="12" ry="10.5" cy="1" fill="#dc9347" />
          {/* Cream cheeks + urajiro lower face */}
          <path d="M -11 2 Q -6 0 0 2 Q 6 0 11 2 Q 10 11 0 11.5 Q -10 11 -11 2 Z" fill="#f9efdb" />
          {/* Iconic Shiba eyebrows (豆豆眉) */}
          <ellipse cx="-4.5" cy="-3.5" rx="2.2" ry="1.3" fill="#f9efdb" />
          <ellipse cx="4.5" cy="-3.5" rx="2.2" ry="1.3" fill="#f9efdb" />
          <circle cx="-4.5" cy="0.2" r="1.8" fill="#2a201c" />
          <circle cx="4.5" cy="0.2" r="1.8" fill="#2a201c" />
          <circle cx="-5.1" cy="-0.4" r="0.6" fill="#ffffff" />
          <circle cx="3.9" cy="-0.4" r="0.6" fill="#ffffff" />
          <ellipse cy="4.2" rx="2.5" ry="1.8" fill="#261f1e" />
          <ellipse cy="7.5" rx="2" ry="1.8" fill="#ea8592" />
          {/* Indigo bandana */}
          <polygon points="-7,10 7,10 0,14.5" fill="#2f5f82" />
        </>
      );

    case 'dog-corgi':
      return (
        <>
          {/* Iconic huge wide-set Corgi ears */}
          <polygon points="-10,-4 -15,-16 -3,-9" fill="#de9446" />
          <polygon points="10,-4 15,-16 3,-9" fill="#de9446" />
          <polygon points="-9,-5 -12.5,-13.5 -5,-8.5" fill="#f3bab9" />
          <polygon points="9,-5 12.5,-13.5 5,-8.5" fill="#f3bab9" />
          <ellipse rx="11.5" ry="9.8" cy="1.5" fill="#de9446" />
          {/* White forehead blaze + lower cheeks */}
          <rect x="-2.1" y="-8.5" width="4.2" height="10" rx="2" fill="#faf5e9" />
          <ellipse cy="6.2" rx="9.5" ry="5" fill="#faf5e9" />
          <circle cx="-4.6" cy="0.8" r="1.8" fill="#2b211d" />
          <circle cx="4.6" cy="0.8" r="1.8" fill="#2b211d" />
          <circle cx="-5.2" cy="0.2" r="0.6" fill="#ffffff" />
          <circle cx="4" cy="0.2" r="0.6" fill="#ffffff" />
          <ellipse cy="4.5" rx="2.4" ry="1.7" fill="#261f1f" />
          <rect x="-7" y="10" width="14" height="2.4" rx="1.2" fill="#c94740" />
        </>
      );

    case 'dog-retriever':
      return (
        <>
          {/* Soft drooping floppy ears */}
          <ellipse cx="-11.2" cy="2" rx="3.8" ry="8.2" fill="#c28d40" />
          <ellipse cx="11.2" cy="2" rx="3.8" ry="8.2" fill="#c28d40" />
          <ellipse rx="11" ry="10.2" cy="1" fill="#e3b568" />
          <ellipse cy="5.5" rx="6.5" ry="4.5" fill="#f7e1ad" />
          <circle cx="-4.3" cy="-0.4" r="1.9" fill="#2d2219" />
          <circle cx="4.3" cy="-0.4" r="1.9" fill="#2d2219" />
          <circle cx="-4.9" cy="-1" r="0.65" fill="#ffffff" />
          <circle cx="3.7" cy="-1" r="0.65" fill="#ffffff" />
          <ellipse cy="3.8" rx="2.8" ry="2" fill="#2e2320" />
          <ellipse cy="7.5" rx="2.1" ry="2" fill="#ea8592" />
          <rect x="-7" y="10" width="14" height="2.5" rx="1.2" fill="#7a482c" />
          <circle cy="12" r="1.9" fill="#eecc6c" />
        </>
      );

    case 'dog-husky':
    default:
      return (
        <>
          {/* Tall pointed wolf ears */}
          <polygon points="-10,-4 -10,-16 -2.5,-9" fill="#3e4650" />
          <polygon points="10,-4 10,-16 2.5,-9" fill="#3e4650" />
          <polygon points="-8.5,-5.5 -8.5,-13 -4,-8.5" fill="#f5f7f9" />
          <polygon points="8.5,-5.5 8.5,-13 4,-8.5" fill="#f5f7f9" />
          <ellipse rx="11.5" ry="10.2" cy="1" fill="#6b7580" />
          {/* Snowy mask + iconic 三把火 blaze */}
          <ellipse cy="4.2" rx="9.5" ry="6.8" fill="#f5f7f9" />
          <path d="M 0 -8 L -2 -2 L 2 -2 Z" fill="#f5f7f9" />
          <path d="M -5.5 -6.5 L -7 -2 L -3.5 -2 Z" fill="#f5f7f9" />
          <path d="M 5.5 -6.5 L 7 -2 L 3.5 -2 Z" fill="#f5f7f9" />
          {/* Icy blue eyes */}
          <circle cx="-4.4" cy="0.4" r="2.1" fill="#54c1ef" />
          <circle cx="4.4" cy="0.4" r="2.1" fill="#54c1ef" />
          <circle cx="-4.4" cy="0.4" r="1" fill="#182230" />
          <circle cx="4.4" cy="0.4" r="1" fill="#182230" />
          <circle cx="-5" cy="-0.3" r="0.65" fill="#ffffff" />
          <circle cx="3.8" cy="-0.3" r="0.65" fill="#ffffff" />
          <ellipse cy="4.8" rx="2.5" ry="1.8" fill="#25272c" />
          <rect x="-7" y="10" width="14" height="2.4" rx="1.2" fill="#dc6834" />
        </>
      );
  }
}
