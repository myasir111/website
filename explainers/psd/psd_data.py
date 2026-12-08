"""Signals, PSDs and the physics checks for the PSD film (NumPy/SciPy only, no Manim).
python psd_data.py   prints every claim the captions make, re-derived from the data."""
import numpy as np
from scipy.signal import welch

PI = np.pi
FS = 1000.0                       # sample rate (Hz) of every signal in the film
SIGMA = 1.0                       # white noise, 1 g RMS
F_TONE, A_TONE = 80.0, 0.5        # the buried tone: 0.5 g at 80 Hz (on a bin for 1 s and 4 s records)
T_SHORT, T_LONG = 1.0, 4.0
_rng = np.random.default_rng(2026)
_noise = SIGMA * _rng.standard_normal(int(FS * T_LONG))


def demo(T):
    """the tone + noise record, the first T seconds of the same 4 s run"""
    n = int(FS * T)
    t = np.arange(n) / FS
    return t, A_TONE * np.sin(2 * PI * F_TONE * t) + _noise[:n]


def amp_spectrum(x):
    """single-sided amplitude spectrum (g), rectangular window"""
    X = np.fft.rfft(x)
    a = 2 * np.abs(X) / len(x)
    a[0] /= 2
    return np.fft.rfftfreq(len(x), 1 / FS), a


def periodogram(x):
    """one-sided PSD (g^2/Hz) of the whole record, rectangular window:  G = 2 |X|^2 / (N fs)"""
    X = np.fft.rfft(x)
    G = 2 * np.abs(X) ** 2 / (len(x) * FS)
    G[0] /= 2
    if len(x) % 2 == 0:
        G[-1] /= 2
    return np.fft.rfftfreq(len(x), 1 / FS), G


def seg_psds(x, nper, fs=FS):
    """Welch's pieces: Hann-windowed, 50 % overlap, one PSD per piece. Their mean is Welch's PSD."""
    w = np.hanning(nper + 1)[:-1]            # periodic Hann (same as scipy's default)
    step = nper // 2
    starts = list(range(0, len(x) - nper + 1, step))
    out = []
    for s in starts:
        X = np.fft.rfft(w * x[s:s + nper])
        P = 2 * np.abs(X) ** 2 / (fs * (w ** 2).sum())
        P[0] /= 2
        P[-1] /= 2
        out.append(P)
    return np.fft.rfftfreq(nper, 1 / fs), np.array(out), np.array(starts) / fs


T1, X1 = demo(T_SHORT)
T4, X4 = demo(T_LONG)
FA1, A1 = amp_spectrum(X1)
FA4, A4 = amp_spectrum(X4)
FP1, P1 = periodogram(X1)
FP4, P4 = periodogram(X4)
G_WHITE = 2 * SIGMA ** 2 / FS                                   # 0.002 g^2/Hz
NPER = 250                                                      # 0.25 s pieces -> 4 Hz bins
FW_, SEGS, SEG_T = seg_psds(X4, NPER)
WELCH = SEGS.mean(0)

# ---------------------------------------------------------------- 3D 'stack of sines' (hook): the 1 s record, bin by bin
#   x(t) = sum_k A_k cos(2 pi f_k t + phi_k);  A_k is exactly the FFT amplitude A1[k]
STACK_T = np.arange(241) / 2400.0               # a 0.1 s slice, finely sampled for drawing
STACK_K = np.arange(1, 201)                     # bins 1..200 (1 Hz apart for the 1 s record)
_X1f = np.fft.rfft(X1)
STACK_A = 2 * np.abs(_X1f[STACK_K]) / len(X1)
STACK_PH = np.angle(_X1f[STACK_K])
STACK = STACK_A[:, None] * np.cos(2 * PI * STACK_K[:, None] * STACK_T[None, :] + STACK_PH[:, None])
STACK_SUM = STACK.sum(0)                        # the 0-200 Hz part of the signal: what the stack adds up to
# adding them back up, biggest first (the tone, then the strongest noise sines): running sums after 1, 2, ... 200
STACK_ORDER = np.argsort(-STACK_A, kind="stable")
STACK_CUM = np.cumsum(STACK[STACK_ORDER], axis=0)              # row n-1 = sum of the n biggest sines


def stack_agree(n):
    """for the n-th sine added (n >= 2): True where it pushes the running sum further the same way (they add),
    False where it pulls against it (they cancel)"""
    return np.sign(STACK_CUM[n - 2]) == np.sign(STACK[STACK_ORDER[n - 1]])

