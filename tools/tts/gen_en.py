import json, os, re, sys, numpy as np, lameenc, torch
torch.set_num_threads(int(os.environ.get("NT","8")))
from kokoro import KPipeline
VOICES = {"am_michael":("a","Michael (US)"), "am_adam":("a","Adam (US)"), "bm_george":("b","George (UK)"), "bm_lewis":("b","Lewis (UK)")}
texts = json.load(open("texts_en.json", encoding="utf-8"))
out = "../../public/tts_en"
def mp3(w, sr=24000):
    e = lameenc.Encoder(); e.set_bit_rate(32); e.set_in_sample_rate(sr); e.set_channels(1); e.set_quality(2)
    return e.encode((np.clip(w,-1,1)*32767).astype(np.int16).tobytes()) + e.flush()
pipes = {}
ONLY = sys.argv[1] if len(sys.argv) > 1 else None
for v, (lang, _) in VOICES.items():
    if ONLY and v != ONLY: continue
    os.makedirs(f"{out}/{v}", exist_ok=True)
    p = pipes.setdefault(lang, KPipeline(lang_code=lang))
    for i, x in enumerate(texts):
        f = f"{out}/{v}/{x['k']}.mp3"
        if os.path.exists(f): continue
        try:
            # Kokoro already pauses at punctuation; whole-text synthesis is several times faster than phrase by phrase
            ws = [a.numpy() if hasattr(a,'numpy') else np.asarray(a) for _,_,a in p(x["t"], voice=v)]
            open(f, "wb").write(mp3(np.concatenate(ws)))
        except Exception as ex:
            print("FAIL", v, x["t"][:40], repr(ex)[:80], flush=True)
        if i % 100 == 0: print(v, i, flush=True)
if not ONLY: json.dump({"voices":[{"id":v,"name":n} for v,(_,n) in VOICES.items()], "keys":[x["k"] for x in texts]}, open(f"{out}/index.json","w",encoding="utf-8"), ensure_ascii=False)
print("DONE", flush=True)
