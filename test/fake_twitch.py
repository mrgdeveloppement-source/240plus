"""Faux live Twitch pour les tests : playlist glissante de morceaux .ts de 2 s,
avec une pub de 10 s par minute (titre EXTINF "Amazon|…" + discontinuités)."""
import os
import subprocess
import time
from pathlib import Path

from fastapi import FastAPI, Response

D = Path(os.environ.get("FAKE_DIR", "/tmp/fake_twitch"))
START = time.time()
WIN = 6
SIZE = os.environ.get("FAKE_SIZE", "284x160")


def build():
    if (D / "c_00059.ts").exists():
        return
    D.mkdir(parents=True, exist_ok=True)
    common = ["-c:v", "libx264", "-profile:v", "baseline", "-g", "60", "-keyint_min", "60", "-sc_threshold", "0",
              "-c:a", "aac", "-b:a", "64k", "-f", "segment", "-segment_time", "2", "-segment_format", "mpegts"]
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", f"testsrc2=size={SIZE}:rate=30",
                    "-f", "lavfi", "-i", "sine=frequency=440", "-t", "120", *common, str(D / "c_%05d.ts")], check=True)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", f"color=c=red:size={SIZE}:rate=30",
                    "-f", "lavfi", "-i", "sine=frequency=880", "-t", "10", *common, str(D / "a_%05d.ts")], check=True)


def is_ad(s):
    return 20 <= s % 30 < 25


def name(s):
    if is_ad(s):
        return f"a_{(s % 30) - 20:05d}.ts"
    ads_before = (s // 30) * 5 + max(0, min(5, s % 30 - 20))
    return f"c_{(s - ads_before) % 60:05d}.ts"


build()
app = FastAPI()


@app.get("/live.m3u8")
def live():
    now = int((time.time() - START) / 2) + 40  # on démarre juste avant une pub
    first = now - WIN + 1
    lines = ["#EXTM3U", "#EXT-X-VERSION:3", "#EXT-X-TARGETDURATION:2", f"#EXT-X-MEDIA-SEQUENCE:{first}"]
    for s in range(first, now + 1):
        prev_name = name(s - 1)
        if is_ad(s) != is_ad(s - 1) or (not is_ad(s) and name(s) == "c_00000.ts" and prev_name != name(s)):
            lines.append("#EXT-X-DISCONTINUITY")
        lines.append(f"#EXTINF:2.000,{'Amazon|ad-' + str(s) if is_ad(s) else 'live'}")
        lines.append(f"seg/{name(s)}")
    return Response("\n".join(lines) + "\n", media_type="application/vnd.apple.mpegurl")


@app.get("/seg/{f}")
def seg(f: str):
    return Response((D / f).read_bytes(), media_type="video/mp2t")
