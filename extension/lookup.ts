/** Word lookup from open APIs that allow programmatic access. Only the word itself is sent. */
export interface Lookup {
  word: string;
  ipa?: string;
  audio?: string;
  defs: { pos: string; text: string }[];
  thai?: string;
  examples: string[];
  related: string[];
  /** which sources answered */
  from: string[];
}

const CACHE_KEY = 'lookups';
const clean = (w: string) => w.replace(/\s*\(.*\)/, '').trim().toLowerCase();

function escapeRe(x: string) { return x.replace(/[^a-z0-9' ]/gi, ' ').trim(); }

async function getJson(url: string, ms = 8000): Promise<any> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw new Error(String(r.status));
    return await r.json();
  } finally { clearTimeout(t); }
}

export async function lookupWord(raw: string): Promise<Lookup> {
  const word = clean(raw);
  const cache = ((await chrome.storage.local.get(CACHE_KEY))[CACHE_KEY] ?? {}) as Record<string, Lookup>;
  if (cache[word]) return cache[word];
  const q = encodeURIComponent(word);
  const [dict, th, ex, rel] = await Promise.allSettled([
    getJson(`https://api.dictionaryapi.dev/api/v2/entries/en/${q}`),
    getJson(`https://api.mymemory.translated.net/get?q=${q}&langpair=en|th`),
    getJson(`https://tatoeba.org/en/api_v0/search?from=eng&query=${q}&sort=relevance`),
    getJson(`https://api.datamuse.com/words?ml=${q}&max=6`),
  ]);
  const out: Lookup = { word, defs: [], examples: [], related: [], from: [] };
  if (dict.status === 'fulfilled' && Array.isArray(dict.value) && dict.value[0]) {
    const e = dict.value[0];
    out.ipa = e.phonetic || e.phonetics?.find((p: any) => p.text)?.text;
    out.audio = e.phonetics?.find((p: any) => p.audio)?.audio || undefined;
    for (const m of e.meanings ?? []) for (const d of (m.definitions ?? []).slice(0, 1)) out.defs.push({ pos: m.partOfSpeech, text: d.definition });
    out.defs = out.defs.slice(0, 3);
    if (out.defs.length) out.from.push('Free Dictionary API (Wiktionary, CC BY-SA)');
  }
  if (th.status === 'fulfilled') {
    const t = th.value?.responseData?.translatedText;
    if (t && !/MYMEMORY|QUERY LENGTH/i.test(t)) { out.thai = t; out.from.push('MyMemory'); }
  }
  if (ex.status === 'fulfilled') {
    const w = new RegExp('(^|[^a-z])' + escapeRe(word), 'i');
    out.examples = (ex.value?.results ?? []).map((r: any) => String(r.text)).filter((s: string) => w.test(s) && s.length < 110).slice(0, 3);
    if (out.examples.length) out.from.push('Tatoeba (CC BY)');
  }
  if (rel.status === 'fulfilled') {
    out.related = (rel.value ?? []).map((r: any) => String(r.word)).slice(0, 6);
    if (out.related.length) out.from.push('Datamuse');
  }
  if (out.from.length) {
    const keys = Object.keys(cache);
    if (keys.length > 200) delete cache[keys[0]];
    cache[word] = out;
    await chrome.storage.local.set({ [CACHE_KEY]: cache });
  }
  return out;
}
