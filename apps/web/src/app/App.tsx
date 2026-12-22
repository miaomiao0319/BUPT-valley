import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent } from 'react';
import { GameApplication } from './GameApplication';
import { sites, mapBounds, mapScale, roads, lake, sports } from '../world/CampusLayout';
import { getPetVariantSpec, type PetVariantId } from '../world/PetCatalog';
import { PET_IDS, type PetRuntimeState } from '../world/PetSystem';
import type { PetId } from '../world/PetVisual';
import { PetVariantLegendBadge, PetVariantMapIcon } from './PetMapIcons';
import './CampusPreview.css';
import { PrototypeIntegration } from './PrototypeIntegration';

// Curated labels keep dense dormitory and college groups legible at overview scale.
const mapLabels: { x: number; y: number; lines: string[] }[] = [
  { x: 420, y: 420, lines: ['运动场'] },
  { x: 673, y: 295, lines: ['雁北园', 'D2 / E 区'] },
  { x: 673, y: 465, lines: ['雁北园', 'A / B / C / D1 区'] },
  { x: 895, y: 300, lines: ['风味餐厅'] },
  { x: 895, y: 505, lines: ['教工餐厅'] },
  { x: 1089, y: 300, lines: ['综合办公楼'] },
  { x: 1089, y: 502, lines: ['学生活动中心'] },
  { x: 1406, y: 410, lines: ['图书馆'] },
  { x: 1785, y: 286, lines: ['网络空间安全学院'] },
  { x: 1705, y: 548, lines: ['数字媒体与', '设计艺术学院'] },
  { x: 1855, y: 546, lines: ['自动化与', '智能工程学院'] },
  { x: 670, y: 815, lines: ['雁南园', 'S1 / S2 / S3'] },
  { x: 670, y: 1052, lines: ['雁南园', 'S4 / S5'] },
  { x: 670, y: 1238, lines: ['S6 区'] },
  { x: 994, y: 835, lines: ['公共教学楼'] },
  { x: 1402, y: 815, lines: ['教学实验综合楼'] },
  { x: 1766, y: 755, lines: ['智慧教学楼 S1'] },
  { x: 1770, y: 905, lines: ['人文 / 马克思主义学院'] },
  { x: 1765, y: 1058, lines: ['工程实验楼 S3'] },
  { x: 1770, y: 1242, lines: ['理学院'] },
  { x: 922, y: 1208, lines: ['学生餐厅'] },
  { x: 165, y: 650, lines: ['基建处'] },
  { x: 1090, y: 206, lines: ['医务室'] },
];