# ---------------------------------------------------------------- the pipe: turbulence rings a mode, plus a pump tone
RPM = 1500.0
F_PUMP, A_PUMP = RPM / 60, 0.3     # 25 Hz, 0.3 g
F_N, ZETA = 45.0, 0.03             # pipe mode
RMS_MODE = 0.5                     # g RMS of the mode's response
T_PIPE = 256.0                     # long enough (127 averages) that the hump's width reads the damping well
NPER_P = 4000                      # 4 s pieces -> 0.25 Hz bins
_n = int(FS * T_PIPE)
TP = np.arange(_n) / FS
_f = np.fft.rfftfreq(_n, 1 / FS)
_r = _f / F_N
_H = 1 / (1 - _r ** 2 + 2j * ZETA * _r)                   # SDOF response to white turbulence forcing
_mode = np.fft.irfft(np.fft.rfft(np.random.default_rng(7).standard_normal(_n)) * _H, _n)
_mode *= RMS_MODE / _mode.std()
_floor = 0.02 * np.random.default_rng(8).standard_normal(_n)   # sensor noise
XP = _mode + A_PUMP * np.sin(2 * PI * F_PUMP * TP) + _floor
FPW, SEGP, _ = seg_psds(XP, NPER_P)
GP = SEGP.mean(0)
DF_P = FPW[1] - FPW[0]
BAND = (35.0, 55.0)                # 'just the hump'


def half_power(f, G, lo=35.0, hi=60.0):
    """peak and half-power width of the hump (linear interpolation at the crossings)"""
    m = (f >= lo) & (f <= hi)
    fs_, gs = f[m], G[m]
    k = int(np.argmax(gs))
    half = gs[k] / 2
    i = k
    while i > 0 and gs[i] > half:
        i -= 1
    j = k
    while j < len(gs) - 1 and gs[j] > half:
        j += 1
    fl = np.interp(half, [gs[i], gs[i + 1]], [fs_[i], fs_[i + 1]])
    fr = np.interp(half, [gs[j], gs[j - 1]], [fs_[j], fs_[j - 1]])
    return fs_[k], gs[k], fl, fr


F_PEAK, G_PEAK, F_HL, F_HR = half_power(FPW, GP)
ZETA_EST = (F_HR - F_HL) / (2 * F_PEAK)
RMS_TIME = float(XP.std())
RMS_AREA = float(np.sqrt(GP.sum() * DF_P))
_bm = (FPW >= BAND[0]) & (FPW <= BAND[1])
RMS_BAND = float(np.sqrt(GP[_bm].sum() * DF_P))
_Xf = np.fft.rfft(XP)
_Xf[(_f < BAND[0]) | (_f > BAND[1])] = 0
RMS_BAND_TIME = float(np.fft.irfft(_Xf, _n).std())


