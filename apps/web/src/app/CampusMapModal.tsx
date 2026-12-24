import { useState } from 'react';
import {
  futureParcels,
  lake,
  lawns,
  mapBounds,
  mapScale,
  roads,
  sites,
  sports,
  type CampusSite,
} from '../world/CampusLayout';
import { getPetVariantSpec, type PetVariantId } from '../world/PetCatalog';
import { PET_SLOT_IDS, type PetRuntimeState, type PetSlotId } from '../world/PetSystem';
import { PetVariantLegendBadge, PetVariantMapIcon } from './PetMapIcons';

// Curated labels keep dense dormitory and college groups legible at overview scale.
const mapLabels: { x: number; y: number; lines: string[]; accent?: boolean }[] = [
  { x: 418, y: 424, lines: ['运动场'] },
  { x: 673, y: 295, lines: ['雁北园', 'D2 / E 区'] },
  { x: 673, y: 468, lines: ['雁北园', 'A / B / C / D1'] },
  { x: 895, y: 310, lines: ['风味餐厅'] },
  { x: 895, y: 505, lines: ['教工餐厅'] },
  { x: 1089, y: 310, lines: ['综合办公楼'] },
  { x: 1089, y: 502, lines: ['学生活动中心'] },
  { x: 1400, y: 444, lines: ['沙河图书馆'], accent: true },
  { x: 1785, y: 286, lines: ['网络空间安全学院'] },
  { x: 1702, y: 552, lines: ['数字媒体与', '设计艺术学院'] },
  { x: 1852, y: 546, lines: ['自动化与', '智能工程学院'] },
  { x: 670, y: 830, lines: ['雁南园', 'S1 / S2 / S3'] },
  { x: 670, y: 1052, lines: ['雁南园', 'S4 / S5'] },
  { x: 675, y: 1236, lines: ['雁南园 S6'] },
  { x: 994, y: 826, lines: ['公共教学楼'], accent: true },
  { x: 1402, y: 828, lines: ['教学实验综合楼'], accent: true },
  { x: 1766, y: 755, lines: ['智慧教学楼 S1'] },
  { x: 1770, y: 905, lines: ['人文 / 马克思主义学院'] },
  { x: 1765, y: 1058, lines: ['工程实验楼 S3'] },
  { x: 1770, y: 1236, lines: ['理学院'] },
  { x: 922, y: 1208, lines: ['学生餐厅'], accent: true },
  { x: 165, y: 632, lines: ['基建处'] },
  { x: 1086, y: 204, lines: ['医务室'] },
];

type BuildingStyle = { fill: string; stroke: string };

function buildingStyleFor(site: CampusSite): BuildingStyle {
  if (site.kind === 'library') return { fill: '#b35b46', stroke: '#fff7ec' };
  if (site.kind === 'student' || site.kind === 'staff' || site.id === 'flavor') {
    return { fill: '#d89042', stroke: '#fff8ec' };
  }
  if (site.kind === 'dorm' || site.kind === 'south-dorm') {
    return { fill: '#698e8d', stroke: '#f5fbfa' };
  }
  if (
    site.kind === 'office' ||
    site.kind === 'activity' ||
    site.id === 'clinic' ||
    site.id === 'works'
  ) {
    return { fill: '#8c9678', stroke: '#f8faf2' };
  }
  if (site.kind) {
    return { fill: '#c67159', stroke: '#fff7f2' };
  }
  return { fill: '#9db1a6', stroke: '#f3f7f4' };
}

export type CampusEventMarker = {
  id: string;
  locationId: string;
  day: number;
  startsAt: number;
  expiresAt: number;
  active: boolean;
  remainingMinutes: number;
};

export type CampusMapModalProps = {
  position: [number, number, number] | null;
  cameraYaw: number;
  petStates: Partial<Record<PetSlotId, PetRuntimeState>> | null;
  petVariants: Partial<Record<PetSlotId, PetVariantId>>;
  eventMarkers?: readonly CampusEventMarker[];
  onClose: () => void;
};

function markerCoordinates(locationId: string): readonly [number, number] | null {
  const alias =
    locationId === 'dorm' ? 'north-dorm-a' : locationId === 'cafeteria' ? 'flavor' : locationId;
  const site =
    sites.find((s) => s.id === alias) ??
    (alias === 'flavor' ? sites.find((s) => s.id === 'student') : undefined);
  return site ? site.approach : null;
}

