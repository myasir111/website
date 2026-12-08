"""
PSD: power per hertz.   Same look and engine as the wavelets film (wavelets.py, unchanged copy in this folder).
Captions + music + sound, no voice. 90 s target, 120 s hard cap.

  PowerShell (run from this folder):
    $env:STORY = "1"; manim -ql psd_film.py PSDFilm; Remove-Item Env:STORY      # stills + report + contact sheet
    manim -ql psd_film.py PSDFilm             # draft video  |  manim -qh psd_film.py PSDFilm   final
  Layout guard: after EVERY step, text on text / on Wiggle / on a drawn line / off the frame is logged once
    as '!! OVERLAP' in progress.log; the last lines say how many.   3D geometry check (numpy only): python _check3d.py

  (cmd.exe; run from this folder)
    set "STORY=1"                             # fastest check: stills + report.txt + contact sheet
    manim -ql psd_film.py PSDFilm
    set "STORY="                              # back to normal renders
    manim -ql psd_film.py PSDFilm             # draft video, 480p15
    manim -qh psd_film.py PSDFilm             # final, 1080p60
    manim -ql psd_film.py PipeOnly            # one act only (ColdOpenOnly, HookOnly, DensityOnly, WelchOnly, PipeOnly,
                                              #   AreaOnly, CloseOnly, AreaCloseOnly)
  Progress: every act, caption and play/wait is printed AND written to progress.log (this folder), with film time and %.
    A heartbeat says "still working ..." every 20 s; a step stuck > 90 s (HANG_S) dumps its stack trace into progress.log.
    set "PROGRESS=quiet"                      # only acts, captions, slow steps (> 5 s) and heartbeats
    powershell -NoProfile -Command "Get-Content progress.log -Wait -Tail 30"     # watch it live from a second window

Story
  cold open  turbulent flow shakes a pipe: a signal that never repeats, and a glimpse of its PSD
  hook       a 0.5 g tone in 1 g of noise. 3D: 0.1 s of it opens into its 200 sines along a frequency axis; they are
             added back up biggest first (running sum green where the new sine adds, red where it cancels); the camera
             turns to look along time and each sine becomes a bar as tall as its FFT amplitude (lands on the 2D FFT).
             Record 4x longer: the FFT's tone stays, its noise floor halves
  idea       square, divide by the bin width: power per hertz. Both records now agree on the noise (0.002 g^2/Hz)
  smoothing  one record is jagged (+-100 % per bin): average 31 Hann-windowed pieces (Welch), the price is wider bins.
             3D isometric: the plot lifts into a waterfall (frequency x time x PSD, one line per piece); the camera
             comes back to look straight down the time axis and the pieces merge into their mean
  pipe       spike = the pump at 25 Hz, hump = the 45 Hz pipe mode; its half-power width gives the damping (3 %)
  payoff     area under the PSD = mean square: sqrt = the RMS; 35-55 Hz alone carries most of the power
  close      spectrum: tones by height. PSD: random by area.

Every number on screen comes from psd_data.py, which re-checks each claim (python psd_data.py).
Music: WV_TRACK=spread (default) | subtle | sunflower, MUSIC_GAIN=0.35, WV_MUSIC_DIR=<folder with the mp3s>.
"""
import json
import os
import subprocess
import sys
import time as _time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import numpy as np

try:   # must run BEFORE wavelets is imported: wavelets registers DejaVu at run time if it is missing (-> ~35 s per label)
    import manimpango as _mp
    FONT_INSTALLED = "DejaVu Sans" in set(_mp.list_fonts())
except Exception:
    FONT_INSTALLED = None

import wavelets as wv
from wavelets import *  # noqa: F401,F403  theme, helpers, WVFilm, manim
import psd_data as D

MAX_LEN = 120.0
wv.physics_check = D.physics_check          # write_snap_index() looks this name up at run time: the report checks PSD claims
wv.AUD = os.path.join(HERE, "psd_audio")    # our sounds, not the wavelets ones
wv.SHAPES["noise"] = wv._norm(np.convolve(np.random.default_rng(4).standard_normal(len(wv.WX) + 24), np.ones(25) / 25,
                                          mode="valid")[:len(wv.WX)]) * 0.85
SUP = str.maketrans("-0123456789", "⁻⁰¹²³⁴⁵⁶⁷⁸⁹")

# ----------------------------------------------------------------- music (as in wavelets_film.py), found next to this folder
MUSIC_DIR = os.environ.get("WV_MUSIC_DIR", "")
MUSIC_GAIN = float(os.environ.get("MUSIC_GAIN", "0.35"))
TRACKS = {
    "spread": ("spread-the-light-vocalista-main-version-48048-02-20.mp3", 87.0),
    "subtle": ("subtle-resolve-enrique-molano-main-version-45946-02-55.mp3", 98.0),
    "sunflower": ("sunflower-ra-main-version-38935-02-39.mp3", 126.0),
}


def find_track(fname):
    parent = os.path.abspath(os.path.join(HERE, ".."))
    dirs = [MUSIC_DIR, os.path.join(HERE, "audio_files"), HERE,
            os.path.join(parent, "wavelets", "audio_files", "audio_files"), os.path.join(parent, "wavelets", "audio_files")]
    for d in dirs:
        if d and os.path.isfile(os.path.join(d, fname)):
            return os.path.join(d, fname)
    for root in (HERE, os.path.join(parent, "wavelets")):
        for r, sub, files in os.walk(root):
            if fname in files:
                return os.path.join(r, fname)
            if r[len(root):].count(os.sep) >= 3:
                sub[:] = []
    return None


def _decode(path):
    try:
        import av
        parts = []
        with av.open(path) as c:
            rs = av.AudioResampler(format="s16", layout="mono", rate=SR)
            for fr in c.decode(c.streams.audio[0]):
                parts += [o.to_ndarray().reshape(-1) for o in rs.resample(fr)]
            parts += [o.to_ndarray().reshape(-1) for o in rs.resample(None)]
        return np.concatenate(parts).astype(np.float32) / 32768
    except Exception as e:
        print(f"[music] PyAV decode failed ({e!r}); trying ffmpeg")
    try:
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "s16le", "-"],
                             capture_output=True, check=True).stdout
        return np.frombuffer(raw, np.int16).astype(np.float32) / 32768
    except Exception as e:
        print(f"[music] ffmpeg decode failed ({e!r})")
        return None


def film_music(total, t_hit=None):
    """the chosen track cut to the film; its swell lands on t_hit (the pipe reveal)"""
    fname, swell = TRACKS.get(os.environ.get("WV_TRACK", "spread").lower(), TRACKS["spread"])
    path = find_track(fname)
    y = _decode(path) if path else None
    if y is None or len(y) < SR:
        print(f"[music] {fname} not found; using the synthesised score (set WV_MUSIC_DIR to the mp3 folder)")
        return wv.music(total)
    L = len(y) / SR
    off = 0.0 if t_hit is None else swell - t_hit
    lead = float(np.clip(-off, 0.0, 15.0))
    start = float(np.clip(off, 0.0, max(0.0, L - (total - lead) - 0.5)))
    n = int((total - lead) * SR)
    seg = y[int(start * SR):int(start * SR) + n]
    seg = np.pad(seg, (0, max(0, n - len(seg))))
    t = np.arange(n) / SR
    seg = seg * np.minimum(1, t / (2.5 if lead > 0 else 1.5)) * np.clip((total - lead - t) / 3.5, 0, 1) * MUSIC_GAIN
    out = np.zeros(int(total * SR), dtype=np.float32)
    i0 = int(lead * SR)
    out[i0:i0 + len(seg)] = seg[:len(out) - i0]
    hit = f", pipe reveal at {t_hit:.1f} s" if t_hit is not None else ""
    print(f"[music] {fname}: enters at {lead:.1f} s from {start:.1f} s of the track; swell lands at {lead + swell - start:.1f} s{hit}")
    return wav("track.wav", out)


