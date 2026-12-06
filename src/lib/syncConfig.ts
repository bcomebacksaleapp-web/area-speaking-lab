// Pure helper (no DOM / Firebase imports) so it can be unit-tested in Node.
export function parseFirebaseConfig(text: string): { ok: true; cfg: Record<string, string> } | { ok: false; error: string } {
  if (/private_key|service_account/i.test(text)) return { ok: false, error: 'นี่คือไฟล์ Service account (สิทธิ์แอดมิน) ห้ามนำมาใช้ — ให้ใช้ค่า Config ของเว็บแอปจาก Project settings › Your apps › SDK setup แทน' };
  const cfg: Record<string, string> = {};
  for (const m of text.matchAll(/["']?(\w+)["']?\s*:\s*["']([^"']+)["']/g)) cfg[m[1]] = m[2];
  const missing = ['apiKey', 'authDomain', 'projectId', 'appId'].filter((k) => !cfg[k]);
  if (missing.length) return { ok: false, error: `ไม่พบค่า: ${missing.join(', ')} — คัดลอก firebaseConfig ทั้งก้อนจาก Firebase Console` };
  return { ok: true, cfg };
}

