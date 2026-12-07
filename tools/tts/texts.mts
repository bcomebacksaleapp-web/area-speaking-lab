import { SCENARIOS } from '../../src/data/scenarios.ts';
import { VOCAB } from '../../src/data/vocab.ts';
import { ttsKey } from '../../src/lib/ttsKey.ts';
const set = new Map<string, string>();
for (const s of SCENARIOS) set.set(ttsKey(s.thai), s.thai);
for (const v of VOCAB) set.set(ttsKey(v.th), v.th);
console.log(JSON.stringify([...set].map(([k, t]) => ({ k, t }))));
