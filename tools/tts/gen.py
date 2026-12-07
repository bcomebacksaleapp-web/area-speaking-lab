import json, os, numpy as np, torch, lameenc
from transformers import VitsTokenizer, VitsModel, set_seed
VOICES = {"v1": "MMS-TTS-THAI-MALEV1", "v2": "MMS-TTS-THAI-MALEV2", "narrator": "MMS-TTS-THAI-MALE-NARRATOR"}
texts = json.load(open("texts.json", encoding="utf-8"))
out = "../../public/tts"
def mp3(w, sr):
    e = lameenc.Encoder(); e.set_bit_rate(32); e.set_in_sample_rate(sr); e.set_channels(1); e.set_quality(2)
    return e.encode((np.clip(w, -1, 1) * 32767).astype(np.int16).tobytes()) + e.flush()
for vid, name in VOICES.items():
    os.makedirs(f"{out}/{vid}", exist_ok=True)
    tok = VitsTokenizer.from_pretrained(f"VIZINTZOR/{name}", cache_dir="./mms")
    m = VitsModel.from_pretrained(f"VIZINTZOR/{name}", cache_dir="./mms"); m.eval()
    for i, x in enumerate(texts):
        p = f"{out}/{vid}/{x['k']}.mp3"
        if os.path.exists(p): continue
        try:
            set_seed(456)
            with torch.no_grad():
                w = m(**tok(text=x["t"], return_tensors="pt")).waveform[0].numpy()
            open(p, "wb").write(mp3(w, m.config.sampling_rate))
        except Exception as ex:
            print("FAIL", vid, x["t"], repr(ex)[:100], flush=True)
        if i % 50 == 0: print(vid, i, flush=True)
json.dump({"voices": [{"id": "v1", "name": "ผู้ชาย 1"}, {"id": "v2", "name": "ผู้ชาย 2"}, {"id": "narrator", "name": "ผู้ชาย (ผู้เล่าเรื่อง)"}], "keys": [x["k"] for x in texts]}, open(f"{out}/index.json", "w", encoding="utf-8"), ensure_ascii=False)
print("DONE", flush=True)
