import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Trash2, Sparkles, ArrowUpDown, X, ArrowLeft } from 'lucide-react';
import { addCloudItem, deleteCloudItem } from '../utils/api';
import { formatDateRange, formatDateTimeFull } from '../utils/time';

const ICON_OPTIONS = ['✨', '💖', '🌙', '📞', '🐰', '🌳', '🎮', '🎬', '🍰', '✈️', '🎂', '💌'];
const LEGACY_BEAR_CP = 0x1f9f8;

function displayNodeIcon(icon) {
  if (!icon) return '✨';
  if (icon.codePointAt(0) === LEGACY_BEAR_CP) return '🐰';
  return icon;
}

export default function TimelineTab({
  profile,
  initialTimeline = [],
  customNodes = [],
  setCustomNodes,
  apiToken,
  onTriggerStarRain,
  onToast,
}) {
  const [reverseOrder, setReverseOrder] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [eggModal, setEggModal] = useState(null);

  const [form, setForm] = useState({
    dateMode: 'single', // 'single' | 'range'
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    timeTag: '',
    title: '',
    tag: '新的星光',
    icon: '✨',
    summary: '',
  });

  const modalHistoryPushedRef = useRef(false);

  const couple = profile?.couple || {};
  const heStoryName = couple.he?.storyName || '何树';
  const sheStoryName = couple.she?.storyName || '杨桐';
  const sheRealName = couple.she?.realName || sheStoryName;
  const sheCuteNick = couple.she?.nicknames?.[1] || sheStoryName;

  const pushModalHistory = useCallback(() => {
    if (!modalHistoryPushedRef.current) {
      try {
        window.history.pushState({ timelineModal: true }, '', window.location.href);
        modalHistoryPushedRef.current = true;
      } catch {
        // ignore
      }
    }
  }, []);

  const closeAllModals = useCallback(() => {
    setShowAdd(false);
    setEggModal(null);
    if (modalHistoryPushedRef.current) {
      modalHistoryPushedRef.current = false;
      try {
        window.history.back();
      } catch {
        // ignore
      }
    }
  }, []);

  const openAddModal = useCallback(() => {
    setShowAdd(true);
    pushModalHistory();
  }, [pushModalHistory]);

  const openEggModal = useCallback(
    (data) => {
      setEggModal(data);
      pushModalHistory();
    },
    [pushModalHistory]
  );

  // Lock background scroll & support phone Back button / Escape while modal is open
  useEffect(() => {
    if (!showAdd && !eggModal) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onPopState = () => {
      modalHistoryPushedRef.current = false;
      setShowAdd(false);
      setEggModal(null);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') closeAllModals();
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showAdd, eggModal, closeAllModals]);

  const mergedNodes = useMemo(() => {
    const all = [
      ...initialTimeline.map((n) => ({ ...n, isCustom: false })),
      ...customNodes.map((n) => ({ ...n, isCustom: true })),
    ];
    all.sort((a, b) => {
      const cmp = String(a.startDate || '').localeCompare(String(b.startDate || ''));
      if (cmp !== 0) return reverseOrder ? -cmp : cmp;
      return reverseOrder
        ? String(b.id || '').localeCompare(String(a.id || ''))
        : String(a.id || '').localeCompare(String(b.id || ''));
    });
    return all;
  }, [initialTimeline, customNodes, reverseOrder]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.startDate) {
      onToast?.('请至少填上标题和日期哦 ✨');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        endDate: form.dateMode === 'range' && form.endDate ? form.endDate : form.startDate,
        title: form.title.trim(),
        tag: form.tag.trim() || '甜蜜记录',
        summary: form.summary.trim(),
      };
      const res = await addCloudItem('timeline', payload, apiToken);
      if (res.items) setCustomNodes(res.items);
      else setCustomNodes((prev) => [res.item, ...prev]);

      closeAllModals();
      setForm({
        dateMode: 'single',
        startDate: new Date().toISOString().slice(0, 10),
        endDate: new Date().toISOString().slice(0, 10),
        timeTag: '',
        title: '',
        tag: '新的星光',
        icon: '✨',
        summary: '',
      });
      onTriggerStarRain?.();
      onToast?.('✨ 已把这颗新星星挂上星轨');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    const res = await deleteCloudItem('timeline', id, apiToken);
    if (res.items) setCustomNodes(res.items);
    else setCustomNodes((prev) => prev.filter((x) => x.id !== id));
    onToast?.('已轻轻收起这颗星星');
  };

  const renderEggButton = (node) => {
    if (node.egg === 'd_surname_alarm') {
      return (
        <button
          type="button"
          className="note-egg-btn"
          onClick={() => {
            onTriggerStarRain?.();
            openEggModal({
              title: '⏰ 12-15 06:54 · 九连 D 姓叫早闹钟',
              lines: [
                '起床啦，戴小姐',
                '起床啦，邓小姐',
                '起床啦，丁小姐',
                '起床啦，董小姐',
                '起床啦，杜小姐',
                '起床啦，段小姐',
                '起床啦，窦小姐',
                '起床啦，党小姐',
                '起床啦，狄小姐',
              ],
              punchline: `🎉 当晚 23:17 真相大白：全猜错啦，人家复姓（${sheRealName}）！`,
            });
          }}
        >
          ⏰ 点开九连 D 姓叫早闹钟
        </button>
      );
    }
    if (node.egg === 'ginseng_joke') {
      return (
        <button
          type="button"
          className="note-egg-btn"
          onClick={() =>
            openEggModal({
              title: '🌱 12-18 21:50 · 「拔出来瞅瞅」',
              lines: [
                `${sheStoryName}：「那个高高的是什么？」`,
                `${heStoryName}：「是人参，去年种的，今年长高了。」`,
                `${heStoryName}：「晚上它就缩地里去了，得养一千年才叫千年人参！」`,
                `${sheStoryName}：「你让你的参独活吗？这到底是啥啊！」`,
              ],
              punchline: `🏢 真相揭晓：那其实只是一幢高楼，把${sheCuteNick}整得一愣一愣的哈哈哈哈！`,
            })
          }
        >
          🌱 拔出来瞅瞅（千年人参彩蛋）
        </button>
      );
    }
    if (node.egg === 'star_rain') {
      return (
        <button
          type="button"
          className="note-egg-btn"
          onClick={() => {
            onTriggerStarRain?.();
            onToast?.('✨ 「你有没有发现，发好想你的时候，有小星星」——「对啊 好漂亮」');
          }}
        >
          ✨ 下一次「好想你」小星星雨
        </button>
      );
    }
    if (node.egg === 'wzry_win6') {
      return (
        <button
          type="button"
          className="note-egg-btn"
          onClick={() => {
            onTriggerStarRain?.();
            onToast?.(`🏆 绑定王者恋人关系 · ${sheStoryName}帅气豪取六连胜！✨`);
          }}
        >
          🏆 点亮王者恋人 · 六连胜星光
        </button>
      );
    }
    return null;
  };

  return (
    <div className="page-wrap">
      <section className="page-hero">
        <div className="page-hero-row">
          <div>
            <h2 className="page-heading">
              <Sparkles size={19} color="#ffe27a" />
              <span>相遇星轨 · 我们的故事时间轴</span>
            </h2>
            <p className="page-sub">
              已点亮 {mergedNodes.length} 颗星光节点 · 随时把新的心动日子挂上紫色星轨 ✨
            </p>
          </div>

          <div className="page-actions">
            <button type="button" className="btn-ghost" onClick={() => setReverseOrder((v) => !v)}>
              <ArrowUpDown size={14} />
              <span>{reverseOrder ? '最新在前' : '从初遇看起'}</span>
            </button>
            <button type="button" className="btn-primary" onClick={openAddModal}>
              <Plus size={16} />
              <span>添一颗新星星</span>
            </button>
          </div>
        </div>
      </section>

      {/* Hand-drawn Star-Orbit Note Cards */}
      <div className="page-tl-rail">
        {mergedNodes.map((node) => {
          const icon = displayNodeIcon(node.icon);
          return (
            <article key={node.id} className="note-polaroid">
              <span className="note-tape" aria-hidden="true" />
              <div className="note-orbit-dot" aria-hidden="true">
                {icon}
              </div>
              <span className="note-stamp-mark" aria-hidden="true">
                ✦
              </span>

              <div className="note-polaroid-head">
                <div className="chip-row" style={{ alignItems: 'center' }}>
                  <span className="ribbon-date">{formatDateRange(node)}</span>
                  {node.timeTag && <span className="ribbon-soft">{node.timeTag}</span>}
                  <span className="ribbon-tag">
                    {icon} {node.tag || '星光'}
                  </span>
                  {node.dateMode === 'range' && node.endDate !== node.startDate && (
                    <span className="ribbon-soft">连续星光</span>
                  )}
                </div>

                {node.isCustom && (
                  <button
                    type="button"
                    className="icon-pill-btn"
                    style={{ minHeight: 30, minWidth: 30, padding: '0 8px' }}
                    onClick={() => handleDelete(node.id)}
                    title="收起这颗星星"
                  >
                    <Trash2 size={13} color="#ff9eb5" />
                  </button>
                )}
              </div>

              <h3 className="note-polaroid-title">{node.title}</h3>
              <p className="note-polaroid-body">{node.summary}</p>
              {node.isCustom && (node.timeStr || node.createdAt) && (
                <div className="note-polaroid-recorded">
                  🕒 记录于 {formatDateTimeFull(node.timeStr || node.createdAt)}
                </div>
              )}

              {renderEggButton(node)}
            </article>
          );
        })}
      </div>

      {/* Add Node Modal (Compact layout + smooth touch scroll + prominent Back button) */}
      {showAdd && (
        <div className="modal-backdrop" onClick={closeAllModals}>
          <div className="page-modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="page-modal-head">
              <button type="button" className="page-modal-back-btn" onClick={closeAllModals}>
                <ArrowLeft size={15} />
                <span>返回</span>
              </button>
              <h3 className="page-heading" style={{ fontSize: 17 }}>
                ✨ 往星轨挂一颗新星星
              </h3>
              <button type="button" className="icon-pill-btn" onClick={closeAllModals} aria-label="关闭">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
              <div className="page-modal-body">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <span className="page-field-label" style={{ margin: 0 }}>
                    记录方式
                  </span>
                  <div style={{ display: 'flex', gap: 7 }}>
                    <button
                      type="button"
                      className={`filter-pill ${form.dateMode === 'single' ? 'is-active' : ''}`}
                      onClick={() => setForm((f) => ({ ...f, dateMode: 'single' }))}
                    >
                      单天节点
                    </button>
                    <button
                      type="button"
                      className={`filter-pill ${form.dateMode === 'range' ? 'is-active' : ''}`}
                      onClick={() => setForm((f) => ({ ...f, dateMode: 'range' }))}
                    >
                      连续日期区间
                    </button>
                  </div>
                </div>

                <div className="page-modal-grid">
                  <div>
                    <label className="page-field-label">
                      {form.dateMode === 'range' ? '开始日期' : '日期'}
                    </label>
                    <input
                      type="date"
                      className="field-input page-compact-input"
                      value={form.startDate}
                      onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
                      required
                    />
                  </div>
                  {form.dateMode === 'range' ? (
                    <div>
                      <label className="page-field-label">结束日期</label>
                      <input
                        type="date"
                        className="field-input page-compact-input"
                        value={form.endDate}
                        min={form.startDate}
                        onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
                        required
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="page-field-label">具体时段（选填）</label>
                      <input
                        type="text"
                        className="field-input page-compact-input"
                        placeholder="如：晚 22:00 / 周末"
                        value={form.timeTag}
                        onChange={(e) => setForm((f) => ({ ...f, timeTag: e.target.value }))}
                      />
                    </div>
                  )}
                </div>

                <div className="page-modal-grid">
                  <div>
                    <label className="page-field-label">节点标题</label>
                    <input
                      type="text"
                      className="field-input page-compact-input"
                      placeholder="例如：第一次奔现见面 / 看跨年烟花"
                      value={form.title}
                      onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                      required
                    />
                  </div>
                  <div>
                    <label className="page-field-label">小标签</label>
                    <input
                      type="text"
                      className="field-input page-compact-input"
                      placeholder="如：奔现 / 纪念日 / 连麦"
                      value={form.tag}
                      onChange={(e) => setForm((f) => ({ ...f, tag: e.target.value }))}
                    />
                  </div>
                </div>

                <div>
                  <label className="page-field-label">小印章图标</label>
                  <div className="page-icon-grid">
                    {ICON_OPTIONS.map((ic) => (
                      <button
                        key={ic}
                        type="button"
                        className={`page-icon-chip ${form.icon === ic ? 'is-active' : ''}`}
                        onClick={() => setForm((f) => ({ ...f, icon: ic }))}
                      >
                        {ic}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="page-field-label">故事详情</label>
                  <textarea
                    className="field-textarea page-compact-textarea"
                    rows={3}
                    placeholder="把这一天或这几天的开心瞬间写下来吧…"
                    value={form.summary}
                    onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
                  />
                </div>
              </div>

              <div className="page-modal-foot">
                <button type="button" className="btn-ghost" onClick={closeAllModals}>
                  ← 返回
                </button>
                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? '挂上星轨中…' : '点亮这颗星星 ✨'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Node Easter Egg Modal */}
      {eggModal && (
        <div className="modal-backdrop" onClick={closeAllModals}>
          <div className="page-modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="page-modal-head">
              <button type="button" className="page-modal-back-btn" onClick={closeAllModals}>
                <ArrowLeft size={15} />
                <span>返回</span>
              </button>
              <h3 className="page-heading" style={{ fontSize: 16 }}>
                {eggModal.title}
              </h3>
              <button type="button" className="icon-pill-btn" onClick={closeAllModals} aria-label="关闭">
                <X size={16} />
              </button>
            </div>
            <div className="page-modal-body">
              <div className="note-letter-paper" style={{ marginTop: 0 }}>
                {eggModal.lines.map((l, i) => (
                  <div key={i}>{l}</div>
                ))}
              </div>
              <p style={{ margin: '6px 0 0', fontSize: 14, color: 'var(--heart-soft)', fontWeight: 600 }}>
                {eggModal.punchline}
              </p>
            </div>
            <div className="page-modal-foot">
              <button type="button" className="btn-primary" onClick={closeAllModals}>
                ← 返回星轨
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
