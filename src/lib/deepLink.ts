/**
 * Deep link from SITE VOCAB: …/area-speaking-lab/#practice=<scenarioId>&words=formwork,slump%20test
 * Opens that scenario straight away and shows "today's words" to use while answering.
 */
export interface DeepLink { scenario: string; words: string[] }

export function parseDeepLink(hash: string): DeepLink | null {
  const h = hash.replace(/^#/, '');
  if (!h.includes('practice=')) return null;
  const p = new URLSearchParams(h);
  const scenario = (p.get('practice') ?? '').trim();
  if (!/^[\w-]{1,80}$/.test(scenario)) return null;
  const words = (p.get('words') ?? '')
    .split(',')
    .map((w) => w.trim())
    .filter((w) => w && w.length <= 60)
    .slice(0, 12);
  return { scenario, words };
}

/** words (or a 5-letter stem of each word in them, so "excavating" counts for "excavation") found in the spoken/typed text */
export function usedWords(words: string[], text: string): string[] {
  const t = ` ${text.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ')} `;
  return words.filter((w) => {
    const parts = w.toLowerCase().split(/[\s-]+/).filter(Boolean);
    return parts.length > 0 && parts.every((p) => t.includes(` ${p.length > 5 ? p.slice(0, 5) : p}`));
  });
}
