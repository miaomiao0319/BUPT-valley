import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { GameApplication } from './GameApplication';
import { sites } from '../world/CampusLayout';
import './CampusPreview.css';
import { PrototypeIntegration } from './PrototypeIntegration';

export function App() {
  const container = useRef<HTMLDivElement>(null);
  const app = useRef<GameApplication | null>(null);
  const [application, setApplication] = useState<GameApplication | null>(null);
  const mode = useSyncExternalStore(
    application?.subscribeMode ?? (() => () => {}),
    application?.getMode ?? (() => 'EXPLORING'),
    () => 'EXPLORING',
  );
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [siteId, setSiteId] = useState('teaching');
  const [view, setView] = useState('校园总览');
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
  const toggle = () => {
    app.current?.setMode(mode === 'PAUSED' ? 'EXPLORING' : 'PAUSED');
  };
  return (
    <main className="campus-shell">
      <div ref={container} className="campus-view" aria-label="世界场景" />
      <header className="campus-header">
        <div>
          <h1>邮苑物语 · 场景原型</h1>
          <p>沙河校区 · {view}</p>
        </div>
        <button onClick={toggle}>{mode === 'PAUSED' ? '继续' : '暂停'}</button>
      </header>
      <nav className="campus-navigation" aria-label="校区视角">
        <select
          aria-label="选择建筑"
          value={siteId}
          onChange={(event) => setSiteId(event.target.value)}
        >
          <optgroup label="照片参考外观">
            {sites
              .filter((site) => site.kind)
              .map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                </option>
              ))}
          </optgroup>
          <optgroup label="地图轮廓占位">
            {sites
              .filter((site) => !site.kind)
              .map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                </option>
              ))}
          </optgroup>
        </select>
        <button
          disabled={!ready}
          onClick={() => {
            app.current?.visit(siteId);
            const site = sites.find((item) => item.id === siteId)!;
            setView(site.name + (site.kind ? '' : '（占位）'));
          }}
        >
          查看建筑
        </button>
        <button
          disabled={!ready}
          onClick={() => {
            app.current?.showOverview();
            setView('校园总览');
          }}
        >
          全校总览
        </button>
      </nav>
      {error && (
        <p className="campus-error" role="alert">
          {error}
        </p>
      )}
      {application && <PrototypeIntegration application={application} />}
      <p className="campus-controls">
        <span>
          <kbd>WASD / 方向键</kbd>移动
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