export function App({
  debug = import.meta.env.DEV && new URLSearchParams(window.location.search).get('debug') === '1',
}: { debug?: boolean } = {}) {
  const container = useRef<HTMLDivElement>(null);
  const app = useRef<GameApplication | null>(null);
  const [application, setApplication] = useState<GameApplication | null>(null);
  const mode = useSyncExternalStore(
    application?.subscribeMode ?? (() => () => {}),
    application?.getMode ?? (() => 'EXPLORING'),
    () => 'EXPLORING',
  );
  const focusPaused = useSyncExternalStore(
    application?.subscribeFocusPause ?? (() => () => {}),
    application?.isFocusPaused ?? (() => false),
    () => false,
  );
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [firstPerson, setFirstPerson] = useState(false);
  const [position, setPosition] = useState<[number, number, number] | null>(null);
  const [petStates, setPetStates] = useState<Record<PetId, PetRuntimeState> | null>(null);
  const [petVariants, setPetVariants] = useState<Record<PetId, PetVariantId>>({
    cat: 'cat-ginger',
    dog: 'dog-shiba',
  });
  useEffect(() => {
    if (!mapOpen || !application) return;
    const update = () => {
      setPosition(application.getWorldSnapshot()?.position ?? null);
      setPetStates(application.getPetStates?.() ?? null);
      if (application.getPetVariants) setPetVariants(application.getPetVariants());
    };
    update();
    const timer = window.setInterval(update, 150);
    return () => window.clearInterval(timer);
  }, [mapOpen, application]);
  useEffect(() => {
    const application = new GameApplication();
    app.current = application;
    let active = true;
    if (container.current)
      void application
        .initialize(container.current)
        .then(() => {
          if (active) {
            setApplication(application);
            setReady(true);
          }
        })
        .catch(() => {
          if (active) setError('场景初始化失败，请刷新页面重试。');
        });
    return () => {
      active = false;
      app.current = null;
      application.dispose();
    };
  }, []);
  const toggle = (event: MouseEvent<HTMLButtonElement>) => {
    app.current?.setMode(mode === 'PAUSED' ? 'EXPLORING' : 'PAUSED');
    event.currentTarget.blur();
  };
  return (
    <main className="campus-shell">
      <div ref={container} className="campus-view" aria-label="世界场景" />
      <header className="campus-header">
        <div>
          <h1>{debug ? '邮苑物语 · 场景原型' : '邮苑物语'}</h1>
          <p>沙河校区 · {firstPerson ? '第一人称' : '第三人称'}</p>
        </div>
        <button disabled={mode !== 'EXPLORING' && mode !== 'PAUSED'} onClick={toggle}>
          {mode === 'PAUSED' ? '继续' : '暂停'}
        </button>
      </header>
      <nav className="campus-navigation" aria-label="校区视角">
        <button
          disabled={!ready || (mode !== 'EXPLORING' && mode !== 'PAUSED')}
          onClick={() => {
            app.current?.setFirstPerson(!firstPerson);
            setFirstPerson(!firstPerson);
          }}
        >
          {firstPerson ? '第三人称' : '第一人称'}
        </button>
        <button
          disabled={!ready || (mode !== 'EXPLORING' && mode !== 'PAUSED')}
          onClick={() => {
            app.current?.setMapOpen(true);
            setMapOpen(true);
          }}
        >
          全校总览
        </button>
      </nav>
      {mapOpen && (
        <div className="campus-map-overlay">
          <div className="campus-map-card">
            <button
              onClick={() => {
                app.current?.setMapOpen(false);
                setMapOpen(false);
              }}
            >
              关闭地图
            </button>
            <h2>沙河校区 · 校园地图</h2>
            <svg
              viewBox={`${mapBounds[0]} ${mapBounds[1]} ${mapBounds[2] - mapBounds[0]} ${mapBounds[3] - mapBounds[1]}`}
              role="img"
              aria-label="校园地图和当前位置"
            >
              <rect
                x={mapBounds[0]}
                y={mapBounds[1]}
                width={mapBounds[2] - mapBounds[0]}
                height={mapBounds[3] - mapBounds[1]}
                fill="#dfead3"
              />
              {roads.map((road, index) => (
                <rect
                  key={index}
                  x={road[0]}
                  y={road[1]}
                  width={road[2] - road[0]}
                  height={road[3] - road[1]}
                  fill="#aeb7ad"
                />
              ))}
              <polygon points={lake.map(([x, z]) => `${x},${z}`).join(' ')} fill="#86bdcf" />
              <rect
                x={sports[0]}
                y={sports[1]}
                width={sports[2] - sports[0]}
                height={sports[3] - sports[1]}
                rx="70"
                fill="#c78668"
              />
              {sites.map((site) => (
                <g key={site.id}>
                  {site.outline.map((rect, index) => (
                    <rect
                      key={index}
                      x={rect[0]}
                      y={rect[1]}
                      width={rect[2] - rect[0]}
                      height={rect[3] - rect[1]}
                      fill={site.kind ? '#b76f60' : '#a7b8ad'}
                      stroke="#fff"
                      strokeWidth="4"
                    />
                  ))}
                </g>
              ))}
              {mapLabels.map((label) => (
                <text
                  key={`${label.x}-${label.y}`}
                  x={label.x}
                  y={label.y}
                  className="campus-map-label"
                  textAnchor="middle"
                >
                  {label.lines.map((line, index) => (
                    <tspan key={line} x={label.x} dy={index === 0 ? 0 : 23}>
                      {line}
                    </tspan>
                  ))}
                </text>
              ))}
              {petStates &&
                PET_IDS.map((petId) => {
                  const pet = petStates[petId];
                  if (!pet?.visible) return null;
                  const variantId = petVariants[petId];
                  const spec = getPetVariantSpec(variantId);
                  return (
                    <PetVariantMapIcon
                      key={petId}
                      variantId={variantId}
                      x={pet.position[0] / mapScale + 1025}
                      y={pet.position[2] / mapScale + 753.5}
                      following={pet.following}
                      label={`${spec.name}${pet.following ? '（跟随中）' : ''}`}
                    />
                  );
                })}
              {position && (
                <g
                  transform={`translate(${position[0] / mapScale + 1025} ${position[2] / mapScale + 753.5})`}
                  aria-label="当前位置"
                  className="campus-map-marker"
                >
                  <ellipse rx="16" ry="6" fill="#173f3b" opacity="0.2" />
                  <path
                    d="M 0 -52 C -14 -52 -21 -42 -21 -31 C -21 -19 -9 -9 0 0 C 9 -9 21 -19 21 -31 C 21 -42 14 -52 0 -52 Z"
                    fill="#cb6246"
                    stroke="#fff9e9"
                    strokeWidth="4"
                  />
                  <circle cy="-32" r="7" fill="#fff9e9" />
                </g>
              )}
            </svg>
            <p className="campus-map-legend">
              <span className="campus-map-legend-item">
                <span aria-hidden="true">◆</span> 当前位置
              </span>
              {PET_IDS.map((petId) => {
                const variantId = petVariants[petId];
                const spec = getPetVariantSpec(variantId);
                const following = petStates?.[petId]?.following ?? false;
                return (
                  <span key={petId} className="campus-map-legend-item">
                    <PetVariantLegendBadge variantId={variantId} />
                    {spec.name}
                    {following ? '（跟随中）' : ''}
                  </span>
                );
              })}
            </p>
          </div>
        </div>
      )}
      {error && (
        <p className="campus-error" role="alert">
          {error}
        </p>
      )}
      {application && <PrototypeIntegration debug={debug} application={application} />}
      {focusPaused && (
        <div
          className="focus-pause-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="focus-pause-title"
        >
          <div className="focus-pause-card">
            <h2 id="focus-pause-title">游戏已暂停</h2>
            <p>返回游戏后，点击继续。离开期间不会推进游戏时间。</p>
            <button onClick={() => application?.resumeAfterFocusLoss()}>继续游戏</button>
          </div>
        </div>
      )}
      <p className="campus-controls">
        <span>
          <kbd>WASD / 方向键</kbd>
          {firstPerson ? '前后移动 / 左右转向' : '移动'}
        </span>
        <span>
          <kbd>拖动</kbd>转动视角
        </span>
        <span>
          <kbd>滚轮</kbd>拉近 / 拉远
        </span>
      </p>
    </main>
  );
}
