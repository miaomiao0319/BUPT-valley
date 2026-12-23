import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { campusMaterials, createExterior } from './CampusBuildings';

describe('CampusBuildings collision integrity', () => {
  beforeAll(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillStyle: '',
      font: '',
      textAlign: 'center',
      textBaseline: 'middle',
      fillRect: vi.fn(),
      fillText: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('public building has continuous stairs-to-landing collision sealed to back wall and all 6 portico columns', () => {
    const materials = campusMaterials();
    const w = 48;
    const d = 30;
    const { collision } = createExterior('public', w, d, '公共教学楼', materials);

    // 1. Top landing terrace collider at full height 2.08, flush from back wall (-0.015d) to top step (0.194d)
    const landing = collision.find(
      (c) =>
        Math.abs(c.x - w * 0.14) < 0.01 &&
        Math.abs(c.width - w * 0.37) < 0.01 &&
        Math.abs(c.height - 2.08) < 0.01 &&
        c.depth > d * 0.18,
    );
    expect(landing).toBeDefined();
    const landingFront = landing!.z + landing!.depth / 2;
    const landingBack = landing!.z - landing!.depth / 2;
    expect(landingFront).toBeGreaterThanOrEqual(d * 0.194);
    expect(landingBack).toBeLessThanOrEqual(-d * 0.015 + 0.001);

    // 2. All 6 front portico columns have independent colliders
    const porticoColumns = collision.filter(
      (c) =>
        Math.abs(c.z - d * 0.462) < 0.01 &&
        Math.abs(c.width - 0.64) < 0.01 &&
        Math.abs(c.height - 11.98) < 0.01,
    );
    expect(porticoColumns).toHaveLength(6);
  });

  it('student, staff, activity, office, and design buildings include entrance column colliders', () => {
    const materials = campusMaterials();
    const w = 34;
    const d = 22;

    const studentCols = createExterior('student', w, d, '学生餐厅', materials).collision.filter(
      (c) => Math.abs(c.z - d * 0.419) < 0.01 && Math.abs(c.width - 0.49) < 0.01,
    );
    expect(studentCols).toHaveLength(2);

    const staffCols = createExterior('staff', w, d, '教工餐厅', materials).collision.filter(
      (c) => Math.abs(c.z - d * 0.42) < 0.01 && Math.abs(c.width - 0.36) < 0.01,
    );
    expect(staffCols).toHaveLength(2);

    const activityCols = createExterior(
      'activity',
      w,
      d,
      '学生活动中心',
      materials,
    ).collision.filter((c) => Math.abs(c.z - d * 0.25) < 0.01 && Math.abs(c.width - 0.41) < 0.01);
    expect(activityCols).toHaveLength(2);

    const officeCols = createExterior('office', w, d, '综合办公楼', materials).collision.filter(
      (c) => Math.abs(c.z - d * 0.458) < 0.01 && Math.abs(c.width - 0.38) < 0.01,
    );
    expect(officeCols).toHaveLength(2);

    const designPiers = createExterior('design', w, d, '数媒学院', materials).collision.filter(
      (c) => Math.abs(c.z - d * 0.414) < 0.01 && Math.abs(c.height - 13.7) < 0.01,
    );
    expect(designPiers).toHaveLength(2);
  });
});
