import sys, os, numpy as np, torch, lameenc
from transformers import VitsTokenizer, VitsModel, set_seed
names = ["MMS-TTS-THAI-MALEV1","MMS-TTS-THAI-MALEV2","MMS-TTS-THAI-MALE-NARRATOR","MMS-TTS-THAI-MALE-PODCAST"]
TEXT = "สวัสดีครับ วันนี้เรามาฝึกพูดภาษาอังกฤษกัน เรามีปัญหาปูนซีเมนต์ขาดแคลน"
os.makedirs("samples", exist_ok=True)
def mp3(w, sr):
    e = lameenc.Encoder(); e.set_bit_rate(48); e.set_in_sample_rate(sr); e.set_channels(1); e.set_quality(2)
    pcm = (np.clip(w, -1, 1) * 32767).astype(np.int16).tobytes()
    return e.encode(pcm) + e.flush()
for n in names:
    try:
        tok = VitsTokenizer.from_pretrained(f"VIZINTZOR/{n}", cache_dir="./mms")
        m = VitsModel.from_pretrained(f"VIZINTZOR/{n}", cache_dir="./mms")
        set_seed(456)
        with torch.no_grad():
            w = m(**tok(text=TEXT, return_tensors="pt")).waveform[0].numpy()
        open(f"samples/{n}.mp3", "wb").write(mp3(w, m.config.sampling_rate))
        print("OK", n, m.config.sampling_rate, len(w)/m.config.sampling_rate, flush=True)
    except Exception as ex:
        print("FAIL", n, repr(ex)[:200], flush=True)