def physics_check():
    out = []

    def chk(ok, claim, detail=""):
        out.append((bool(ok), claim, detail))

    k1, k4 = int(F_TONE * T_SHORT), int(F_TONE * T_LONG)
    chk(abs(A1[k1] - A_TONE) < 0.1 * A_TONE and abs(A4[k4] - A_TONE) < 0.1 * A_TONE,
        "FFT: the tone reads about 0.5 g in both records", f"{A1[k1]:.3f} g (1 s), {A4[k4]:.3f} g (4 s)")
    fl1 = np.delete(A1[1:], k1 - 1).mean()
    fl4 = np.delete(A4[1:], k4 - 1).mean()
    chk(abs(fl1 / fl4 - 2) < 0.2, "FFT: 4x longer record, the noise floor halves (1/sqrt(T))",
        f"floor {fl1:.4f} g vs {fl4:.4f} g, ratio {fl1 / fl4:.2f}")
    g1 = np.delete(P1[1:-1], k1 - 1).mean()
    g4 = np.delete(P4[1:-1], k4 - 1).mean()
    chk(abs(g1 / G_WHITE - 1) < 0.1 and abs(g4 / G_WHITE - 1) < 0.06,
        f"PSD: both records give the same noise floor, 2 sigma^2 / fs = {G_WHITE:g} g^2/Hz",
        f"{g1:.5f} (1 s), {g4:.5f} (4 s)")
    chk(abs(P4[k4] / P1[k1] - 4) < 0.8, "PSD: the tone's height grows 4x with the 4x longer record",
        f"{P1[k1]:.3f} -> {P4[k4]:.3f} g^2/Hz, x{P4[k4] / P1[k1]:.2f}")
    chk(abs(P4[k4] / T_LONG / (P1[k1] / T_SHORT) - 1) < 0.05 and abs(P4[k4] / T_LONG / (A_TONE ** 2 / 2) - 1) < 0.25,
        "PSD: the tone's area (height x bin width) is the same in both records, about A^2/2",
        f"{P1[k1] / T_SHORT:.3f} and {P4[k4] / T_LONG:.3f} g^2")
    n1 = len(X1)
    kk = np.arange(1, n1 // 2)
    tt = T1[:200]
    sines = (2 * np.abs(_X1f[kk]) / n1)[:, None] * np.cos(2 * PI * kk[:, None] * tt[None, :] + np.angle(_X1f[kk])[:, None])
    rec = _X1f[0].real / n1 + sines.sum(0) + _X1f[n1 // 2].real / n1 * np.cos(PI * np.arange(200))
    chk(np.allclose(rec, X1[:200], atol=1e-9), "3D stack: the record is exactly a sum of sines, one per FFT bin",
        f"max error {np.abs(rec - X1[:200]).max():.1e} g")
    chk(np.allclose(STACK_A, A1[STACK_K]) and abs(STACK_A[int(F_TONE) - 1] - A_TONE) < 0.1 * A_TONE,
        "3D stack: each sine's height is the FFT amplitude (side view = the spectrum)",
        f"80 Hz sine {STACK_A[int(F_TONE) - 1]:.3f} g")
    grow = all(np.all(np.abs(STACK_CUM[n - 1])[stack_agree(n)] >= np.abs(STACK_CUM[n - 2])[stack_agree(n)] - 1e-12)
               for n in range(2, 9))
    shrink = all(np.all(np.abs(STACK_CUM[n - 1])[~stack_agree(n)] <= np.abs(STACK_CUM[n - 2])[~stack_agree(n)]
                        + np.abs(STACK[STACK_ORDER[n - 1]])[~stack_agree(n)] + 1e-12) for n in range(2, 9))
    chk(STACK_ORDER[0] == int(F_TONE) - 1 and np.allclose(STACK_CUM[-1], STACK_SUM) and grow and shrink,
        "3D add-up: tone first; where a sine agrees the sum grows (green), where it clashes it is pulled back (red); "
        "all 200 = the signal", f"first {STACK_K[STACK_ORDER[0]]} Hz, final error {np.abs(STACK_CUM[-1] - STACK_SUM).max():.1e} g")
    nz = np.r_[1:k4 - 8, k4 + 9:len(P4) - 1]
    sc_raw = P4[nz].std() / P4[nz].mean()
    nzw = np.r_[1:int(F_TONE / 4) - 2, int(F_TONE / 4) + 3:len(WELCH) - 1]
    sc_w = WELCH[nzw].std() / WELCH[nzw].mean()
    chk(abs(sc_raw - 1) < 0.15, "one record: each bin scatters by about its own height (+-100 %)", f"std/mean {sc_raw:.2f}")
    chk(len(SEGS) == 31 and sc_w < 0.3 and sc_raw / sc_w > 4,
        "31 averaged pieces: the scatter drops about 1/sqrt(K)", f"{len(SEGS)} pieces, std/mean {sc_w:.2f}, {sc_raw / sc_w:.1f}x smoother")
    ref = welch(X4, FS, nperseg=NPER, noverlap=NPER // 2, detrend=False)[1]
    chk(np.allclose(ref, WELCH, rtol=1e-9, atol=1e-15), "our averaging is exactly Welch's method (scipy.signal.welch)")
    chk(FP4[1] - FP4[0] == 0.25 and FW_[1] - FW_[0] == 4.0, "bins: 0.25 Hz for the whole 4 s, 4 Hz for 0.25 s pieces")
    chk(F_PUMP == 25.0, "1,500 rpm = 25 Hz")
    pk = FPW[np.argmax(GP)]
    chk(abs(pk - F_PUMP) <= DF_P, "pipe PSD: the tallest spike is the pump at 25 Hz", f"{pk:.2f} Hz")
    chk(abs(F_PEAK - F_N) < 1.0, "pipe PSD: the hump peaks at the 45 Hz mode", f"{F_PEAK:.2f} Hz")
    chk(abs(ZETA_EST / ZETA - 1) < 0.1, "half-power width gives the damping, zeta = df / 2 fn = 3 %",
        f"df = {F_HR - F_HL:.2f} Hz, zeta = {100 * ZETA_EST:.2f} %")
    chk(abs(RMS_AREA / RMS_TIME - 1) < 0.02, "area under the PSD = mean square: sqrt(area) = time-signal RMS",
        f"{RMS_AREA:.3f} vs {RMS_TIME:.3f} g")
    chk(abs(RMS_BAND / RMS_BAND_TIME - 1) < 0.05, "area over 35-55 Hz = RMS of just that band",
        f"{RMS_BAND:.3f} vs {RMS_BAND_TIME:.3f} g (band-passed signal)")
    return out


if __name__ == "__main__":
    bad = 0
    for ok, claim, det in physics_check():
        bad += not ok
        print(f"{'OK  ' if ok else 'FAIL'}  {claim}" + (f"   ({det})" if det else ""))
    print(f"pipe: peak {G_PEAK:.4f} g2/Hz, spike {GP.max():.4f}, rms {RMS_TIME:.3f}, band {RMS_BAND:.3f}, zeta {ZETA_EST:.4f}")
    print("failures:", bad)
