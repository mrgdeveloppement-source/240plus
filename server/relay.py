"""
240+ — relais Twitch en différé.

Pour chaque chaîne regardée, le serveur lit le live Twitch en basse qualité
(160p ou 360p, déjà très léger : Twitch les fournit tel quel), garde les
15 dernières minutes en mémoire et les sert à l'appli 240+ sous forme de
playlist HLS. L'appli regarde avec quelques minutes de retard : ce retard
sert de réserve pendant les tunnels.

Les pubs Twitch ne sont PAS retirées : chaque morceau de pub est marqué
(titre EXTINF ≠ "live") pour que l'appli puisse proposer de l'accélérer.

Un enregistreur tourne par couple (chaîne, qualité), partagé par tous les
spectateurs, et s'arrête tout seul quand plus personne ne regarde.

Lancement :
    pip install -r requirements.txt
    ALLOWED_ORIGINS="https://ton-pseudo.github.io" uvicorn relay:app --host 0.0.0.0 --port 8000
"""

from __future__ import annotations

import asyncio
import os
import re
import time
from dataclasses import dataclass
from datetime import datetime, timedelta
from urllib.parse import urljoin

import httpx
from fastapi import FastAPI, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware

ALLOWED_ORIGINS = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "*").split(",") if o.strip()]
KEEP_SECONDS = int(os.environ.get("KEEP_SECONDS", "900"))      # 15 min de réserve max
IDLE_STOP = int(os.environ.get("IDLE_STOP", "300"))             # arrêt 5 min après le dernier spectateur
MAX_RECORDERS = int(os.environ.get("MAX_RECORDERS", "20"))
TEST_SOURCE = os.environ.get("TEST_SOURCE")                     # tests : une playlist à la place de Twitch

QUALITIES = {
    "160p": "160p/160p30/worst",
    "360p": "360p/360p30/160p/160p30/worst",
    "480p": "480p/480p30/360p/360p30/worst",
}
CHANNEL_RE = re.compile(r"^[A-Za-z0-9_]{2,25}$")

app = FastAPI(title="240+ relais Twitch")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET"],
    allow_headers=["*"],
)


@dataclass
class Seg:
    n: int            # numéro chez nous (toujours croissant)
    dur: float
    title: str        # "live" pour le contenu, autre chose pour une pub
    ad: bool
    dseq: int         # compteur de discontinuités (changement pub <-> live)
    data: bytes
    added: float


def parse_media_playlist(text: str, base: str):
    """Renvoie (media_sequence, target_duration, [(seq, dur, title, uri, disc, pdt)], ad_ranges)."""
    seq0, target = 0, 2.0
    out, ad_ranges = [], []
    dur, title, disc, pdt = None, "", False, None
    i = 0
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        if line.startswith("#EXT-X-MEDIA-SEQUENCE:"):
            seq0 = int(line.split(":", 1)[1])
        elif line.startswith("#EXT-X-TARGETDURATION:"):
            target = float(line.split(":", 1)[1])
        elif line.startswith("#EXT-X-DATERANGE:"):
            attrs = dict(re.findall(r'([A-Z0-9-]+)=("[^"]*"|[^,]*)', line.split(":", 1)[1]))
            attrs = {k: v.strip('"') for k, v in attrs.items()}
            if "stitched-ad" in attrs.get("CLASS", "") or attrs.get("ID", "").startswith("stitched-ad"):
                try:
                    start = datetime.fromisoformat(attrs["START-DATE"].replace("Z", "+00:00"))
                    ad_ranges.append((start, start + timedelta(seconds=float(attrs.get("DURATION", "30")))))
                except (KeyError, ValueError):
                    pass
        elif line.startswith("#EXT-X-PROGRAM-DATE-TIME:"):
            try:
                pdt = datetime.fromisoformat(line.split(":", 1)[1].replace("Z", "+00:00"))
            except ValueError:
                pdt = None
        elif line.startswith("#EXT-X-DISCONTINUITY") and not line.startswith("#EXT-X-DISCONTINUITY-"):
            disc = True
        elif line.startswith("#EXTINF:"):
            body = line.split(":", 1)[1]
            d, _, t = body.partition(",")
            dur, title = float(d), t.strip()
        elif not line.startswith("#") and dur is not None:
            out.append((seq0 + i, dur, title, urljoin(base, line), disc, pdt))
            i += 1
            dur, title, disc, pdt = None, "", False, None
    return seq0, target, out, ad_ranges


