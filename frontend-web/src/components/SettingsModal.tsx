import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { checkHealth } from '../api/syncClient';
import type { ConnectionMode } from '../types/planner';

interface SettingsModalProps {
  backendUrl: string;
  serverId: string;
  connectionMode: ConnectionMode;
  onClose: () => void;
  onSaveBackendUrl: (nextUrl: string) => Promise<void>;
  onSwitchToDemo: () => void;
}

export function SettingsModal({
  backendUrl,
  serverId,
  connectionMode,
  onClose,
  onSaveBackendUrl,
  onSwitchToDemo,
}: SettingsModalProps) {
  const [urlDraft, setUrlDraft] = useState(backendUrl);
  const [probeState, setProbeState] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleTest = async () => {
    setProbeState('正在探测 /api/health …');
    try {
      const ok = await checkHealth(urlDraft.trim());
      setProbeState(ok ? '连接成功：后端健康检查返回 UP' : '连接异常：未返回 UP');
    } catch {
      setProbeState('无法连接到该地址（请检查后端是否启动或跨域设置）');
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveBackendUrl(urlDraft);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="连接与同步设置">
      <div className="modal-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.25rem' }}>
            同步与后端设置
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭设置弹窗">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.85rem' }}>
            <span style={{ fontWeight: 600 }}>后端服务地址（留空默认走同源 /api 代理）</span>
            <input
              type="text"
              className="modal-input"
              placeholder="例如 http://127.0.0.1:8080 或留空"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
            />
          </label>

          <div
            style={{
              padding: '10px 12px',
              borderRadius: 'var(--radius-sm)',
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-subtle)',
              fontSize: '0.8rem',
              color: 'var(--text-secondary)',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            <div>
              当前模式：
              <strong>
                {connectionMode === 'connected'
                  ? '实时同步后端'
                  : connectionMode === 'demo'
                    ? '本地示例模式'
                    : '未连接'}
              </strong>
            </div>
            <div>服务端 Sync ID：{serverId || '暂无'}</div>
            <div>日历计算时区：Asia/Shanghai</div>
          </div>

          {probeState && (
            <div style={{ fontSize: '0.82rem', color: 'var(--accent-indigo)' }}>{probeState}</div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn-secondary" onClick={() => void handleTest()}>
                测试连通性
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  onSwitchToDemo();
                  onClose();
                }}
              >
                载入示例数据
              </button>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn-secondary" onClick={onClose}>
                取消
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? '连接中…' : '保存并同步'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