# ----------------------------------------------------------------- progress: console + progress.log, heartbeat, hang traces
#   PROGRESS=quiet   only acts, captions, slow steps and heartbeats (default: every play/wait too)
#   HANG_S=90        a single step longer than this writes every thread's stack into progress.log
#   watch live from a 2nd window:   powershell -NoProfile -Command "Get-Content progress.log -Wait -Tail 30"
import faulthandler
import threading
from contextlib import contextmanager

PROGRESS_LOG = os.path.join(HERE, "progress.log")


class Progress:
    QUIET = os.environ.get("PROGRESS", "").lower() == "quiet"
    HANG_S = float(os.environ.get("HANG_S", "90"))
    BEAT_S = 20.0

    def __init__(self, scene, est_total):
        self.scene, self.est = scene, est_total
        self.fh = open(PROGRESS_LOG, "w", encoding="utf-8", buffering=1)
        self.t0 = self.t_step = _time.time()
        self.n, self.what, self.busy, self.done = 0, "starting", False, False
        self._lock = threading.Lock()
        threading.Thread(target=self._beat, daemon=True).start()

    def log(self, msg):
        line = f"[{_time.strftime('%H:%M:%S')} +{_time.time() - self.t0:6.0f}s] {msg}"
        with self._lock:
            print(line, flush=True)
            self.fh.write(line + "\n")

    def film(self):
        t = float(self.scene.renderer.time)
        return f"film {t:5.1f}/~{self.est:.0f}s {min(99, 100 * t / max(self.est, 1)):3.0f}%"

    def begin(self, what):
        self.n += 1
        self.what, self.t_step, self.busy = what, _time.time(), True
        faulthandler.cancel_dump_traceback_later()
        faulthandler.dump_traceback_later(self.HANG_S, repeat=False, file=self.fh)

    def end(self):
        wall = _time.time() - self.t_step
        self.busy = False
        if not self.QUIET or wall > 5:
            slow = "  <-- slow" if wall > 5 else ""
            self.log(f"{self.scene.part:10s} #{self.n:<4d} {wall:5.1f}s  {self.film()}  {self.what}{slow}")
        self.t_step = _time.time()   # time spent between plays (python work) counts toward the heartbeat too
        self.what = f"(python after #{self.n})"

    def _beat(self):
        while not self.done:
            _time.sleep(self.BEAT_S)
            idle = _time.time() - self.t_step
            if not self.done and idle >= self.BEAT_S:
                state = "running" if self.busy else "between steps"
                extra = f"  (stack trace written to progress.log after {self.HANG_S:.0f}s)" if idle > self.HANG_S else ""
                self.log(f"{self.scene.part:10s} ... still working: {self.what} {state} for {idle:.0f}s{extra}")

    def close(self, msg):
        faulthandler.cancel_dump_traceback_later()
        self.log(msg)
        self.done = True
        self.fh.close()


def _describe(args):
    names = []
    for a in args:
        n = type(a).__name__
        if n == "_AnimationBuilder":
            n = "animate:" + type(getattr(a, "mobject", None)).__name__
        elif hasattr(a, "mobject") and n not in ("Wait",):
            n += ":" + type(a.mobject).__name__
        elif n == "Wait":
            n = f"wait {getattr(a, 'run_time', 0):.1f}s"
        names.append(n)
    s = ", ".join(names[:3]) + (f" +{len(names) - 3}" if len(names) > 3 else "")
    return s


class Cam3:
    """a small 3D camera for the flat engine: projects world points (x right, y up, z toward the viewer) onto the frame.
    Every setting is a ValueTracker, so a camera move is an ordinary animation (cam.move(yaw=-90, ...)) and the 2D engine
    (bars, captions, Wiggle, layout guard) is untouched.
      yaw    turn about the vertical axis, degrees (-90: look along the time axis from its end)
      pitch  tilt, degrees (+: look down from above)      dist  perspective distance (large = flat)
      cx,cy  where the world origin lands on screen"""

    def __init__(self, cx=0.0, cy=0.0, yaw=0.0, pitch=0.0, dist=30.0, zoom=1.0):
        self.cx, self.cy = ValueTracker(cx), ValueTracker(cy)
        self.yaw, self.pitch, self.dist = ValueTracker(yaw), ValueTracker(pitch), ValueTracker(dist)
        self.zoom = ValueTracker(zoom)

    def project(self, P):
        """(..., 3) world points -> (..., 3) screen points, and their depth toward the viewer (for draw order)"""
        P = np.asarray(P, dtype=float)
        th, ph = np.radians(self.yaw.get_value()), np.radians(self.pitch.get_value())
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        x1 = x * np.cos(th) + z * np.sin(th)
        z1 = -x * np.sin(th) + z * np.cos(th)
        y2 = y * np.cos(ph) - z1 * np.sin(ph)
        z2 = y * np.sin(ph) + z1 * np.cos(ph)
        d = self.dist.get_value()
        s = d / np.maximum(d - z2, 0.2 * d) * self.zoom.get_value()
        return np.stack([self.cx.get_value() + x1 * s, self.cy.get_value() + y2 * s, np.zeros_like(x1)], -1), z2

    def move(self, **kw):
        return [getattr(self, k).animate.set_value(v) for k, v in kw.items()]


def rumble(dur=4.0, vol=0.13):
    """the pipe's own signal, slowed into a low rumble for the cold open"""
    n = int(SR * dur)
    y = np.interp(np.linspace(0, len(D.XP) / 40, n), np.arange(len(D.XP)), D.XP)
    y = np.convolve(y, np.ones(60) / 60, mode="same") * np.sin(PI * np.arange(n) / n) ** 0.6
    return wav("rumble.wav", vol * y / np.abs(y).max())


