import { applyUpdate, dismissUpdate, useUpdateAvailable } from '../lib/update';

export function UpdateBanner() {
  const show = useUpdateAvailable();
  if (!show) return null;
  return (
    <div className="update-banner" role="status" aria-live="polite">
      <span>🆕 มีเวอร์ชันใหม่</span>
      <button className="btn primary" onClick={applyUpdate}>อัปเดต</button>
      <button className="btn ghost" onClick={dismissUpdate} aria-label="ปิดแจ้งเตือน">ภายหลัง</button>
    </div>
  );
}
