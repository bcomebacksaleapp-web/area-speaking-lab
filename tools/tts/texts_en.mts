import { SCENARIOS } from '../../src/data/scenarios.ts';
import { VOCAB } from '../../src/data/vocab.ts';
import { ttsKey } from '../../src/lib/ttsKey.ts';
const set = new Map<string, string>();
const add = (t?: string) => { if (t && t.trim()) set.set(ttsKey(t), t); };
for (const s of SCENARIOS) { add(s.question); Object.values(s.sample).forEach(add); }
for (const v of VOCAB) { add(v.en); add(v.example); }
console.log(JSON.stringify([...set].map(([k, t]) => ({ k, t }))));