# =====================================================================
# The film
# =====================================================================
class PSDFilm(WVFilm):
    PARTS = ["f_cold", "p_hook", "p_density", "p_welch", "p_pipe", "p_area", "p_close"]
    WIDE = dict(w=8.6, x=1.5)

    # ------------------------------------------------------------ progress hooks (every wait() goes through play())
    def play(self, *args, **kw):
        pr = getattr(self, "prog", None)
        if pr is None:
            return super().play(*args, **kw)
        pr.begin(_describe(args))
        try:
            return super().play(*args, **kw)
        finally:
            pr.end()
            try:
                self._audit()
            except Exception as e:                    # the guard must never stop a render
                pr.log(f"(layout audit skipped: {type(e).__name__}: {e})")

    # ------------------------------------------------------------ layout guard on EVERY step (not only on the stills)
    def _audit(self):
        """text on text, text on Wiggle, text off the frame (engine check) + text on a drawn line (curves, axes,
        3D sines). Boxed texts (maths row, bubbles, labels with a background) may sit on lines. Each problem is
        logged once, as '!! OVERLAP', with act, step and film time."""
        mobs = self.mobjects
        full = [m for m in mobs if isinstance(m, Rectangle) and m.width > FW and m.height > FH and m.get_fill_opacity() > 0.5]
        if any(m.z_index >= 99 and m.get_fill_opacity() > 0.95 for m in full):
            return                                     # black veil: nothing to see
        top_only = any(50 <= m.z_index < 99 for m in full)
        probs = list(self._layout_problems(top_only))
        texts, glyph_ids, pts, every = [], set(), [], []
        wig = {id(m) for m in (self.wig_mob.get_family() if self.wig_mob is not None else [])}
        for top in mobs:
            fam = top.get_family()
            boxed = any(isinstance(s, BackgroundRectangle) or (isinstance(s, RoundedRectangle) and s.get_fill_opacity() > 0.5)
                        for s in fam)
            for sm in fam:
                if isinstance(sm, (Text, MathTex)):
                    glyph_ids.update(id(g) for g in sm.get_family())
                    if sm.family_members_with_points() and self._visible(sm) and not (top_only and sm.z_index < 60):
                        every.append((id(top), sm))
                        if not boxed:
                            texts.append(sm)
        GAP = 0.08                                     # two labels closer than this read as touching
        bb = [(t, s.get_left()[0], s.get_right()[0], s.get_bottom()[1], s.get_top()[1]) for t, s in every]
        for i in range(len(bb)):
            for j in range(i + 1, len(bb)):
                a, b = bb[i], bb[j]
                if a[0] == b[0]:
                    continue                           # same group (caption rows, header, axis numbers)
                if min(a[2], b[2]) - max(a[1], b[1]) > -GAP and min(a[4], b[4]) - max(a[3], b[3]) > -GAP:
                    p = f"text touching: '{self._txt(every[i][1])}'  x  '{self._txt(every[j][1])}'"
                    if not any(q.startswith("text on text") and self._txt(every[i][1]) in q and self._txt(every[j][1]) in q
                               for q in probs):
                        probs.append(p)
        for top in mobs:
            for sm in top.get_family():
                if (id(sm) in glyph_ids or id(sm) in wig or not isinstance(sm, VMobject) or isinstance(sm, Rectangle)
                        or len(sm.points) < 2 or (top_only and sm.z_index < 60)):
                    continue
                if sm.get_stroke_opacity() > 0.3 and sm.get_stroke_width() >= 1 and sm.get_fill_opacity() < 0.1:
                    pts.append(sm.points[::2, :2])
        if pts and texts:
            P = np.concatenate(pts)
            for t in texts:
                l, r, b, tp = t.get_left()[0] + 0.03, t.get_right()[0] - 0.03, t.get_bottom()[1] + 0.03, t.get_top()[1] - 0.03
                n_in = int(((P[:, 0] > l) & (P[:, 0] < r) & (P[:, 1] > b) & (P[:, 1] < tp)).sum())
                if n_in >= 3:
                    probs.append(f"text on a line: '{self._txt(t)}'")
        seen = self.__dict__.setdefault("_ov_seen", {})
        for p in probs:
            if p not in seen:
                seen[p] = f"{self.part} #{self.prog.n} film {float(self.renderer.time):.1f}s"
                self.prog.log(f"{self.part:10s} !! OVERLAP  {p}   (after #{self.prog.n}, film {float(self.renderer.time):.1f} s)")

    @contextmanager
    def line(self, text, extra=0.0):
        if getattr(self, "prog", None) is not None:
            self.prog.log(f"{self.part:10s} caption: {text[:70]}")
        with super().line(text, extra) as v:
            yield v

    def construct(self):
        est = 95.0                                   # film length estimate for the % (last full run's length if known)
        try:
            with open(os.path.join(HERE, "cuts.json")) as fh:
                cj = json.load(fh)
            if cj.get("parts") == list(PSDFilm.PARTS):   # only a FULL-film run is a valid length estimate
                est = float(cj["total"])
        except Exception:
            pass
        est *= len(self.PARTS) / len(PSDFilm.PARTS)  # one-act scenes: rough share
        self.part = ""
        self.prog = Progress(self, est)
        mode = "STORY (stills only)" if STORY else ("CHECK" if CHECK else "video")
        self.prog.log(f"start {type(self).__name__}: {len(self.PARTS)} act(s) {self.PARTS}, {mode}, "
                      f"{config.pixel_width}x{config.pixel_height}@{config.frame_rate:g}   log: {PROGRESS_LOG}")
        if FONT_INSTALLED is False:
            self.prog.log("!! WARNING: DejaVu Sans is not installed -> every NEW text label takes ~35 s. "
                          "Run  python preflight.py  for the fix.")
        try:
            self._construct()
        except BaseException as e:
            self.prog.close(f"STOPPED in {self.part}: {type(e).__name__}: {e}")
            raise
        ov = getattr(self, "_ov_seen", {})
        self.prog.log(f"layout: {len(ov)} overlap(s)" + (" -- search this log for '!! OVERLAP'" if ov else " -- clean"))
        self.prog.close(f"finished {type(self).__name__}: film {float(self.renderer.time):.1f} s, "
                        f"{self.prog.n} steps, {_time.time() - self.prog.t0:.0f} s wall")

    def _construct(self):
        self.t_anim = 0.0
        clock = Mobject()
        clock.add_updater(lambda m, dt: setattr(self, "t_anim", self.t_anim + dt))
        self.add(clock)
        self.snd = {"pop": soft_click("pop", 0.05, 1800, 300, 0.009, 0.16), "tick": soft_click("tick", 0.03, 3000, 700, 0.005, 0.10),
                    "whoosh": noise_swell("whoosh", 0.8, 0.12), "swoosh": noise_swell("swoosh", 0.6, 0.09, 15, 4),
                    "sweep": noise_swell("sweep", 2.2, 0.07, 30, 5), "thud": thud(0.2), "stamp": stamp_snd(0.22),
                    "rumble": rumble()}
        self.cap = self.hdr = self.eqn = None
        self.badges = []
        self.snap_n, self.snap_log, self.part, self.wig_mob = 0, [], "", None
        self._sfx = []
        self.snap_dir = os.path.join(HERE, "snapshots", type(self).__name__)
        self.setup_wiggle()
        self.cuts, self.t_machine = [], None
        self.add(*[Rectangle(width=FW + 1, height=BAR_H + 0.5, stroke_width=0, fill_color="#000000", fill_opacity=1)
                   .move_to([0, s_ * (FH / 2 - BAR_H / 2 + 0.25), 0]).set_z_index(70) for s_ in (1, -1)])
        veil = Rectangle(width=FW + 1, height=FH + 1, stroke_width=0, fill_color="#000000", fill_opacity=1).set_z_index(99)
        self.add(veil)
        self.play(FadeOut(veil), run_time=1.2)
        self.part_times = {}
        for i, p in enumerate(self.PARTS, 1):
            self.part = p
            self.prog.log(f"=== act {i}/{len(self.PARTS)}: {p}   ({self.prog.film()})")
            t0 = _time.time()
            getattr(self, p)()
            self.part_times[p] = (_time.time() - t0, self.renderer.time)
            print(f"[part done] {p:11s} {_time.time() - t0:7.1f} s   film at {self.renderer.time:6.1f} s", flush=True)
        total = float(self.renderer.time)
        flag = "OK" if total <= MAX_LEN else f"TOO LONG by {total - MAX_LEN:.1f} s"
        print(f"[runtime] {total:.1f} s (target 90, cap {MAX_LEN:.0f}): {flag}", flush=True)
        self.write_snap_index()
        if not STORY:
            with open(os.path.join(HERE, "cuts.json"), "w") as fh:
                json.dump({"cuts": self.cuts, "total": total, "parts": list(self.PARTS), "bar_h": BAR_H / FH, "t_machine": self.t_machine}, fh)
        if total > 1 and not MUTE:
            self._sfx.append((0.0, film_music(total, self.t_machine)))
            Scene.add_sound(self, mix_down(self._sfx, total), time_offset=-total)

    # ------------------------------------------------------------ boards
    def trace_axes(self, T, ymax=4.0, at=None, w=None, h=1.3):
        w = self.WIDE["w"] if w is None else w
        at = [self.WIDE["x"], 1.35, 0] if at is None else at
        return self.axes([0, T, T], [-ymax, ymax, ymax], w, h, at)

    @staticmethod
    def trace(ax, t, x, color=INK, width=2.0, step=1):
        return poly(np.array([ax.c2p(a, b) for a, b in zip(t[::step], x[::step])]), color, width, glow=False)

    def spec_axes(self, xr, yr, at=None, w=None, h=1.9):
        w = self.WIDE["w"] if w is None else w
        at = [self.WIDE["x"], -1.2, 0] if at is None else at
        ax = self.axes([xr[0], xr[1], (xr[1] - xr[0]) / 4], [yr[0], yr[1], (yr[1] - yr[0]) / 4], w, h, at)
        ax.xr, ax.yr = xr, yr
        return ax

    @staticmethod
    def curve(ax, f, y, color, width=2.6, log=False, opacity=1.0, glow=False):
        m = (f >= ax.xr[0]) & (f <= ax.xr[1])
        v = np.log10(np.maximum(y[m], 1e-12)) if log else y[m]
        v = np.clip(v, ax.yr[0], ax.yr[1])
        return poly(np.array([ax.c2p(a, b) for a, b in zip(f[m], v)]), color, width, opacity, glow=glow)

    @staticmethod
    def f_labels(ax, marks, unit="Hz"):
        y = ax.get_bottom()[1] - 0.2
        g = VGroup(*[T(f"{m:g}", 16, MUTED, BOLD).move_to([ax.c2p(m, ax.yr[0])[0], y, 0]) for m in marks])
        g.add(T(unit, 16, MUTED, BOLD).next_to(ax, RIGHT, buff=0.12).align_to(ax, DOWN))
        return g

    @staticmethod
    def log_labels(ax, decades, unit="g²/Hz"):
        g = VGroup(*[T("10" + str(d).translate(SUP), 16, MUTED, BOLD).move_to(ax.c2p(ax.xr[0], d) + LEFT * 0.12, aligned_edge=RIGHT)
                     for d in decades])
        g.add(T(unit, 16, MUTED, BOLD).next_to(ax, UP, buff=0.08).align_to(ax, LEFT))
        return g

    @staticmethod
    def rec_label(ax, text, color):
        """'1 s record' to the LEFT of the trace, top-aligned: the maths row above the trace stays clear of it"""
        return T(text, 18, color, BOLD).next_to(ax, LEFT, buff=0.15).align_to(ax, UP)

    def cover_of(self, ax):
        c = Rectangle(width=ax.width + 0.1, height=ax.height + 0.1, stroke_width=0, fill_color=SURF, fill_opacity=1)
        return c.move_to(ax.get_center()).set_z_index(3)

    def area_poly(self, ax, f, G, lo, hi, color, opacity=0.45):
        m = (f >= max(lo, ax.xr[0])) & (f <= min(hi, ax.xr[1]))
        top = [ax.c2p(a, min(b, ax.yr[1])) for a, b in zip(f[m], G[m])]
        base = [ax.c2p(f[m][-1], 0), ax.c2p(f[m][0], 0)]
        return Polygon(*top, *base, stroke_width=0, fill_color=color, fill_opacity=opacity)

    # ------------------------------------------------------------ 3D: the record as a stack of sines (hook)
    def stack_rig(self, sax):
        """0.1 s of the 1 s record, split into its 200 sines (1..200 Hz) laid out along a frequency axis in depth.
        Front view = time (the sines add up to the signal); side view along the time axis = the FFT: each sine
        collapses to a bar as tall as its amplitude, landing exactly on `sax` (the 2D amplitude axes)."""
        base = sax.c2p(0, 0)
        span = sax.c2p(200, 0)[0] - base[0]
        unit = (sax.c2p(0, 0.6)[1] - base[1]) / 0.6                   # screen units per g on sax
        cam = Cam3(cx=1.5, cy=0.3, yaw=0, pitch=0, dist=30)
        k = {n: ValueTracker(v) for n, v in
             dict(sp=0.0, L=5.0, Y=0.7, cut=0.0, bar=0.0, sum_op=0.0, comp_op=0.0, lab_op=0.0,
                  build=0.0, u=1.0).items()}
        # add-up mode (build=1): n = 200**u sines added, biggest first; the running sum is green where the newest
        # sine adds to it, red where it cancels (first 8 sines, slowly; then the rest fast, plain ink)
        rank = np.empty(len(D.STACK_K), dtype=int)
        rank[D.STACK_ORDER] = np.arange(len(D.STACK_K))
        n_now = lambda: int(np.clip(round(200 ** k["u"].get_value()), 1, 200))
        ramp = D.STACK_A[:, None] * np.linspace(0, 1, len(D.STACK_T))[None, :]   # each sine as a bar 0..A (side view)
        TW = 5.5
        xs = (D.STACK_T / D.STACK_T[-1] - 0.5) * TW                     # time -> x
        fz = D.STACK_K / 200.0
        i_tone = int(D.F_TONE) - 1
        zf = lambda L: L / 2 - fz * L                                    # frequency -> depth (0 Hz nearest the viewer)
        zs = lambda L: L / 2 + 0.4                                       # the summed signal: just in front of the stack

        def draw():
            L, Y, cut = k["L"].get_value(), k["Y"].get_value(), k["cut"].get_value()
            co, so, lo = k["comp_op"].get_value(), k["sum_op"].get_value(), k["lab_op"].get_value()
            g = VGroup()
            if lo > 0.01:                                                # the two axes
                ax_pts = np.array([[xs[0], 0, zs(L)], [xs[-1] + 0.35, 0, zs(L)], [xs[0], 0, zs(L)], [xs[0], 0, zf(L)[-1] - 0.35]])
                S, _ = cam.project(ax_pts)
                g.add(Line(S[0], S[1], stroke_color=AXc, stroke_width=2, stroke_opacity=lo),
                      Line(S[2], S[3], stroke_color=AXc, stroke_width=2, stroke_opacity=lo))
            if co > 0.01:
                z = zs(L) + k["sp"].get_value() * (zf(L) - zs(L))
                yv = D.STACK * Y
                yv = np.where(yv < 0, yv * (1 - cut), yv)
                bar = k["bar"].get_value()
                if bar > 0:                                              # a slow sine never peaks inside 0.1 s:
                    yv = (1 - bar) * yv + bar * ramp * Y                 # settle every one to its true height A
                P = np.stack([np.broadcast_to(xs, yv.shape), yv, np.broadcast_to(z[:, None], yv.shape)], -1)
                S, dep = cam.project(P)
                b, n = k["build"].get_value(), n_now()
                for i in np.argsort(dep.mean(1)):                        # far ones first
                    if i == i_tone:
                        continue
                    op = 0.45 if (b < 0.5 or rank[i] < n) else 0.12      # not added yet: faint
                    if b > 0.5 and rank[i] == n - 1 and n <= 9:
                        g.add(poly(S[i], STARc, 3.0, co, glow=False))     # the sine being added right now
                    else:
                        g.add(poly(S[i], INK2, 1.0, op * co, glow=False))
                g.add(poly(S[i_tone], BLUEc, 3.2, co, glow=False))       # the 80 Hz tone, on top
            if so > 0.01:
                b, n = k["build"].get_value(), n_now()
                ys = D.STACK_CUM[n - 1] if b > 0.5 else D.STACK_SUM
                S, _ = cam.project(np.stack([xs, ys * Y, np.full_like(xs, zs(L))], -1))
                if b > 0.5 and 2 <= n <= 9:                              # green: they add; red: they cancel
                    agree = D.stack_agree(n)
                    cuts = np.flatnonzero(np.diff(agree.astype(int))) + 1
                    for a0, a1 in zip(np.r_[0, cuts], np.r_[cuts, len(agree)]):
                        seg = S[a0:min(a1 + 1, len(S))]
                        if len(seg) >= 2:
                            g.add(poly(seg, OKc if agree[a0] else BADc, 3.4, so, glow=False))
                else:
                    g.add(poly(S, INK, 2.6, so, glow=False))
            return g

        def labels():
            L, lo = k["L"].get_value(), k["lab_op"].get_value()
            S, _ = cam.project(np.array([[xs[-1] + 0.35, 0, zs(L)], [xs[0], 0, zf(L)[-1] - 0.35]]))
            g = VGroup(T("time", 18, MUTED, BOLD).next_to(S[0], DOWN, buff=0.12),
                       T("frequency", 18, MUTED, BOLD).next_to(S[1], UP, buff=0.12))
            return g.set_opacity(lo)

        side = dict(yaw=-90, pitch=0, dist=2000, cx=base[0] + span / 2, cy=base[1])
        return always_redraw(draw), always_redraw(labels), cam, k, dict(side=side, span=span, unit=unit)

    # ------------------------------------------------------------ cold open: the pipe, and a glimpse of the answer
    def f_cold(self):
        W = self.WIDE["w"] + 2.4
        ax = self.trace_axes(1.0, ymax=2.2, at=[0, 0.1, 0], w=W, h=2.4)
        pts = np.array([ax.c2p(a, b) for a, b in zip(D.TP[:1000], D.XP[:1000])])
        p = ValueTracker(0.0)
        sig = always_redraw(lambda: poly(pts[:max(2, int(p.get_value() * len(pts)))], INK, 2.4, glow=False))
        self.cuts.append(float(self.renderer.time))
        with self.line("Turbulent flow shakes a pipe. The signal never repeats.", extra=0.8) as v:
            self.add(sig)
            self.sfx("rumble", 0.1)
            self.play(FadeIn(ax), run_time=0.3)
            self.play(p.animate(rate_func=linear).set_value(1), run_time=v.left(0.4))
        sig.clear_updaters()
        pax = self.spec_axes((5, 100), (-5, -0.5), at=[0, 0.1, 0], w=W, h=2.4)
        cur = self.curve(pax, D.FPW, D.GP, ORANGEc, 3.2, log=True, glow=True)
        cov = self.cover_of(pax)
        with self.line("Yet it has a fingerprint. Here it is.", extra=0.6) as v:
            self.play(sig.animate.set_stroke(opacity=0.25), run_time=v.frac(0.2))
            self.add(cur, cov)
            self.sfx("whoosh")
            self.play(FadeOut(sig), FadeOut(ax), self.reveal(cov), run_time=1.0)
            self.remove(cov)
            self.play(cur.animate(rate_func=linear).scale(1.03), run_time=v.left(0.4))
        self.play(FadeOut(cur), run_time=0.5)
        self.part_card("POWER PER HERTZ", "The PSD")

    # ------------------------------------------------------------ hook: the FFT of noise depends on the record length
    def p_hook(self):
        if self.hdr is None:
            self.header("POWER PER HERTZ", "The PSD")
        tax1, tax4 = self.trace_axes(1.0), self.trace_axes(4.0)
        tr1 = self.trace(tax1, D.T1, D.X1, INK, 1.6)
        tr4 = self.trace(tax4, D.T4, D.X4, INK, 1.2, step=2)
        rl1 = self.rec_label(tax1, "1 s record", BLUEc)
        rl4 = self.rec_label(tax4, "4 s record", ORANGEc)
        sax = self.spec_axes((0, 200), (0, 0.6))
        fl = self.f_labels(sax, (0, 80, 200))
        ylab = T("amplitude (g)", 16, MUTED, BOLD).next_to(sax, UP, buff=0.08).align_to(sax, LEFT)
        c1 = self.curve(sax, D.FA1, D.A1, BLUEc, 2.6)
        c4 = self.curve(sax, D.FA4, D.A4, ORANGEc, 2.0)
        k1, k4 = int(D.F_TONE * D.T_SHORT), int(D.F_TONE * D.T_LONG)
        fl1, fl4 = np.delete(D.A1[1:], k1 - 1).mean(), np.delete(D.A4[1:], k4 - 1).mean()
        dash = lambda y, c: DashedLine(sax.c2p(0, y), sax.c2p(200, y), dash_length=0.12, color=c, stroke_width=3)
        d1, d4 = dash(fl1, BLUEc), dash(fl4, ORANGEc)
        with self.line("A 0.5 g tone, buried in random noise. One second of it.") as v:
            self.play(Create(tax1), FadeIn(rl1), run_time=0.3)
            self.play(Create(tr1), run_time=v.left(0.2), rate_func=linear)
        self.w_appear()
        self.w_shape("noise", rt=0.5)
        # 3D: open the record up into its sines, then turn to look along time -> the FFT
        stack, labs, cam, k, rig = self.stack_rig(sax)
        self.add(stack, labs)
        with self.line("Look inside: a stack of sines, one for every frequency.", extra=0.6) as v:
            self.sfx("whoosh")
            self.play(FadeOut(tax1), FadeOut(tr1), FadeOut(rl1), k["sum_op"].animate.set_value(1), run_time=0.6)
            self.play(k["sp"].animate.set_value(1), k["comp_op"].animate.set_value(1), k["lab_op"].animate.set_value(1),
                      k["sum_op"].animate.set_value(0.5), *cam.move(yaw=-38, pitch=18, cx=1.3, cy=0.45),
                      run_time=v.left(0.3), rate_func=smooth)
        legend = VGroup(T("agree: they add", 18, OKc, BOLD), T("clash: they cancel", 18, BADc, BOLD)).arrange(RIGHT, buff=0.4)
        legend.move_to([3.6, 2.45, 0])
        with self.line("Add them back up: where sines agree the sum grows, where they clash it cancels.", extra=0.6) as v:
            self.play(k["sum_op"].animate.set_value(0), run_time=0.3)
            k["build"].set_value(1)
            k["u"].set_value(0)                                        # restart the sum from the tone alone
            self.sfx("pop")
            self.play(k["sum_op"].animate.set_value(1), FadeIn(legend), run_time=0.3)
            self.play(k["u"].animate.set_value(np.log(9) / np.log(200)), run_time=v.frac(0.5), rate_func=linear)  # 8 sines, slow
            self.play(k["u"].animate.set_value(1), run_time=v.left(0.35), rate_func=rate_functions.ease_in_quad)  # the rest
        k["build"].set_value(0)                                        # all 200 added = the full sum again
        with self.line("Turn it to look along time: each sine's height is the FFT.", extra=0.5) as v:
            self.play(FadeOut(legend), run_time=0.2)
            self.play(k["cut"].animate.set_value(1), k["sum_op"].animate.set_value(0), k["lab_op"].animate.set_value(0),
                      run_time=0.5)                                     # fold the lower halves up, drop the sum
            self.sfx("sweep")
            self.play(*cam.move(**rig["side"]), k["L"].animate.set_value(rig["span"]), run_time=v.frac(0.4), rate_func=smooth)
            self.play(k["Y"].animate.set_value(rig["unit"]), k["bar"].animate.set_value(1), run_time=v.frac(0.25))
        with self.line("Its FFT: the tone at 80 Hz, over a floor of noise.", extra=0.6) as v:
            self.play(Create(sax), FadeIn(fl), FadeIn(ylab), FadeIn(tax1), FadeIn(tr1), FadeIn(rl1), run_time=0.4)
            self.maths(r"X(f) = \int x(t)\, e^{-i 2\pi f t}\, dt", "X(f) = ∫ x(t) e^(−i2πft) dt", rt=0.7)  # after the board
            # is back, so the maths row can see (and avoid) the record label
            self.sfx("pop")
            self.play(Create(c1), k["comp_op"].animate.set_value(0), run_time=v.frac(0.3))
            stack.clear_updaters()
            labs.clear_updaters()
            self.remove(stack, labs)
            self.play(Create(d1), run_time=0.4)
        with self.line("Record four times longer. The tone stays put.", extra=0.4) as v:
            self.sfx("swoosh")
            self.play(ReplacementTransform(tax1, tax4), ReplacementTransform(tr1, tr4), ReplacementTransform(rl1, rl4),
                      c1.animate.set_stroke(opacity=0.3), d1.animate.set_stroke(opacity=0.5), run_time=0.8)
            self.play(Create(c4), run_time=v.frac(0.3))
        with self.line("But the noise floor halves. Same noise. Which height is right?", extra=0.8) as v:
            self.play(Create(d4), run_time=0.4)
            self.w_feel("surprised")
            self.w_say("Which one is right?")
            self.focus([d1.copy().set_stroke(opacity=1), d4.copy()], "same noise, half the height", BADc, hold=0.5)
        self.w_hush()
        self.maths_clear()
        self.clear_board(sax, fl, ylab, c1, c4, d1, d4)
        self.w_feel("neutral", hop=False)
        self.tax, self.tr, self.rl = tax4, tr4, rl4

    # ------------------------------------------------------------ idea: divide by the bin width
    def p_density(self):
        self.ensure_wiggle()
        self.header("THE IDEA", "Power per hertz")
        if getattr(self, "tax", None) is None:
            self.tax, self.tr = self.trace_axes(4.0), self.trace(self.trace_axes(4.0), D.T4, D.X4, INK, 1.2, step=2)
            self.rl = self.rec_label(self.tax, "4 s record", ORANGEc)
            self.add(self.tax, self.tr, self.rl)
        pax = self.spec_axes((0, 200), (-5, 0))
        fl, yl = self.f_labels(pax, (0, 80, 200)), self.log_labels(pax, (-4, -2, 0))
        p1 = self.curve(pax, D.FP1, D.P1, BLUEc, 2.0, log=True)
        p4 = self.curve(pax, D.FP4, D.P4, ORANGEc, 1.4, log=True, opacity=0.85)
        yw = np.log10(D.G_WHITE)
        ref = DashedLine(pax.c2p(0, yw), pax.c2p(200, yw), dash_length=0.12, color=INK, stroke_width=3).set_z_index(4)
        ref_l = T(f"{D.G_WHITE:g} g²/Hz", 18, INK, BOLD)
        ref_l.add_background_rectangle(color=SURF, opacity=0.8, buff=0.06)
        ref_l.move_to(pax.c2p(140, yw) + UP * 0.28).set_z_index(5)
        with self.line("Square each amplitude: power. Divide by the bin width: power per hertz.", extra=0.8) as v:
            self.maths(r"G(f) = \frac{A^{2}/2}{\Delta f}, \qquad \Delta f = \frac{1}{T}",
                       "G(f) = (A²/2) / Δf,   Δf = 1/T", size=38, rt=0.8)
            self.play(Create(pax), FadeIn(fl), FadeIn(yl), run_time=0.5)
        with self.line(f"Now both records agree on the noise: {D.G_WHITE:g} g²/Hz.", extra=0.8) as v:
            self.sfx("pop")
            self.play(Create(p1), run_time=0.7)
            self.play(Create(p4), run_time=0.7)
            self.play(Create(ref), FadeIn(ref_l), run_time=0.5)
            self.w_feel("happy")
        k1, k4 = int(D.F_TONE * D.T_SHORT), int(D.F_TONE * D.T_LONG)
        a = pax.c2p(D.F_TONE, np.log10(D.P1[k1])) + RIGHT * 0.3
        b = pax.c2p(D.F_TONE, np.log10(D.P4[k4])) + RIGHT * 0.3
        x4 = Arrow(a, b, buff=0, color=STARc, stroke_width=4, max_tip_length_to_length_ratio=0.35)
        x4l = T(f"×{D.P4[k4] / D.P1[k1]:.0f}", 22, STARc, BOLD).next_to(x4, RIGHT, buff=0.1)
        with self.line("The tone grew 4x instead. For a tone, read the area, not the height.", extra=0.6) as v:
            self.sfx("tick")
            self.play(GrowArrow(x4), FadeIn(x4l), run_time=0.5)
            self.w_feel("worried", hop=False)
            self.w_say("Tones: area!")
        self.w_hush()
        self.stamp("PER HERTZ", ORANGEc, hold=0.5)
        self.w_feel("neutral", hop=False)
        self.maths_clear()
        self.clear_board(p1, x4, x4l)
        self.pax, self.pfl, self.pyl, self.p4, self.ref, self.ref_l = pax, fl, yl, p4, ref, ref_l

    # ------------------------------------------------------------ smoothing: Welch's averaging
    def p_welch(self):
        self.ensure_wiggle()
        self.header("SMOOTHING", "Average the pieces")
        if getattr(self, "pax", None) is None:
            self.p_density_board()
        pax, p4, tax = self.pax, self.p4, self.tax
        with self.line("Still jagged: from one record, every bin scatters as much as it is tall.", extra=0.4) as v:
            self.play(Indicate(p4, color=ORANGEc, scale_factor=1.03), run_time=v.frac(0.4))
        kv = ValueTracker(1)
        seg_w = D.NPER / D.FS
        box = always_redraw(lambda: Rectangle(width=seg_w / D.T_LONG * tax.width, height=1.45, stroke_color=STARc, stroke_width=3,
                                              fill_color=STARc, fill_opacity=0.12)
                            .move_to(tax.c2p(D.SEG_T[int(kv.get_value()) - 1] + seg_w / 2, 0)))
        avg = always_redraw(lambda: self.curve(pax, D.FW_, D.SEGS[:int(kv.get_value())].mean(0), STARc, 3.4, log=True, glow=True))
        cnt = always_redraw(lambda: T(f"{int(kv.get_value())} averaged", 20, STARc, BOLD)    # above the trace: the
                            .next_to(tax, UP, buff=0.06).align_to(tax, RIGHT))               # waterfall rises behind pax
        K = len(D.SEGS)
        with self.line("Chop it into short pieces. Window each. Average their PSDs.", extra=0.8) as v:
            self.maths(r"G(f) \approx \frac{1}{K}\sum_{k=1}^{K} G_k(f)", "G(f) ≈ (1/K) Σ Gₖ(f)", size=38, rt=0.7)
            self.play(p4.animate.set_stroke(opacity=0.25), FadeOut(self.ref), FadeOut(self.ref_l), FadeIn(box), FadeIn(avg),
                      FadeIn(cnt), run_time=0.5)
            self.sfx("sweep")
            self.play(kv.animate(rate_func=rate_functions.ease_in_sine).set_value(K), run_time=v.left(0.3))
        for m in (box, avg, cnt):
            m.clear_updaters()
        # 3D, isometric: the 2D plot lifts into a waterfall, every piece's PSD at its place in time; then the camera
        # comes back to look straight down the time axis and the pieces merge into their mean (= Welch)
        wf, wl, cam, k, views = self.waterfall_rig(pax)
        self.add(wf, wl)
        self.remove(avg)                                                  # the rig draws the same mean at its front edge
        with self.line("Stack the pieces along time, and look from above.", extra=0.6) as v:
            self.maths_clear()
            self.sfx("whoosh")
            self.play(FadeOut(tax), FadeOut(self.tr), FadeOut(self.rl), FadeOut(box), FadeOut(cnt), FadeOut(p4),
                      FadeOut(pax), FadeOut(self.pfl), FadeOut(self.pyl), k["pc_op"].animate.set_value(1),
                      k["lab_op"].animate.set_value(1), *cam.move(**views["iso"]), run_time=v.left(0.4), rate_func=smooth)
        with self.line("Look straight down the time axis: the pieces merge into their mean.", extra=0.4) as v:
            self.sfx("swoosh")
            self.play(*cam.move(**views["front"]), k["lab_op"].animate.set_value(0), run_time=v.frac(0.45), rate_func=smooth)
            self.play(FadeIn(pax), FadeIn(self.pfl), FadeIn(self.pyl), k["mg"].animate.set_value(1), run_time=v.frac(0.35))
        avg = self.curve(pax, D.FW_, D.WELCH, STARc, 3.4, log=True, glow=True)
        self.add(avg)
        for m in (wf, wl):
            m.clear_updaters()
        self.remove(wf, wl)
        p4 = box = cnt = tax = self.tr = self.rl = self.ref = self.ref_l = None   # all faded out above
        trade = VGroup(T(f"bins: {D.FP4[1]:g} Hz", 18, ORANGEc, BOLD), T("→", 18, MUTED, BOLD),
                       T(f"{D.FW_[1]:g} Hz", 18, STARc, BOLD)).arrange(RIGHT, buff=0.12)
        trade.next_to(pax, UP, buff=0.08).align_to(pax, LEFT).shift(RIGHT * 1.3)
        with self.line(f"{len(D.SEGS)} pieces: smooth. The price: each bin is now 4 Hz wide, not 0.25.", extra=1.0) as v:
            self.maths(r"\text{scatter} \approx \frac{1}{\sqrt{K}}", "scatter ≈ 1/√K", size=38, rt=0.7)
            self.sfx("tick")
            self.play(FadeIn(trade, shift=UP * 0.1), run_time=0.5)
            self.w_feel("worried", hop=False)
            self.w_say("Smooth, but blunt.")
        self.w_hush()
        self.maths_clear()
        self.clear_board(pax, self.pfl, self.pyl, p4, self.ref, self.ref_l, box, avg, cnt, trade, tax, self.tr, self.rl)
        self.w_feel("neutral", hop=False)
        self.pax = self.tax = None

    def waterfall_rig(self, pax):
        """Welch's 31 piece-PSDs in 3D: x = frequency, y = log PSD (exactly pax's scales), z = time (back = later).
        views['front'] (orthographic, straight down the time axis) puts every piece on pax; views['iso'] is a true
        isometric camera (yaw -45, pitch 35.26 deg, orthographic). The mean sits at the front edge, as on pax."""
        K, fm = len(D.SEGS), D.FW_ <= 200
        c = pax.get_center()
        fx = np.array([pax.c2p(f, -5)[0] for f in D.FW_[fm]]) - c[0]
        y0, y1 = pax.c2p(0, -5)[1] - c[1], pax.c2p(0, 0)[1] - c[1]
        logS = np.log10(np.maximum(D.SEGS[:, fm], 1e-12))
        logW = np.log10(D.WELCH[fm])
        DEPTH = 4.0
        zj = -(0.35 + np.arange(K) / (K - 1) * (DEPTH - 0.35))           # piece j's place in time
        Yv = lambda v: y0 + (np.clip(v, -5, 0) + 5) / 5 * (y1 - y0)
        front = dict(yaw=0, pitch=0, cx=c[0], cy=c[1], zoom=1.0)
        iso = dict(yaw=-45, pitch=float(np.degrees(np.arctan(1 / np.sqrt(2)))), cx=c[0] - 1.5, cy=c[1] + 1.05, zoom=0.85)
        cam = Cam3(yaw=0, pitch=0, cx=c[0], cy=c[1], dist=4000, zoom=1.0)
        k = {n: ValueTracker(0.0) for n in ("pc_op", "lab_op", "mg")}
        A = dict(f0=[fx[0], y0, 0], f1=[fx[-1] + 0.3, y0, 0], t1=[fx[0], y0, -DEPTH - 0.3], g1=[fx[0], y1, 0])

        def draw():
            m, po, lo = k["mg"].get_value(), k["pc_op"].get_value(), k["lab_op"].get_value()
            g = VGroup()
            if lo > 0.01:                                                 # frequency, time and PSD axes
                S, _ = cam.project(np.array([A["f0"], A["f1"], A["f0"], A["t1"], A["f0"], A["g1"]]))
                for a in (0, 2, 4):
                    g.add(Line(S[a], S[a + 1], stroke_color=AXc, stroke_width=2, stroke_opacity=lo))
            if po > 0.01:
                V = (1 - m) * logS + m * logW
                P = np.stack([np.broadcast_to(fx, V.shape), Yv(V), np.broadcast_to(zj[:, None], V.shape)], -1)
                S, _ = cam.project(P)
                for j in reversed(range(K)):                              # the farthest (latest) first
                    g.add(poly(S[j], ORANGEc, 1.3, po * (0.85 - 0.45 * j / (K - 1)) * (1 - 0.85 * m), glow=False))
            S, _ = cam.project(np.stack([fx, Yv(logW), np.zeros_like(fx)], -1))
            g.add(poly(S, STARc, 3.4, glow=True))                         # the mean (same style as the 2D one)
            return g

        def labels():
            lo = k["lab_op"].get_value()
            S, _ = cam.project(np.array([A["f1"], A["t1"], A["g1"], A["f0"]]))
            # 'time' sits up and to the right of the axis tip (50 deg, 0.75 units): the farthest pieces rise
            # just past the tip, so RIGHT of it lands on them (_check_timelabel.py: clear by >= 0.13 in iso)
            a = np.radians(50)
            tl = T("time", 18, MUTED, BOLD).move_to(S[1] + 0.75 * np.array([np.cos(a), np.sin(a), 0]))
            g = VGroup(T("frequency", 18, MUTED, BOLD).next_to(S[0], RIGHT, buff=0.12), tl,
                       T("PSD", 18, MUTED, BOLD).next_to(S[2], UP, buff=0.1))
            return g.set_opacity(lo)

        return always_redraw(draw), always_redraw(labels), cam, k, dict(front=front, iso=iso)

    def p_density_board(self):
        """stand-alone start for WelchOnly"""
        self.tax = self.trace_axes(4.0)
        self.tr = self.trace(self.tax, D.T4, D.X4, INK, 1.2, step=2)
        self.rl = self.rec_label(self.tax, "4 s record", ORANGEc)
        self.pax = self.spec_axes((0, 200), (-5, 0))
        self.pfl, self.pyl = self.f_labels(self.pax, (0, 80, 200)), self.log_labels(self.pax, (-4, -2, 0))
        self.p4 = self.curve(self.pax, D.FP4, D.P4, ORANGEc, 1.4, log=True, opacity=0.85)
        yw = np.log10(D.G_WHITE)
        self.ref = DashedLine(self.pax.c2p(0, yw), self.pax.c2p(200, yw), dash_length=0.12, color=INK, stroke_width=3)
        self.ref_l = T(f"{D.G_WHITE:g} g²/Hz", 18, INK, BOLD).move_to(self.pax.c2p(140, yw) + UP * 0.28)
        self.add(self.tax, self.tr, self.rl, self.pax, self.pfl, self.pyl, self.p4, self.ref, self.ref_l)

    # ------------------------------------------------------------ the pipe
    def p_pipe(self):
        self.t_machine = float(self.renderer.time)
        self.ensure_wiggle()
        self.header("ON A PIPE", "Flow-induced vibration")
        tax = self.trace_axes(1.0, ymax=2.2)
        tr = self.trace(tax, D.TP[:1000], D.XP[:1000], INK, 1.8)
        mins = D.T_PIPE / 60
        pax = self.spec_axes((5, 100), (-5, -0.5))
        fl, yl = self.f_labels(pax, (5, 25, 45, 100)), self.log_labels(pax, (-4, -2))
        cur = self.curve(pax, D.FPW, D.GP, ORANGEc, 3.0, log=True, glow=True)
        cov = self.cover_of(pax)
        with self.line(f"Back to the pipe: {mins:.0f} minutes of data, {len(D.SEGP)} averages.", extra=0.4) as v:
            self.play(Create(tax), run_time=0.3)
            self.sfx("rumble", 0.0)
            self.play(Create(tr), run_time=v.left(0.2), rate_func=linear)
        with self.line("Its PSD: a spike, a hump, and a flat floor.", extra=0.6) as v:
            self.add(cur, cov)
            self.sfx("sweep")
            self.play(FadeIn(pax), FadeIn(fl), FadeIn(yl), self.reveal(cov), run_time=v.frac(0.55))
            self.remove(cov)
        lab = lambda s, f, g, c: T(s, 20, c, BOLD).move_to(pax.c2p(f, np.log10(g)) + UP * 0.3)
        sp = lab("pump", D.F_PUMP, D.GP.max(), STARc)
        hu = lab("pipe mode", D.F_PEAK, D.G_PEAK, BLUEc)
        with self.line("The spike is the pump: 1,500 rpm is 25 Hz.", extra=0.8) as v:
            self.sfx("tick")
            self.play(FadeIn(sp, shift=DOWN * 0.1), run_time=0.4)
            self.maths(r"\frac{1500\ \text{rpm}}{60} = 25\ \text{Hz}", "1500 rpm / 60 = 25 Hz", size=36, rt=0.7)
        with self.line("The hump: a pipe mode at 45 Hz, rung by the turbulent flow.", extra=0.6) as v:
            self.sfx("tick")
            self.play(FadeIn(hu, shift=DOWN * 0.1), run_time=0.4)
            self.w_feel("surprised")
        # zoom on the hump: its half-power width is the damping
        zax = self.spec_axes((35, 55), (-3.2, -0.9))
        zfl, zyl = self.f_labels(zax, (35, 45, 55)), self.log_labels(zax, (-3, -1))
        zcur = self.curve(zax, D.FPW, D.GP, BLUEc, 3.4, log=True, glow=True)
        yh = np.log10(D.G_PEAK / 2)
        arr = DoubleArrow(zax.c2p(D.F_HL, yh), zax.c2p(D.F_HR, yh), buff=0, color=STARc, stroke_width=4, tip_length=0.16,
                          max_tip_length_to_length_ratio=0.2).set_z_index(4)
        arr_l = T(f"Δf = {D.F_HR - D.F_HL:.1f} Hz at half power", 18, STARc, BOLD).next_to(arr, RIGHT, buff=0.2)
        z_pc = 100 * D.ZETA_EST
        with self.line(f"Zoom in. Its width gives the damping: about {z_pc:.0f} %.", extra=1.2) as v:
            self.w_feel("neutral", hop=False)
            self.sfx("swoosh")
            self.play(FadeOut(sp), FadeOut(hu), FadeOut(fl), FadeOut(yl), ReplacementTransform(pax, zax),
                      ReplacementTransform(cur, zcur), run_time=0.9)
            self.play(FadeIn(zfl), FadeIn(zyl), GrowFromCenter(arr), FadeIn(arr_l), run_time=0.5)
            self.maths(r"\zeta \approx \frac{\Delta f}{2 f_n} = " + f"{z_pc:.1f}" + r"\,\%",
                       f"ζ ≈ Δf / 2fₙ = {z_pc:.1f} %", size=38, rt=0.7)
            self.w_feel("happy")
            self.w_say("Damping, from noise!")
            self.focus([zcur.copy(), arr.copy(), arr_l.copy()], "half-power width = damping", OKc, hold=0.4)
        self.w_hush()
        self.maths_clear()
        self.clear_board(tax, tr, arr, arr_l, zfl, zyl)
        self.zax, self.zcur = zax, zcur

    # ------------------------------------------------------------ payoff: area = mean square
    def p_area(self):
        self.ensure_wiggle()
        self.w_feel("neutral", hop=False)
        self.header("THE PAYOFF", "Area is power")
        lax = self.spec_axes((5, 100), (0, 0.13), at=[self.WIDE["x"], -0.35, 0], h=3.4)
        lfl = self.f_labels(lax, (5, 25, 45, 100))
        lyl = T("g²/Hz (linear)", 16, MUTED, BOLD).next_to(lax, UP, buff=0.08).align_to(lax, LEFT)
        lcur = self.curve(lax, D.FPW, D.GP, ORANGEc, 3.0, glow=True)
        area = self.area_poly(lax, D.FPW, D.GP, 5, 100, ORANGEc, 0.4)
        with self.line("On a linear scale, the area under the PSD is the mean square.", extra=0.8) as v:
            if getattr(self, "zcur", None) is not None:
                self.play(ReplacementTransform(self.zax, lax), ReplacementTransform(self.zcur, lcur), run_time=0.9)
            else:
                self.play(Create(lax), Create(lcur), run_time=0.9)
            self.play(FadeIn(lfl), FadeIn(lyl), run_time=0.3)
            self.sfx("pop")
            self.play(FadeIn(area), run_time=0.6)
            self.maths(r"\int_0^{\infty} G(f)\, df = \overline{x^{2}}", "∫ G(f) df = mean square", size=38, rt=0.7)
        with self.line(f"Its square root: {D.RMS_AREA:.2f} g RMS. The raw signal says {D.RMS_TIME:.2f} g.", extra=1.0) as v:
            self.maths(r"\sqrt{\int G\, df} = " + f"{D.RMS_AREA:.2f}" + r"\ g_{\mathrm{rms}}",
                       f"√(∫ G df) = {D.RMS_AREA:.2f} g RMS", size=38, rt=0.7)
            self.badge(f"RMS {D.RMS_TIME:.2f} g ✓", OKc)
            self.w_feel("happy")
        band = self.area_poly(lax, D.FPW, D.GP, *D.BAND, BLUEc, 0.65).set_z_index(2)
        pct = 100 * D.RMS_BAND ** 2 / D.RMS_TIME ** 2
        with self.line(f"Just 35 to 55 Hz: {pct:.0f} % of the power is that one pipe mode.", extra=1.0) as v:
            self.sfx("sweep")
            self.play(area.animate.set_fill(opacity=0.12), FadeIn(band), run_time=0.7)
            self.maths(r"\sqrt{\int_{35}^{55} G\, df} = " + f"{D.RMS_BAND:.2f}" + r"\ g_{\mathrm{rms}}",
                       f"√(∫₃₅⁵⁵ G df) = {D.RMS_BAND:.2f} g RMS", size=36, rt=0.7)
            self.w_say("Brace that mode!")
            self.focus([band.copy(), lcur.copy()], f"{pct:.0f} % of the mean square", BLUEc, hold=0.4)
        self.w_hush()
        self.maths_clear()
        self.clear_board(lax, lfl, lyl, lcur, area, band, *self.badges)
        self.badges = []

    # ------------------------------------------------------------ recap
    def p_close(self):
        self.header("RECAP", "Power per hertz")

        def card(title, color, rows):
            box = RoundedRectangle(corner_radius=0.18, width=4.9, height=2.6, stroke_color=color, stroke_width=3,
                                   fill_color=PANEL, fill_opacity=1)
            tt = T(title, 34, color, BOLD)
            body = VGroup(*[T(rw, 22, c_, BOLD) for rw, c_ in rows]).arrange(DOWN, aligned_edge=LEFT, buff=0.18)
            inner = VGroup(tt, body).arrange(DOWN, aligned_edge=LEFT, buff=0.3)
            if inner.width > box.width - 0.6:
                inner.scale_to_fit_width(box.width - 0.6)
            inner.move_to(box)
            return VGroup(box, tt, body)

        left = card("SPECTRUM", INK2, [("tones: read the height", INK), ("noise floor moves with", INK2),
                                       ("the record length", INK2)])
        right = card("PSD", ORANGEc, [("random: power per hertz", INK), ("area = mean square", INK2),
                                      ("average pieces to smooth", INK2)])
        VGroup(left, right).arrange(RIGHT, buff=0.4).move_to(RIGHT * 1.5 + UP * 0.2)
        site = T("nodallab.dev", 22, MUTED, BOLD).move_to(FIG(0.97, 0.94), aligned_edge=RIGHT).set_z_index(80)
        with self.line("Spectrum: read tones by height. PSD: read random by area.", extra=1.6) as v:
            self.sfx("whoosh")
            self.play(FadeIn(left, shift=UP * 0.2), run_time=0.5)
            self.play(FadeIn(right, shift=UP * 0.2), FadeIn(site), run_time=0.5)
            self.ensure_wiggle()
            self.w_shape("sine", rt=0.5)
            self.w_feel("wink")
            self.w_say("See you in the Lab!")
        self.drop_caption()
        self.wait(0.3)
        veil = Rectangle(width=FW + 1, height=FH + 1, stroke_width=0, fill_color="#000000", fill_opacity=1).set_z_index(99)
        self.play(FadeIn(veil), run_time=1.6)
        self.wait(0.4)


class ColdOpenOnly(PSDFilm):
    PARTS = ["f_cold"]


class HookOnly(PSDFilm):
    PARTS = ["p_hook"]


class DensityOnly(PSDFilm):
    PARTS = ["p_hook", "p_density"]


class WelchOnly(PSDFilm):
    PARTS = ["p_welch"]


class PipeOnly(PSDFilm):
    PARTS = ["p_pipe"]


class AreaOnly(PSDFilm):
    PARTS = ["p_pipe", "p_area"]


class CloseOnly(PSDFilm):
    PARTS = ["p_close"]


class AreaCloseOnly(PSDFilm):
    PARTS = ["p_area", "p_close"]          # the stretch where the 10:10 STORY run stopped; p_area builds its own axes
