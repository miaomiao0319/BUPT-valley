import { useState } from 'react';
import {
  PLAYER_AVATARS,
  type PlayerAvatarId,
  type PlayerGender,
} from '../world/PlayerAvatarCatalog';
import { Avatar3DPreview } from './Avatar3DPreview';
import { AvatarPortrait } from './NewGameSetupModal';

export function AvatarSwitchModal({
  currentBaseModelId,
  currentOutfitId = 'default',
  onSelect,
  onClose,
}: {
  currentBaseModelId: string;
  currentOutfitId?: string;
  onSelect: (baseModelId: PlayerAvatarId) => { ok: boolean; message: string };
  onClose: () => void;
}) {
  const initialAvatar =
    PLAYER_AVATARS.find((item) => item.id === currentBaseModelId) ?? PLAYER_AVATARS[0]!;
  const [genderTab, setGenderTab] = useState<PlayerGender>(initialAvatar.gender);
  const [selectedId, setSelectedId] = useState<PlayerAvatarId>(initialAvatar.id);
  const [feedback, setFeedback] = useState('');

  const visibleAvatars = PLAYER_AVATARS.filter((item) => item.gender === genderTab);
  const selectedAvatar =
    PLAYER_AVATARS.find((item) => item.id === selectedId) ?? PLAYER_AVATARS[0]!;

  function switchGenderTab(gender: PlayerGender) {
    setGenderTab(gender);
    if (selectedAvatar.gender !== gender) {
      const first = PLAYER_AVATARS.find((item) => item.gender === gender);
      if (first) setSelectedId(first.id);
    }
  }

  function handleConfirm() {
    const result = onSelect(selectedId);
    setFeedback(result.message);
  }

  return (
    <div
      className="account-cloud-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="更换角色形象"
    >
      <div className="account-cloud-modal">
        <header className="account-cloud-modal-header">
          <div>
            <h2>更换角色形象</h2>
            <p>免费切换 6 款校园基础形象，保留当前服装、宠物、资源、时间与课程进度。</p>
          </div>
          <div className="account-cloud-modal-actions">
            <button type="button" className="account-cloud-btn" onClick={onClose}>
              关闭
            </button>
          </div>
        </header>

        <div className="account-cloud-modal-body">
          <section className="account-cloud-card" aria-label="形象列表">
            <div className="setup-section-head">
              <span className="setup-avatar-heading">
                当前选择：{selectedAvatar.name} · {selectedAvatar.styleTitle}
              </span>
              <div className="setup-gender-tabs" role="tablist" aria-label="角色性别分类">
                <button
                  type="button"
                  role="tab"
                  aria-selected={genderTab === 'female'}
                  className={`setup-chip${genderTab === 'female' ? ' active' : ''}`}
                  onClick={() => switchGenderTab('female')}
                >
                  女生形象（3）
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={genderTab === 'male'}
                  className={`setup-chip${genderTab === 'male' ? ' active' : ''}`}
                  onClick={() => switchGenderTab('male')}
                >
                  男生形象（3）
                </button>
              </div>
            </div>

            <div className="avatar-switch-layout">
              <div className="avatar-switch-stage">
                <Avatar3DPreview
                  baseModelId={selectedAvatar.id}
                  outfitId={currentOutfitId}
                  className="avatar-3d-preview avatar-switch-3d"
                  ariaLabel={`${selectedAvatar.name} 3D模型预览`}
                />
                <div className="avatar-switch-stage-info">
                  <strong>{selectedAvatar.name}</strong>
                  <span>{selectedAvatar.styleTitle}</span>
                </div>
              </div>
              <div className="setup-avatar-grid" role="radiogroup" aria-label="可选角色形象">
                {visibleAvatars.map((avatar) => {
                  const active = avatar.id === selectedId;
                  return (
                    <button
                      key={avatar.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={`setup-avatar-card${active ? ' active' : ''}`}
                      onClick={() => setSelectedId(avatar.id)}
                    >
                      <AvatarPortrait spec={avatar} outfitId={currentOutfitId} />
                      <div className="setup-avatar-meta">
                        <strong>{avatar.name}</strong>
                        <span className="setup-avatar-style">{avatar.styleTitle}</span>
                        <div className="setup-avatar-tags">
                          {avatar.tags.map((tag) => (
                            <span key={tag}>{tag}</span>
                          ))}
                        </div>
                        <p>{avatar.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {feedback && (
              <p role="status" className="account-cloud-banner">
                {feedback}
              </p>
            )}
          </section>

          <div className="setup-footer">
            <button type="button" className="account-cloud-btn" onClick={handleConfirm}>
              确认更换形象
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