export function CampusMapModal({
  position,
  cameraYaw,
  petStates,
  petVariants,
  eventMarkers = [],
  onClose,
}: CampusMapModalProps) {
  // Default to upright North-Up campus map so the map never appears tilted unexpectedly.
  const [alignToView, setAlignToView] = useState(false);

  const cx = (mapBounds[0] + mapBounds[2]) / 2;
  const cy = (mapBounds[1] + mapBounds[3]) / 2;
  const viewW = mapBounds[2] - mapBounds[0];
  const viewH = mapBounds[3] - mapBounds[1];

  // Camera forward in 3D (X, Z) is (-sin(yaw), -cos(yaw)).
  // Rotating the North-Up map by (+yaw) aligns camera forward straight UP (-Y in SVG).
  const mapRotateDeg = alignToView ? (cameraYaw * 180) / Math.PI : 0;
  const playerHeadingDeg = (-cameraYaw * 180) / Math.PI;

  const mainRoad = roads[0]!;
  const sportsW = sports[2] - sports[0];
  const sportsH = sports[3] - sports[1];
  const trackCx = sports[0] + sportsW * 0.37;
  const trackCy = sports[1] + sportsH * 0.42;

  const playerMapX = position ? position[0] / mapScale + 1025 : null;
  const playerMapY = position ? position[2] / mapScale + 753.5 : null;

  return (
    <div className="campus-map-overlay">
      <div className="campus-map-card">
        <div className="campus-map-topbar">
          <div>
            <h2>沙河校区 · 校园地图</h2>
            <p className="campus-map-subtitle">
              {alignToView
                ? '当前为「跟随视角」模式：W 前进朝上，D 向右朝右，与实际行走方向一致'
                : '当前为「标准地图」模式：上北下南、左西右东，蓝色扇形指示当前朝向'}
            </p>
          </div>
          <div className="campus-map-actions">
            <button
              type="button"
              className="campus-map-mode-btn"
              onClick={() => setAlignToView((prev) => !prev)}
            >
              {alignToView ? '切换为上北下南' : '切换为跟随视角'}
            </button>
            <button type="button" onClick={onClose}>
              关闭地图
            </button>
          </div>
        </div>
        <svg
          viewBox={`${mapBounds[0]} ${mapBounds[1]} ${viewW} ${viewH}`}
          role="img"
          aria-label="校园地图和当前位置"
        >
          <defs>
            <linearGradient id="campus-bg-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#e7efd9" />
              <stop offset="100%" stopColor="#d8e6c8" />
            </linearGradient>
            <linearGradient id="campus-lake-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#89c5d9" />
              <stop offset="100%" stopColor="#69a9c2" />
            </linearGradient>
            <radialGradient id="player-fov-grad" cx="50%" cy="100%" r="100%">
              <stop offset="0%" stopColor="#2c84d8" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#2c84d8" stopOpacity="0.04" />
            </radialGradient>
          </defs>

          {/* Outer parchment frame */}
          <rect
            x={mapBounds[0]}
            y={mapBounds[1]}
            width={viewW}
            height={viewH}
            fill="url(#campus-bg-grad)"
            rx="18"
          />

          <g transform={`rotate(${mapRotateDeg} ${cx} ${cy})`}>
            {/* Subtle campus coordinate grid */}
            {Array.from({ length: 8 }, (_, idx) => {
              const gx = mapBounds[0] + ((idx + 1) * viewW) / 9;
              return (
                <line
                  key={`gx-${idx}`}
                  x1={gx}
                  y1={mapBounds[1]}
                  x2={gx}
                  y2={mapBounds[3]}
                  stroke="#9ab18e"
                  strokeOpacity="0.16"
                  strokeWidth="2"
                />
              );
            })}
            {Array.from({ length: 5 }, (_, idx) => {
              const gy = mapBounds[1] + ((idx + 1) * viewH) / 6;
              return (
                <line
                  key={`gy-${idx}`}
                  x1={mapBounds[0]}
                  y1={gy}
                  x2={mapBounds[2]}
                  y2={gy}
                  stroke="#9ab18e"
                  strokeOpacity="0.16"
                  strokeWidth="2"
                />
              );
            })}

            {/* Future / reserved campus parcels */}
            {futureParcels.map((rect, index) => (
              <rect
                key={`parcel-${index}`}
                x={rect[0]}
                y={rect[1]}
                width={rect[2] - rect[0]}
                height={rect[3] - rect[1]}
                rx="10"
                fill="#e2dcb8"
                stroke="#c2ba91"
                strokeWidth="3"
                strokeDasharray="12 8"
              />
            ))}

            {/* Campus lawns & green belts */}
            {lawns.map((rect, index) => (
              <rect
                key={`lawn-${index}`}
                x={rect[0]}
                y={rect[1]}
                width={rect[2] - rect[0]}
                height={rect[3] - rect[1]}
                rx="10"
                fill="#b4d489"
                stroke="#90b467"
                strokeWidth="2.5"
              />
            ))}

            {/* Sidewalks under roads */}
            {roads.map((road, index) => (
              <rect
                key={`walk-${index}`}
                x={road[0] - 6}
                y={road[1] - 6}
                width={road[2] - road[0] + 12}
                height={road[3] - road[1] + 12}
                rx="6"
                fill="#d2d7cc"
              />
            ))}

            {/* Asphalt roads */}
            {roads.map((road, index) => (
              <rect
                key={`road-${index}`}
                x={road[0]}
                y={road[1]}
                width={road[2] - road[0]}
                height={road[3] - road[1]}
                rx="4"
                fill="#8e9896"
              />
            ))}

            {/* Main avenue dashed center divider & crosswalks */}
            <line
              x1={mainRoad[0] + 24}
              y1={(mainRoad[1] + mainRoad[3]) / 2}
              x2={mainRoad[2] - 24}
              y2={(mainRoad[1] + mainRoad[3]) / 2}
              stroke="#f2d382"
              strokeWidth="4"
              strokeDasharray="20 16"
              strokeLinecap="round"
            />
            {[549, 791, 991, 1202, 1604, 1938].map((crossX) => (
              <g key={`cross-${crossX}`}>
                {[-12, -4, 4, 12].map((dy) => (
                  <rect
                    key={dy}
                    x={crossX - 42}
                    y={(mainRoad[1] + mainRoad[3]) / 2 + dy - 1.5}
                    width="18"
                    height="3"
                    fill="#f4f5ee"
                    opacity="0.88"
                  />
                ))}
              </g>
            ))}

            {/* Campus Lake with shoreline rim */}
            <polygon
              points={lake.map(([x, z]) => `${x},${z}`).join(' ')}
              fill="url(#campus-lake-grad)"
              stroke="#5b96ad"
              strokeWidth="5"
              strokeLinejoin="round"
            />
            <path
              d="M 1110 1046 Q 1185 1036 1265 1045"
              fill="none"
              stroke="#d5f1f8"
              strokeWidth="3.5"
              strokeLinecap="round"
              opacity="0.7"
            />

            {/* Sports complex: plaza, 400m running track, soccer pitch, 5 basketball courts */}
            <rect
              x={sports[0]}
              y={sports[1]}
              width={sportsW}
              height={sportsH}
              rx="18"
              fill="#d2d5c9"
              stroke="#a8b2a2"
              strokeWidth="3"
            />
            <ellipse
              cx={trackCx}
              cy={trackCy}
              rx={sportsW * 0.34}
              ry={sportsH * 0.38}
              fill="#c87b5e"
              stroke="#f5efe6"
              strokeWidth="4"
            />
            <ellipse
              cx={trackCx}
              cy={trackCy}
              rx={sportsW * 0.25}
              ry={sportsH * 0.29}
              fill="#7db662"
              stroke="#f5efe6"
              strokeWidth="3"
            />
            <rect
              x={trackCx - sportsW * 0.17}
              y={trackCy - sportsH * 0.2}
              width={sportsW * 0.34}
              height={sportsH * 0.4}
              fill="none"
              stroke="#f7f9f2"
              strokeWidth="2.5"
            />
            <line
              x1={trackCx - sportsW * 0.17}
              y1={trackCy}
              x2={trackCx + sportsW * 0.17}
              y2={trackCy}
              stroke="#f7f9f2"
              strokeWidth="2.5"
            />
            <circle
              cx={trackCx}
              cy={trackCy}
              r="14"
              fill="none"
              stroke="#f7f9f2"
              strokeWidth="2.5"
            />
            {Array.from({ length: 5 }, (_, idx) => (
              <rect
                key={`court-${idx}`}
                x={sports[0] + sportsW * 0.74}
                y={sports[1] + 24 + idx * 56}
                width={sportsW * 0.2}
                height="44"
                rx="4"
                fill="#4d918a"
                stroke="#f2f6f0"
                strokeWidth="2.5"
              />
            ))}

            {/* Buildings with subtle depth shadow & architectural cues */}
            {sites.map((site) => {
              const style = buildingStyleFor(site);
              return (
                <g key={site.id}>
                  {site.outline.map((rect, index) => (
                    <g key={index}>
                      <rect
                        x={rect[0] + 6}
                        y={rect[1] + 6}
                        width={rect[2] - rect[0]}
                        height={rect[3] - rect[1]}
                        rx="6"
                        fill="#1a312c"
                        opacity="0.16"
                      />
                      <rect
                        x={rect[0]}
                        y={rect[1]}
                        width={rect[2] - rect[0]}
                        height={rect[3] - rect[1]}
                        rx="6"
                        fill={style.fill}
                        stroke={style.stroke}
                        strokeWidth="4"
                      />
                    </g>
                  ))}
                  {/* Signature circular glass drum silhouette on Shahe Library */}
                  {site.kind === 'library' && (
                    <g>
                      <circle
                        cx="1396"
                        cy="444"
                        r="72"
                        fill="#6fa8be"
                        stroke="#f6f9fa"
                        strokeWidth="5"
                      />
                      <circle
                        cx="1396"
                        cy="444"
                        r="44"
                        fill="#a4cfdf"
                        stroke="#eef6f8"
                        strokeWidth="2.5"
                        opacity="0.85"
                      />
                    </g>
                  )}
                  {/* Highlighted walkable entrance door marker on Student Canteen */}
                  {site.kind === 'student' && (
                    <rect
                      x="946"
                      y="1140"
                      width="28"
                      height="11"
                      rx="3"
                      fill="#0ea672"
                      stroke="#ffffff"
                      strokeWidth="2.5"
                    />
                  )}
                </g>
              );
            })}

            {/* Counter-rotated crisp pill-backed labels so names always stay horizontal */}
            {mapLabels.map((label) => {
              const maxLen = Math.max(...label.lines.map((line) => line.length));
              const pillW = Math.max(76, maxLen * 21 + 20);
              const pillH = label.lines.length * 24 + 10;
              return (
                <g
                  key={`${label.x}-${label.y}`}
                  transform={`translate(${label.x} ${label.y}) rotate(${-mapRotateDeg})`}
                >
                  <rect
                    x={-pillW / 2}
                    y={-18}
                    width={pillW}
                    height={pillH}
                    rx="10"
                    fill={label.accent ? '#fffaf0' : '#f7faf2'}
                    fillOpacity="0.9"
                    stroke={label.accent ? '#c97b4b' : '#96a893'}
                    strokeWidth={label.accent ? '2.5' : '1.8'}
                  />
                  <text x="0" y="0" className="campus-map-label" textAnchor="middle">
                    {label.lines.map((line, index) => (
                      <tspan key={line} x="0" dy={index === 0 ? 0 : 23}>
                        {line}
                      </tspan>
                    ))}
                  </text>
                </g>
              );
            })}

            {/* Pets (counter-rotated so icons stay upright) */}
            {petStates &&
              PET_SLOT_IDS.map((slotId) => {
                const pet = petStates[slotId];
                const variantId = petVariants[slotId];
                if (!pet?.visible || !variantId) return null;
                const spec = getPetVariantSpec(variantId);
                const px = pet.position[0] / mapScale + 1025;
                const py = pet.position[2] / mapScale + 753.5;
                return (
                  <g
                    key={slotId}
                    transform={`translate(${px} ${py}) rotate(${-mapRotateDeg}) translate(${-px} ${-py})`}
                  >
                    <PetVariantMapIcon
                      variantId={variantId}
                      x={px}
                      y={py}
                      following={pet.following}
                      label={`${spec.name}${pet.following ? '（跟随中）' : ''}`}
                    />
                  </g>
                );
              })}

            {/* Active campus location event markers (non-spoiler) */}
            {eventMarkers
              .filter((marker) => marker.active)
              .map((marker) => {
                const coords = markerCoordinates(marker.locationId);
                if (!coords) return null;
                const [mx, my] = coords;
                return (
                  <g
                    key={marker.id}
                    transform={`translate(${mx} ${my - 28}) rotate(${-mapRotateDeg})`}
                    aria-label={`校园事件标记（剩余 ${Math.max(0, marker.remainingMinutes)} 分钟）`}
                  >
                    <circle r="22" fill="#f59e0b" fillOpacity="0.28" />
                    <circle r="15" fill="#d97706" stroke="#fffbeb" strokeWidth="3.5" />
                    <text
                      x="0"
                      y="6"
                      textAnchor="middle"
                      fontSize="20"
                      fontWeight="900"
                      fill="#ffffff"
                    >
                      !
                    </text>
                  </g>
                );
              })}

            {/* Player marker + live camera FOV cone */}
            {playerMapX !== null && playerMapY !== null && (
              <g
                transform={`translate(${playerMapX} ${playerMapY})`}
                aria-label="当前位置"
                className="campus-map-marker"
              >
                {/* Live view-direction cone */}
                <g transform={`rotate(${playerHeadingDeg})`}>
                  <path d="M 0 0 L -46 -98 A 108 108 0 0 1 46 -98 Z" fill="url(#player-fov-grad)" />
                  <polygon
                    points="0,-34 -11,-12 0,-18 11,-12"
                    fill="#2c84d8"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                  />
                </g>
                <g transform={`rotate(${-mapRotateDeg})`}>
                  <circle r="15" fill="#cb6246" stroke="#fff9e9" strokeWidth="4.5" />
                  <circle r="5" fill="#fff9e9" />
                </g>
              </g>
            )}
          </g>

          {/* Compass Rose (always rotates with the map so N points to true campus North) */}
          <g transform={`translate(${mapBounds[2] - 88} ${mapBounds[1] + 88})`}>
            <circle r="52" fill="#fdfbf4" fillOpacity="0.94" stroke="#7e9484" strokeWidth="3.5" />
            <g transform={`rotate(${mapRotateDeg})`}>
              <polygon points="0,-34 -10,0 10,0" fill="#c84b38" />
              <polygon points="0,34 -10,0 10,0" fill="#7c8f88" />
              <circle r="5" fill="#fdfbf4" stroke="#2f453f" strokeWidth="2" />
              <text x="0" y="-38" textAnchor="middle" fontSize="18" fontWeight="800" fill="#b93e2c">
                北
              </text>
            </g>
          </g>
        </svg>
        <p className="campus-map-legend">
          <span className="campus-map-legend-item">
            <span className="campus-map-dot campus-map-dot-player" aria-hidden="true" />{' '}
            当前位置与朝向
          </span>
          <span className="campus-map-legend-item">
            <span className="campus-map-swatch" style={{ background: '#c67159' }} /> 教学楼
          </span>
          <span className="campus-map-legend-item">
            <span className="campus-map-swatch" style={{ background: '#6fa8be' }} /> 图书馆
          </span>
          <span className="campus-map-legend-item">
            <span className="campus-map-swatch" style={{ background: '#d89042' }} />{' '}
            食堂（绿标门可进）
          </span>
          <span className="campus-map-legend-item">
            <span className="campus-map-swatch" style={{ background: '#698e8d' }} /> 宿舍区
          </span>
          {eventMarkers.some((m) => m.active) && (
            <span className="campus-map-legend-item">
              <span className="campus-map-swatch" style={{ background: '#d97706' }} /> 校园事件（
              {eventMarkers.filter((m) => m.active).length} 处进行中）
            </span>
          )}
          {PET_SLOT_IDS.map((slotId) => {
            const variantId = petVariants[slotId];
            if (!variantId) return null;
            const spec = getPetVariantSpec(variantId);
            const following = petStates?.[slotId]?.following ?? false;
            return (
              <span key={slotId} className="campus-map-legend-item">
                <PetVariantLegendBadge variantId={variantId} />
                {spec.name}
                {following ? '（跟随中）' : ''}
              </span>
            );
          })}
        </p>
      </div>
    </div>
  );
}
