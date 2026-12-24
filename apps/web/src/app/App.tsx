import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent } from 'react';
import { GameApplication } from './GameApplication';
import { type PetVariantId } from '../world/PetCatalog';
import { type PetRuntimeState, type PetSlotId } from '../world/PetSystem';
import { CampusMapModal } from './CampusMapModal';
import './CampusPreview.css';
import { PrototypeIntegration } from './PrototypeIntegration';

const EMPTY_EVENT_MARKERS: ReturnType<GameApplication['getEventMarkers']> = [];
const NOOP_SUBSCRIBE = () => () => {};

export function App({
  debug = import.meta.env.DEV && new URLSearchParams(window.location.search).get('debug') === '1',
}: { debug?: boolean } = {}) {
  const container = useRef<HTMLDivElement>(null);
  const app = useRef<GameApplication | null>(null);
  const [application, setApplication] = useState<GameApplication | null>(null);
  const mode = useSyncExternalStore(
    application?.subscribeMode ?? NOOP_SUBSCRIBE,
    application?.getMode ?? (() => 'EXPLORING'),
    () => 'EXPLORING',
  );
  const focusPaused = useSyncExternalStore(
    application?.subscribeFocusPause ?? NOOP_SUBSCRIBE,
    application?.isFocusPaused ?? (() => false),
    () => false,
  );
  const eventMarkers = useSyncExternalStore(
    application?.subscribeEventMarkers ?? NOOP_SUBSCRIBE,
    application?.getEventMarkers ?? (() => EMPTY_EVENT_MARKERS),
    () => EMPTY_EVENT_MARKERS,
  );
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [firstPerson, setFirstPerson] = useState(false);
  const [position, setPosition] = useState<[number, number, number] | null>(null);
  const [cameraYaw, setCameraYaw] = useState(0);
  const [petStates, setPetStates] = useState<Partial<Record<PetSlotId, PetRuntimeState>> | null>(
    null,
  );
  const [petVariants, setPetVariants] = useState<Partial<Record<PetSlotId, PetVariantId>>>({
    cat: 'cat-ginger',
    dog: 'dog-shiba',
  });
  useEffect(() => {
    if (!mapOpen || !application) return;
    const update = () => {
      setPosition(application.getWorldSnapshot()?.position ?? null);
      setCameraYaw(application.getCameraYaw?.() ?? 0);
      setPetStates(application.getAllPetStates?.() ?? application.getPetStates?.() ?? null);
      if (application.getAllPetVariants) setPetVariants(application.getAllPetVariants());
      else if (application.getPetVariants) setPetVariants(application.getPetVariants());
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
          <p>沙河校区 · {firstPerson ? '第一视角' : '第三视角'}</p>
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
          {firstPerson ? '第三视角' : '第一视角'}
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
        <CampusMapModal
          position={position}
          cameraYaw={cameraYaw}
          petStates={petStates}
          petVariants={petVariants}
          eventMarkers={eventMarkers}
          onClose={() => {
            app.current?.setMapOpen(false);
            setMapOpen(false);
          }}
        />
      )}
      {application && <PrototypeIntegration application={application} debug={debug} />}
      {focusPaused && (
        <div className="focus-pause-overlay" role="dialog" aria-label="游戏已暂停">
          <div className="focus-pause-card">
            <h2>游戏已暂停</h2>
            <p>检测到窗口失焦，已自动暂停游戏进度。</p>
            <button onClick={() => app.current?.resumeAfterFocusLoss()}>继续游戏</button>
          </div>
        </div>
      )}
      {error && (
        <p className="campus-error" role="alert">
          {error}
        </p>
      )}
      <p className="campus-controls">
        <span>
          <kbd>W A S D / 方向键</kbd>移动
        </span>
        <span>
          <kbd>拖拽</kbd>转动视角
        </span>
        <span>
          <kbd>滚轮</kbd>缩放
        </span>
        <span>
          <kbd>E</kbd>建筑交互
        </span>
      </p>
    </main>
  );
}