class Recorder:
    def __init__(self, channel: str, q: str):
        self.channel, self.q = channel, q
        self.segs: list[Seg] = []
        self.n = 0
        self.dseq = 0
        self.last_src = -1
        self.last_access = time.time()
        self.state = "starting"
        self.error: str | None = None
        self.target = 2.0
        self.task = asyncio.create_task(self.run())

    @property
    def key(self):
        return (self.channel.lower(), self.q)

    def buffered(self) -> float:
        return sum(s.dur for s in self.segs)

    async def resolve(self) -> str:
        if TEST_SOURCE:
            return TEST_SOURCE
        proc = await asyncio.create_subprocess_exec(
            "yt-dlp", "-g", "-f", QUALITIES[self.q], f"https://www.twitch.tv/{self.channel}",
            stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
        )
        out, err = await asyncio.wait_for(proc.communicate(), 60)
        if proc.returncode != 0:
            msg = err.decode(errors="ignore")
            if "offline" in msg.lower() or "not currently live" in msg.lower():
                raise LookupError("offline")
            raise RuntimeError(msg[-300:])
        return out.decode().split()[0]

    async def run(self):
        url, fails = None, 0
        try:
            async with httpx.AsyncClient(timeout=10, follow_redirects=True) as client:
                while time.time() - self.last_access < IDLE_STOP:
                    try:
                        if url is None:
                            url = await self.resolve()
                            self.last_src = -1
                            self.dseq += 1  # nouvelle source : on marque une coupure
                        r = await client.get(url)
                        if r.status_code in (403, 404, 410):
                            url = None
                            raise RuntimeError(f"playlist {r.status_code}")
                        r.raise_for_status()
                        _, self.target, items, ad_ranges = parse_media_playlist(r.text, url)
                        for seq, dur, title, uri, disc, pdt in items:
                            if seq <= self.last_src:
                                continue
                            if self.last_src >= 0 and seq != self.last_src + 1:
                                disc = True  # trou dans le flux
                            seg_r = await client.get(uri)
                            seg_r.raise_for_status()
                            in_ad_range = pdt is not None and any(a <= pdt < b for a, b in ad_ranges)
                            ad = in_ad_range or (bool(title) and title.lower() != "live")
                            if disc and self.segs:
                                self.dseq += 1
                            self.segs.append(Seg(self.n, dur, title or "live", ad, self.dseq, seg_r.content, time.time()))
                            self.n += 1
                            self.last_src = seq
                        while self.segs and self.buffered() - self.segs[0].dur > KEEP_SECONDS:
                            self.segs.pop(0)
                        self.state, self.error, fails = "live", None, 0
                        if "#EXT-X-ENDLIST" in r.text:
                            self.state = "ended"
                            await asyncio.sleep(10)
                            url = None
                            continue
                        await asyncio.sleep(max(1.0, self.target / 2))
                    except LookupError:
                        self.state, self.error, url = "offline", "La chaîne n'est pas en live", None
                        await asyncio.sleep(30)
                    except Exception as e:  # noqa: BLE001
                        fails += 1
                        self.error = str(e)[:300]
                        if fails > 3:
                            url = None
                        await asyncio.sleep(min(30, 2 * fails))
        finally:
            recorders.pop(self.key, None)

    def playlist(self) -> str:
        segs = list(self.segs)
        lines = [
            "#EXTM3U", "#EXT-X-VERSION:3",
            f"#EXT-X-TARGETDURATION:{int(max([s.dur for s in segs] + [self.target]) + 0.999)}",
            f"#EXT-X-MEDIA-SEQUENCE:{segs[0].n}",
            f"#EXT-X-DISCONTINUITY-SEQUENCE:{segs[0].dseq}",
        ]
        prev = segs[0].dseq
        for s in segs:
            if s.dseq != prev:
                lines.append("#EXT-X-DISCONTINUITY")
                prev = s.dseq
            lines.append(f"#EXTINF:{s.dur:.3f},{s.title.replace(',', ' ')}")
            lines.append(f"seg/{s.n}.ts?q={self.q}")
        if self.state == "ended":
            lines.append("#EXT-X-ENDLIST")
        return "\n".join(lines) + "\n"


recorders: dict[tuple[str, str], Recorder] = {}


def get_recorder(channel: str, q: str, create: bool = True) -> Recorder:
    if not CHANNEL_RE.match(channel):
        raise HTTPException(400, "Nom de chaîne invalide")
    if q not in QUALITIES:
        raise HTTPException(400, "Qualité inconnue")
    key = (channel.lower(), q)
    rec = recorders.get(key)
    if rec is None:
        if not create:
            raise HTTPException(404, "Pas d'enregistrement en cours")
        if len(recorders) >= MAX_RECORDERS:
            raise HTTPException(503, "Serveur plein, réessaie plus tard")
        rec = Recorder(channel, q)
        recorders[key] = rec
    rec.last_access = time.time()
    return rec


@app.get("/api/ping")
def ping():
    return {"ok": True, "recorders": len(recorders)}


@app.get("/twitch/{channel}/status")
async def status(channel: str, q: str = Query("160p")):
    rec = get_recorder(channel, q)
    ads = [s for s in rec.segs if s.ad]
    return {
        "state": rec.state,
        "error": rec.error,
        "buffered": round(rec.buffered(), 1),
        "segments": len(rec.segs),
        "ad_seconds": round(sum(s.dur for s in ads), 1),
    }


@app.get("/twitch/{channel}/index.m3u8")
async def index(channel: str, q: str = Query("160p")):
    rec = get_recorder(channel, q)
    if not rec.segs:
        raise HTTPException(503, "Pas encore de vidéo, réessaie dans quelques secondes")
    return Response(rec.playlist(), media_type="application/vnd.apple.mpegurl",
                    headers={"Cache-Control": "no-cache"})


@app.get("/twitch/{channel}/seg/{n}.ts")
async def segment(channel: str, n: int, q: str = Query("160p")):
    rec = get_recorder(channel, q, create=False)
    for s in rec.segs:
        if s.n == n:
            return Response(s.data, media_type="video/mp2t",
                            headers={"Cache-Control": "public, max-age=3600"})
    raise HTTPException(404, "Morceau expiré")
