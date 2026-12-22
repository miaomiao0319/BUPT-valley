import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { PET_CATALOG } from '../world/PetCatalog';
import { PetVariantLegendBadge, PetVariantMapIcon } from './PetMapIcons';

afterEach(() => {
  cleanup();
});

describe('PetMapIcons', () => {
  test('renders distinct SVG map pins and legend badges for all 8 pet variants', () => {
    expect(PET_CATALOG).toHaveLength(8);
    for (const spec of PET_CATALOG) {
      const { container } = render(
        <div>
          <svg>
            <PetVariantMapIcon
              variantId={spec.variantId}
              x={900}
              y={800}
              following={spec.species === 'cat'}
              label={spec.name}
            />
          </svg>
          <PetVariantLegendBadge variantId={spec.variantId} />
        </div>,
      );
      const pin = container.querySelector(`[data-pet-variant="${spec.variantId}"]`);
      expect(pin).not.toBeNull();
      expect(pin?.getAttribute('aria-label')).toBe(spec.name);
      expect(container.querySelector('.pet-map-legend-badge')).not.toBeNull();
      cleanup();
    }
  });
});
