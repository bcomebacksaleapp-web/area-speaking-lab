// Bundle today's AREA speaking clips into one .m4a, host it on Firebase Hosting, return {url, durationMs}.
// Hosting keeps only files from the last KEEP_DAYS days (older ones are left out of each new release).
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { gzipSync } from "node:zlib";

const KEEP_DAYS = 30;
const MAX_SEC = 180; // cap per day: keep the latest takes
const API = "https://firebasehosting.googleapis.com/v1beta1";

const run = (cmd, args) => execFileSync(cmd, args, { stdio: ["ignore", "pipe", "pipe"] }).toString();
const dur = (f) => parseFloat(run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f])) || 0;

/** clips: [{file}] in play order → path of the bundled m4a (or null) */
export function bundle(files, dir) {
  // files: [path | {file, label}] — normalise each clip to 16 kHz mono wav, measure, keep newest that fit in MAX_SEC
  const wavs = [];
  files.forEach((it, i) => {
    const f = typeof it === "string" ? it : it.file, label = typeof it === "string" ? "" : it.label || "";
    const w = join(dir, `c${i}.wav`);
    try { run("ffmpeg", ["-y", "-v", "error", "-i", f, "-ac", "1", "-ar", "16000", "-af", "loudnorm=I=-18:TP=-2", w]); wavs.push({ w, s: dur(w), label }); }
    catch (e) { console.error(`ข้ามคลิปที่แปลงไม่ได้: ${f}`); }
  });
  const keep = []; let tot = 0;
  for (const c of wavs.slice().reverse()) { if (c.s < 0.5) continue; if (tot + c.s > MAX_SEC && keep.length) break; keep.unshift(c); tot += c.s; }
  if (!keep.length) return null;
  const beep = join(dir, "beep.wav");
  run("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "sine=frequency=880:duration=0.25", "-af", "afade=t=out:st=0.15:d=0.1,volume=0.4", "-ac", "1", "-ar", "16000", beep]);
  const gap = join(dir, "gap.wav");
  run("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "anullsrc=r=16000:cl=mono", "-t", "0.4", gap]);
  const list = join(dir, "list.txt");
  writeFileSync(list, keep.flatMap((c, i) => [...(i ? [gap, beep, gap] : [beep, gap]), c.w]).map((p) => `file '${p}'`).join("\n"));
  const out = join(dir, "day.m4a");
  run("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", list, "-t", String(MAX_SEC + 30), "-c:a", "aac", "-b:a", "48k", "-ac", "1", "-ar", "24000", "-movflags", "+faststart", out]);
  // start time of each kept clip inside the bundle (beep 0.25 s + gap 0.4 s before the first, gap+beep+gap between)
  const gs = dur(gap), bs = dur(beep); let t = bs + gs;
  const parts = keep.map((c, i) => { if (i) t += gs + bs + gs; const r = { label: c.label, start: t, sec: c.s }; t += c.s; return r; });
  return { file: out, clips: keep.length, sec: dur(out), parts };
}

async function token(admin) {
  const t = await admin.app().options.credential.getAccessToken();
  return t.access_token;
}
async function api(tok, method, url, body, raw) {
  const r = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${tok}`, ...(raw ? { "Content-Type": "application/octet-stream" } : { "Content-Type": "application/json" }) },
    body: raw ? body : body ? JSON.stringify(body) : undefined,
  });
  const txt = await r.text();
  if (!r.ok) {
    const hint = r.status === 403 ? " → เพิ่มสิทธิ์ 'Firebase Hosting Admin' ให้ service account ใน Google Cloud IAM"
      : r.status === 404 ? " → เปิด Firebase Console › Hosting แล้วกด Get started หนึ่งครั้งเพื่อสร้างเว็บ area-lab"
      : "";
    throw new Error(`Hosting ${method} ${url.replace(API, "")} ${r.status}: ${txt.slice(0, 300)}${hint}`);
  }
  return txt ? JSON.parse(txt) : {};
}

/** upload `file` to Firebase Hosting keeping the last KEEP_DAYS days of files listed in the manifest doc */
export async function host(o) { return (await hostMany({ ...o, files: [{ file: o.file, ext: "m4a" }] }))[0]; }
/** upload several files [{file, ext}] in ONE Hosting release → https URLs (same order) */
export async function hostMany({ admin, db, uid, files: list, today, site }) {
  const tok = await token(admin);
  const ref = db.doc(`users/${uid}/meta/lineAudio`);
  const man = (await ref.get()).data()?.files ?? {};
  const cut = new Date(Date.now() + 7 * 3600e3 - KEEP_DAYS * 864e5).toISOString().slice(0, 10);
  const files = {}, blobs = {}, paths = [];
  for (const it of list) {
    const gz = gzipSync(readFileSync(it.file), { level: 9 });
    const hash = createHash("sha256").update(gz).digest("hex");
    const path = `/a/${today}-${randomBytes(12).toString("hex")}.${it.ext}`;
    files[path] = hash; blobs[hash] = gz; paths.push(path);
  }
  for (const [p, v] of Object.entries(man)) if (v.date >= cut) files[p] = v.hash;
  const ver = await api(tok, "POST", `${API}/sites/${site}/versions`, {
    config: { headers: [
      { glob: "/a/**", headers: { "Cache-Control": "public, max-age=2592000", "X-Robots-Tag": "noindex" } },
      { glob: "/a/*.m4a", headers: { "Content-Type": "audio/mp4" } },
    ] },
  });
  const pop = await api(tok, "POST", `${API}/${ver.name}:populateFiles`, { files });
  const need = new Set(pop.uploadRequiredHashes ?? []);
  for (const [h, gz] of Object.entries(blobs)) if (need.has(h)) { await api(tok, "POST", `${pop.uploadUrl}/${h}`, gz, true); need.delete(h); }
  if (need.size) console.log(`ไฟล์เก่า ${need.size} ไฟล์หายจาก Hosting แล้ว — ตัดออกจากรายการ`);
  await api(tok, "PATCH", `${API}/${ver.name}?update_mask=status`, { status: "FINALIZED" });
  await api(tok, "POST", `${API}/sites/${site}/releases?versionName=${encodeURIComponent(ver.name)}`, { message: `line media ${today}` });

  const next = {};
  for (const [p, h] of Object.entries(files)) if (!need.has(h)) next[p] = { hash: h, date: man[p]?.date ?? today };
  await ref.set({ files: next, updatedAt: new Date().toISOString() });
  return paths.map((p) => `https://${site}.web.app${p}`);
}

/** read today's clips from Firestore → local files in play order */
export async function fetchClips({ db, uid, today, dir }) {
  const snap = await db.collection(`users/${uid}/clips`).where("date", "==", today).get();
  const clips = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const files = [];
  for (const c of clips) {
    const parts = [];
    for (let n = 0; n < (c.parts || 0); n++) {
      const p = await db.doc(`users/${uid}/clipParts/${c.id}_${n}`).get();
      const d = p.data()?.data;
      if (!d) { parts.length = 0; break; }
      parts.push(Buffer.from(d.toUint8Array ? d.toUint8Array() : d));
    }
    if (!parts.length) continue;
    const ext = /webm/.test(c.mime) ? "webm" : /ogg/.test(c.mime) ? "ogg" : "m4a";
    const f = join(dir, `${c.id}.${ext}`);
    writeFileSync(f, Buffer.concat(parts));
    files.push({ file: f, area: { stage: c.stage, question: c.question || "" } });
  }
  return { files, sessions: new Set(clips.map((c) => c.sessionId)).size };
}

/** delete cloud clips: saved to the PC (archived) and older than KEEP_DAYS, or never saved and older than KEEP_UNSAVED days */
const KEEP_UNSAVED = 180;
export async function pruneCloud({ db, uid }) {
  const day = (n) => new Date(Date.now() + 7 * 3600e3 - n * 864e5).toISOString().slice(0, 10);
  const cut = day(KEEP_DAYS), hard = day(KEEP_UNSAVED);
  const old = await db.collection(`users/${uid}/clips`).where("date", "<", cut).get();
  let n = 0, waiting = 0;
  for (const d of old.docs) {
    const c = d.data();
    if (!c.archived && c.date >= hard) { waiting++; continue; }
    for (let i = 0; i < (c.parts || 0); i++) await db.doc(`users/${uid}/clipParts/${d.id}_${i}`).delete().catch(() => {});
    await d.ref.delete();
    n++;
  }
  if (waiting) console.log(`คลิปเกิน ${KEEP_DAYS} วัน ${waiting} คลิปยังไม่ได้บันทึกลงคอม — เก็บไว้ก่อน (เปิด AREA บนคอม › ตั้งค่า › เก็บเสียงฝึกพูดไว้ในคอม)`);
  return n;
}

/** demo: a few sample voices from the AREA repo (no Firebase needed for the clips) */
export function demoFiles() {
  const base = new URL("../public/tts_en/am_adam/", import.meta.url).pathname;
  return readdirSync(base).filter((f) => f.endsWith(".mp3")).slice(0, 3).map((f) => join(base, f));
}

export const tmp = () => mkdtempSync(join(tmpdir(), "line-audio-"));

/** word recordings from SITE VOCAB (vocabRec) and Oxford 3000 (oxRec): one doc per word, {audio: dataURL, updatedAt: ms} */
const dayOf = (ms) => new Date(ms + 7 * 3600e3).toISOString().slice(0, 10); // Asia/Bangkok
export async function fetchWordRecs({ db, uid, dir, sinceDays = 7 }) {
  const since = Date.now() - sinceDays * 86400e3;
  const out = [];
  for (const [col, app] of [["vocabRec", "site"], ["oxRec", "ox"]]) {
    const snap = await db.collection(`users/${uid}/${col}`).where("updatedAt", ">=", since).get();
    for (const d of snap.docs) {
      const x = d.data(), m = /^data:([^;,]*)[^,]*,(.*)$/s.exec(x.audio || "");
      if (!m) continue;
      const ext = /webm/.test(m[1]) ? "webm" : /ogg/.test(m[1]) ? "ogg" : /wav/.test(m[1]) ? "wav" : /mpeg|mp3/.test(m[1]) ? "mp3" : "m4a";
      const f = join(dir, `${col}_${d.id}.${ext}`);
      writeFileSync(f, Buffer.from(m[2], "base64"));
      out.push({ file: f, app, idx: +d.id, at: x.updatedAt, day: dayOf(x.updatedAt) });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}
