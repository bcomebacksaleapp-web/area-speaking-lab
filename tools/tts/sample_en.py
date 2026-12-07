import os, numpy as np, lameenc, torch
from kokoro import KPipeline
VOICES = {"am_michael":"a","am_adam":"a","bm_george":"b","bm_lewis":"b","af_heart":"a","bf_emma":"b"}
TEXT = "Good morning. Is the site safe today? We will pour the concrete at ten, so please check the rebar first."
os.makedirs("samples_en", exist_ok=True)
pipes = {}
def mp3(w, sr=24000):
    e = lameenc.Encoder(); e.set_bit_rate(48); e.set_in_sample_rate(sr); e.set_channels(1); e.set_quality(2)
    return e.encode((np.clip(w,-1,1)*32767).astype(np.int16).tobytes()) + e.flush()
for v, lang in VOICES.items():
    try:
        p = pipes.setdefault(lang, KPipeline(lang_code=lang))
        ws = [a.numpy() if hasattr(a,'numpy') else np.asarray(a) for _,_,a in p(TEXT, voice=v)]
        open(f"samples_en/{v}.mp3","wb").write(mp3(np.concatenate(ws)))
        print("OK", v, flush=True)
    except Exception as ex:
        print("FAIL", v, repr(ex)[:200], flush=True)
