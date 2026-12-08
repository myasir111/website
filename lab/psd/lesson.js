// Lesson S8: the power spectral density. Derive why the FFT's noise floor moves with the record length, how dividing
// by the bin width fixes it (power per hertz), why a tone does the opposite, why the area is the mean square, why one
// record is jagged and how Welch's averaging smooths it, and how the half-power width of a hump gives the damping;
// then read the pipe from the film and a random vibration test by hand.
(function () {
  const { TAU, ease } = Lab;
  const r = String.raw;
  const F = (v, d = 4) => { const x = +(+v).toFixed(d); return (Object.is(x, -0) || Math.abs(x) < 1e-12 ? 0 : x).toString(); };
  const SUP = (n) => String(n).replace(/-/g, '⁻').replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);

  // ---- truth: every number on the boards is computed here, from one seeded record
  const FS = 1000, SIG = 1, F0 = 80, A0 = 0.5;                 // the film's demo: 0.5 g at 80 Hz in 1 g RMS of white noise
  const G_WHITE = 2 * SIG * SIG / FS;                          // 0.002 g²/Hz
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const NOISE = (() => { const u = rng(114), out = new Float64Array(8000); for (let i = 0; i < out.length; i += 2) {
    const a = Math.max(u(), 1e-12), b = u(), m = SIG * Math.sqrt(-2 * Math.log(a)); out[i] = m * Math.cos(TAU * b); out[i + 1] = m * Math.sin(TAU * b); } return out; })();
  const X = (n) => A0 * Math.sin(TAU * F0 * n / FS) + NOISE[n];

  const tables = {};
  function trig(N) { if (!tables[N]) { const c = new Float64Array(N), s = new Float64Array(N); for (let i = 0; i < N; i++) { c[i] = Math.cos(TAU * i / N); s[i] = Math.sin(TAU * i / N); } tables[N] = [c, s]; } return tables[N]; }
  // |X_k|² for k = 0..kmax of x[n0 .. n0+N-1] (optionally windowed), by a direct sum
  function power(n0, N, kmax, w) {
    const [c, s] = trig(N), out = new Float64Array(kmax + 1), v = new Float64Array(N);
    for (let n = 0; n < N; n++) v[n] = X(n0 + n) * (w ? w[n] : 1);
    for (let k = 0; k <= kmax; k++) { let re = 0, im = 0, idx = 0; for (let n = 0; n < N; n++) { re += v[n] * c[idx]; im -= v[n] * s[idx]; idx += k; if (idx >= N) idx -= N; } out[k] = re * re + im * im; }
    return out;
  }
  const memo = {};
  function spec(T) {                                           // one record T s long: amplitude and PSD, 0..200 Hz
    const key = 's' + T; if (memo[key]) return memo[key];
    const N = Math.round(FS * T), P = power(0, N, Math.round(200 * T));
    const amp = Array.from(P, (p, k) => (k ? 2 : 1) * Math.sqrt(p) / N), G = Array.from(P, (p, k) => (k ? 2 : 1) * p / (N * FS));
    return (memo[key] = { T, N, df: 1 / T, amp, G, f: amp.map((_, k) => k / T) });
  }
  function full1() {                                           // the 1 s record, every bin to 500 Hz (for the area)
    if (memo.full) return memo.full;
    const N = 1000, P = power(0, N, N / 2), G = Array.from(P, (p, k) => (k === 0 || k === N / 2 ? 1 : 2) * p / (N * FS));
    let ms = 0; for (let n = 0; n < N; n++) ms += X(n) * X(n);
    return (memo.full = { G, ms: ms / N });
  }
  const noiseBins = (arr, kTone, gap, k1 = 1) => arr.filter((_, k) => k >= k1 && Math.abs(k - kTone) > gap);
  const mean = (a) => a.reduce((p, q) => p + q, 0) / a.length;
  const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((v) => (v - m) ** 2))); };
  function welch(Ts) {                                         // Hann pieces of Ts seconds, 50 % overlap, over the 4 s record
    const key = 'w' + Ts; if (memo[key]) return memo[key];
    const N = Math.round(FS * Ts), kmax = Math.round(200 * Ts), w = new Float64Array(N);
    let sw = 0; for (let n = 0; n < N; n++) { w[n] = 0.5 - 0.5 * Math.cos(TAU * n / N); sw += w[n] * w[n]; }
    const G = new Float64Array(kmax + 1); let K = 0;
    for (let n0 = 0, hop = Math.floor(N / 2); n0 + N <= 4000; n0 += hop) { const P = power(n0, N, kmax, w); for (let k = 0; k <= kmax; k++) G[k] += (k ? 2 : 1) * P[k] / (FS * sw); K++; }
    for (let k = 0; k <= kmax; k++) G[k] /= K;
    const nz = noiseBins(Array.from(G), F0 * Ts, 3);
    return (memo[key] = { Ts, K, df: 1 / Ts, G: Array.from(G), f: Array.from(G, (_, k) => k / Ts), scatter: sd(nz) / mean(nz), level: mean(nz) });
  }
  const RHO2 = 1 / 36;                                         // Hann, 50 % overlap: neighbouring pieces correlate by ρ = 1/6
  const scatterTheory = (K) => Math.sqrt((1 + 2 * RHO2 * (1 - 1 / K)) / K);

  // SDOF response to white forcing, and what a Hann-windowed analyser with bins df makes of it
  const H2 = (f, fn, z) => { const q = f / fn; return 1 / ((1 - q * q) ** 2 + (2 * z * q) ** 2); };
  const sinc = (v) => (Math.abs(v) < 1e-9 ? 1 : Math.sin(Math.PI * v) / (Math.PI * v));
  const hannP = (v) => (2 * (0.5 * sinc(v) + 0.25 * sinc(v - 1) + 0.25 * sinc(v + 1))) ** 2;   // 1 at v = 0, area 1.5 bins
  function seen(fn, z, df, lo, hi) {                           // the hump as the analyser shows it: bins and their values
    const key = ['h', fn, z, df, lo, hi].join(); if (memo[key]) return memo[key];
    const fs = [], ys = [], du = df / 24;
    for (let f = Math.ceil(lo / df) * df; f <= hi + 1e-9; f += df) {
      let a = 0, wsum = 0; for (let u = -6 * df; u <= 6 * df; u += du) { const w = hannP(u / df); a += w * H2(f - u, fn, z); wsum += w; }
      fs.push(f); ys.push(a / wsum);
    }
    return (memo[key] = [fs, ys]);
  }
  function halfPower(fs, ys) {                                 // peak, then linear interpolation at the half-height crossings
    let k = 0; ys.forEach((y, i) => { if (y > ys[k]) k = i; });
    const h = ys[k] / 2; let i = k, j = k;
    while (i > 0 && ys[i] > h) i--; while (j < ys.length - 1 && ys[j] > h) j++;
    const lerp = (a, b) => fs[a] + (h - ys[a]) / (ys[b] - ys[a]) * (fs[b] - fs[a]);
    return { fp: fs[k], gp: ys[k], f1: lerp(i, i + 1), f2: lerp(j, j - 1) };
  }
  const integ = (f, a, b, n = 20000) => { let s = 0; const d = (b - a) / n; for (let i = 0; i <= n; i++) s += (i === 0 || i === n ? 0.5 : 1) * f(a + i * d); return s * d; };

  // the pipe from the film (psd_data.py): its measured numbers, and an exact model of the same PSD
  const PIPE = { fp: 25, Ap: 0.3, fn: 45, z: 0.03, rms: 0.5, f1: 43.54, f2: 46.25, gpk: 0.0588, tot: 0.543, band: 0.480 };
  const pipeG = (f) => PIPE.rms ** 2 * H2(f, PIPE.fn, PIPE.z) * 4 * PIPE.z / (Math.PI * PIPE.fn)
    + (PIPE.Ap ** 2 / 2) * hannP((f - PIPE.fp) / 0.25) / (1.5 * 0.25) + 2 * 0.02 ** 2 / FS;
  const TEST = { G0: 0.04, f1: 20, f2: 2000, fn: 150, Q: 10 };

  // ---- board helpers
  function frame(g, P, xt, yt, o = {}) {                       // axes along the bottom and left, whatever the y range
    const ctx = g.ctx, c = g.col, yb = P.t + P.h;
    ctx.strokeStyle = c.line; ctx.lineWidth = 1; ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(P.l, yb); ctx.lineTo(P.l + P.w, yb); ctx.moveTo(P.l, P.t); ctx.lineTo(P.l, yb); ctx.stroke();
    xt.forEach(([x, s]) => g.text(s, P.X(x), yb + 13, { size: 11 }));
    yt.forEach(([y, s]) => g.text(s, P.l - 6, P.Y(y), { size: 11, align: 'right' }));
    if (o.ylab) g.text(o.ylab, P.l + 4, P.t - 8, { size: 11, align: 'left' });
  }
  const logTicks = (d0, d1) => { const t = []; for (let d = d0; d <= d1; d++) t.push([d, `10${SUP(d)}`]); return t; };
  function trace(g, P, fs, ys, o = {}) {                       // a polyline through (f, y), clipped to the plot
    const ctx = g.ctx; ctx.save(); ctx.beginPath(); ctx.rect(P.l - 2, P.t - 4, P.w + 4, P.h + 8); ctx.clip();
    const n = Math.max(2, Math.round(fs.length * (o.k ?? 1)));
    const pass = (w, a) => { ctx.globalAlpha = a; ctx.lineWidth = w; ctx.strokeStyle = o.color; ctx.lineJoin = 'round'; ctx.setLineDash(o.dash || []);
      ctx.beginPath(); for (let i = 0; i < n && i < fs.length; i++) { const x = P.X(fs[i]), y = P.Y(Math.max(P.y0 - 1, Math.min(P.y1 + 1, ys[i]))); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); };
    if (o.glow) pass((o.width || 2) * 3.2, 0.14 * (o.alpha ?? 1));
    pass(o.width || 2, o.alpha ?? 1); ctx.restore(); ctx.globalAlpha = 1; ctx.setLineDash([]);
  }
  function hline(g, P, y, color, label, o = {}) {
    const ctx = g.ctx; ctx.strokeStyle = color; ctx.lineWidth = o.width || 2; ctx.setLineDash(o.dash || [7, 5]);
    ctx.beginPath(); ctx.moveTo(P.l, P.Y(y)); ctx.lineTo(P.l + P.w, P.Y(y)); ctx.stroke(); ctx.setLineDash([]);
    if (label) {                                                // on a dark backing, so a noisy trace can't hide it
      const ty = P.Y(y) + (o.below ? 11 : -10); g.ctx.font = '600 11px JetBrains Mono, ui-monospace, monospace';
      const tw = g.ctx.measureText(label).width; g.ctx.fillStyle = g.col.bg; g.ctx.globalAlpha = 0.85;
      g.ctx.fillRect(P.l + P.w - 8 - tw, ty - 8, tw + 8, 16); g.ctx.globalAlpha = 1;
      g.text(label, P.l + P.w - 4, ty, { size: 11, align: 'right', color, weight: 600 });
    }
  }
  const L10 = (v) => Math.log10(Math.max(v, 1e-12));
  const fTicks = (list, unit = 'Hz') => list.map((f, i) => [f, i === list.length - 1 ? `${f} ${unit}` : `${f}`]);
  const RECS = [['0.5', '½ s'], ['1', '1 s'], ['2', '2 s'], ['4', '4 s'], ['8', '8 s']];

  // the amplitude spectra of the 1 s and 4 s records, with their floors (the puzzle)
  function twoFFTs(g, t, api) {
    const c = g.col, P = g.plot({ box: [0.08, 0.1, 0.86, 0.66], x: [0, 200], y: [0, 0.6] });
    frame(g, P, fTicks([0, 40, 80, 120, 160, 200]), [[0, '0'], [0.3, '0.3'], [0.6, '0.6 g']], { ylab: 'amplitude (g)' });
    const a = spec(1), b = spec(4), k1 = ease(t / 1), k2 = ease((t - 0.8) / 1);
    trace(g, P, a.f, a.amp, { color: c.blue, width: 1.6, k: k1 });
    trace(g, P, b.f, b.amp, { color: c.orange, width: 1.1, k: k2, alpha: 0.9 });
    const m1 = mean(noiseBins(a.amp, 80, 2)), m4 = mean(noiseBins(b.amp, 320, 2));
    if (t > 1.9) { hline(g, P, m1, c.blue, `1 s floor ${F(m1, 3)} g`); hline(g, P, m4, c.orange, `4 s floor ${F(m4, 3)} g`, { dash: [3, 4], below: true }); }
    api.legend([['1 s record', c.blue], ['4 s record (same noise, longer)', c.orange]]);
    return [m1, m4];
  }

  // ---- the examples
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const newEx = (s) => {
    const z = pick([0.02, 0.025, 0.03, 0.04, 0.05]), fn = pick([30, 42, 55, 68, 90, 120]);
    s.ex = { G0: pick([0.0005, 0.001, 0.002, 0.004]), f1: 5, f2: pick([500, 1000]), fn, z, gp: pick([0.02, 0.05, 0.08, 0.12]) };
    s.ex.lo = +(fn * (1 - z)).toFixed(2); s.ex.hi = +(fn * (1 + z)).toFixed(2); s.showSol = false;
  };
  const exNums = (s) => {
    const e = s.ex, df = e.hi - e.lo, fp = (e.hi + e.lo) / 2, z = df / (2 * fp);
    const flat = Math.sqrt(e.G0 * (e.f2 - e.f1)), hump = Math.sqrt(Math.PI * z * fp * e.gp);
    return { df, fp, z, flat, hump, tot: Math.hypot(flat, hump) };
  };

  // ---- the working
  const WORK = [];

  // 1. Goal
  WORK.push([
    ['>By the end of this lesson we will have answered:'],
    ['>Why does the noise floor of an FFT move when the record gets longer?'],
    ['>What does “per hertz” fix, and why does a tone then do the opposite?'],
    ['>Why is the area under a PSD the mean square, and how do you smooth a jagged one without cheating?'],
    ['>How does the width of a hump give the damping?'],
    ['>Then we solve two examples with every operation shown, and you try one yourself.'],
  ]);

  // 2. Tools
  WORK.push([
    ['>A record of \\(N\\) samples taken \\(f_s\\) times a second lasts \\(T=N/f_s\\). Its discrete Fourier transform (Lesson S4) and the spacing of its bins:'],
    [r`X_k=\sum_{n=0}^{N-1}x_n\,e^{-i2\pi kn/N},\qquad \Delta f=\frac{f_s}{N}=\frac1T`, '', 'A'],
    ['>Parseval: the energy is the same counted sample by sample or bin by bin. Divide by \\(N\\) and the left side is the mean square:'],
    [r`\frac1N\sum_{n}x_n^2=\frac1{N^2}\sum_{k=0}^{N-1}|X_k|^2`, '', 'B'],
    ['>A sine of amplitude \\(A\\) has mean square \\(A^2/2\\). If it sits on a bin, that bin reads \\(|X_k|=AN/2\\), so the amplitude spectrum is'],
    [r`A_k=\frac{2|X_k|}{N},\qquad \overline{x^2}_{\text{sine}}=\frac{A^2}{2}`, '', 'C'],
    ['>White noise: every sample independent, mean zero, mean square \\(\\sigma^2\\). In \\(|X_k|^2\\) the cross terms between different samples average to zero, and each of the \\(N\\) squares gives \\(\\sigma^2\\):'],
    [r`\mathrm E\,|X_k|^2=N\sigma^2`, '← the same in every bin: that is what “white” means', 'D'],
    ['>On the board: the 1 s record, and its mean square counted both ways.'],
  ]);

  // 3. The floor moves
  WORK.push([
    ['>Put (D) into the amplitude of (C):'],
    [r`\mathrm E\,A_k^2=\frac{4}{N^2}\,\mathrm E|X_k|^2=\frac{4\sigma^2}{N}=\frac{4\sigma^2}{f_sT}`, '', 1],
    [r`A_{\text{rms}}=\frac{2\sigma}{\sqrt{f_sT}}`, '← the floor falls as 1/√T', 2, 'box'],
    ['>With \\(\\sigma=1\\) g and \\(f_s=1000\\) Hz:'],
    [r`T=1\ \text s:\ \frac{2}{\sqrt{1000}}=0.063\ \text g,\qquad T=4\ \text s:\ \frac{2}{\sqrt{4000}}=0.032\ \text g`, '', 3],
    ['>Four times longer, half the floor. (The line you see is the mean bin height, \\(\\sqrt\\pi\\,\\sigma/\\sqrt N\\): 0.056 and 0.028 g. Same ratio.) The noise did not change; the bins got narrower, so each one holds less of it.'],
  ]);

  // 4. Per hertz
  WORK.push([
    ['>Each bin holds the mean square \\(A_k^2/2\\), by (C). Divide by how wide the bin is:'],
    [r`G_k=\frac{A_k^2/2}{\Delta f}=\frac{2|X_k|^2}{N^2}\cdot T=\frac{2|X_k|^2}{N\,f_s}`, '← power per hertz, in g²/Hz', 4, 'box'],
    ['>Its expected value, by (D):'],
    [r`\mathrm E\,G_k=\frac{2N\sigma^2}{Nf_s}=\frac{2\sigma^2}{f_s}`, '← no T left', 5, 'box'],
    [r`\sigma=1\ \text g,\ f_s=1000\ \text{Hz}:\quad \frac{2\times1^2}{1000}=0.002\ \text{g}^2/\text{Hz}`, '', 6],
    ['>A check that needs no FFT: the noise spreads its \\(\\sigma^2\\) evenly from 0 to \\(f_s/2=500\\) Hz, and \\(1/500=0.002\\). The 2 in (4) folds the negative frequencies onto the positive ones (not at 0 Hz or \\(f_s/2\\), which have no mirror).'],
  ]);

  // 5. A tone
  WORK.push([
    ['>A tone on a bin keeps its amplitude, \\(A_k=A\\), whatever \\(T\\). Put it into (4):'],
    [r`G_{\text{tone}}=\frac{A^2/2}{\Delta f}=\frac{A^2}{2}\,T`, '← grows with the record', 7, 'box'],
    [r`A=0.5\ \text g:\quad T=1\ \text s:\ 0.125\ \text{g}^2/\text{Hz},\qquad T=4\ \text s:\ 0.5\ \text{g}^2/\text{Hz}`, '', 8],
    ['>Its area, height times bin width, does not move:'],
    [r`G_{\text{tone}}\,\Delta f=\frac{A^2}{2}=0.125\ \text{g}^2`, '', 9, 'box'],
    ['>So a PSD is the right scale for noise, the wrong one for a tone’s height. Read tones from the amplitude spectrum, or from their area on the PSD. (On the board a peak can read a little off 0.125 or 0.5: the noise in that bin adds to the tone with a random phase.)'],
  ]);

  // 6. Area
  WORK.push([
    ['>Start from (B). For a real signal \\(|X_{N-k}|=|X_k|\\) (the mirror, Lesson S4), so fold the sum onto \\(0\\le k\\le N/2\\):'],
    [r`\overline{x^2}=\frac{1}{N^2}\Big(|X_0|^2+2\sum_{k=1}^{N/2-1}|X_k|^2+|X_{N/2}|^2\Big)`, '', 10],
    ['>Each term is a bin of (4) times its width: \\(G_k\\Delta f=\\dfrac{2|X_k|^2}{Nf_s}\\cdot\\dfrac{f_s}{N}=\\dfrac{2|X_k|^2}{N^2}\\). So'],
    [r`\overline{x^2}=\sum_{k=0}^{N/2}G_k\,\Delta f\ \longrightarrow\ \int_0^{f_s/2}G(f)\,df`, '← the area is the mean square', 11, 'box'],
    [r`x_{\text{rms}}=\sqrt{\int G\,df},\qquad x_{\text{rms}}\big|_{f_1}^{f_2}=\sqrt{\int_{f_1}^{f_2}G\,df}`, '← and any band on its own', 12, 'box'],
    ['>This is exact, not an approximation: it is Parseval with the bins counted per hertz. It only works on a linear scale; on a log axis the eye badly overweights the low parts.'],
  ]);

  // 7. Scatter
  WORK.push([
    ['>\\(X_k\\) is a sum of \\(N\\) independent random terms, so its real and imaginary parts are Gaussian (central limit theorem), independent, each with mean square \\(N\\sigma^2/2\\). The sum of the squares of two such Gaussians follows an exponential distribution:'],
    [r`p(G)=\frac{1}{\bar G}\,e^{-G/\bar G},\qquad \text{mean }\bar G,\quad \text{standard deviation }\bar G`, '', 13],
    [r`\frac{\text{scatter}}{\text{level}}=\frac{\sigma_G}{\bar G}=1`, '← ±100 % in every bin, for any T', 14, 'box'],
    ['>A longer record gives more bins, each narrower, each just as uncertain. Length alone never smooths a PSD.'],
  ]);

  // 8. Welch
  WORK.push([
    ['>Cut the record into \\(K\\) pieces \\(T_s\\) long. Window each one (Hann, Lesson S5) to stop leakage, take its PSD, and average:'],
    [r`G_j(f_k)=\frac{2\,\big|\textstyle\sum_n w_n x_n e^{-i2\pi kn/N_s}\big|^2}{f_s\sum_n w_n^2},\qquad G(f_k)\approx\frac1K\sum_{j=1}^{K}G_j(f_k)`, '← dividing by Σw² keeps the noise level right', 15],
    ['>For independent pieces, the mean of \\(K\\) values scatters \\(1/\\sqrt K\\) as much as one value, so by (14):'],
    [r`\frac{\sigma_G}{\bar G}\approx\frac{1}{\sqrt K}`, '', 16, 'box'],
    ['>The price is resolution: each piece is shorter, so by (A)'],
    [r`\Delta f=\frac{1}{T_s}`, '', 17, 'box'],
    ['>With 50 % overlap a record \\(T\\) long holds \\(K=2T/T_s-1\\) pieces. Overlapping Hann pieces are slightly correlated (\\(\\rho=1/6\\)), which costs only about 3 %:'],
    [r`\frac{\sigma_G}{\bar G}=\sqrt{\frac{1+2\rho^2(1-1/K)}{K}}`, '', 18],
    [r`T=4\ \text s,\ T_s=0.25\ \text s:\quad K=\frac{2\times4}{0.25}-1=31,\quad \Delta f=4\ \text{Hz},\quad \frac{1}{\sqrt{31}}=0.18`, '← the film', 19],
  ]);

  // 9. Damping
  WORK.push([
    ['>Turbulence pushes a pipe mode with a broad, flat force. A single mode answers with \\(|H|^2\\) times that force, so the hump has the shape of'],
    [r`|H|^2=\frac{1}{(1-r^2)^2+(2\zeta r)^2},\qquad r=\frac{f}{f_n}`, '', 20],
    ['>Near the peak \\(r\\approx1\\): \\(1-r^2=(1-r)(1+r)\\approx2(1-r)\\) and \\(2\\zeta r\\approx2\\zeta\\):'],
    [r`|H|^2\approx\frac{1}{4\big[(1-r)^2+\zeta^2\big]}`, '', 21],
    ['>The peak, at \\(r=1\\), is \\(1/4\\zeta^2\\). It halves where \\((1-r)^2=\\zeta^2\\), that is \\(r=1\\pm\\zeta\\):'],
    [r`\Delta f=f_2-f_1=2\zeta f_n\quad\Longrightarrow\quad \zeta\approx\frac{\Delta f}{2f_n}`, '← half-power width', 22, 'box'],
    ['>The area under the whole hump is a standard integral (checked numerically on the board):'],
    [r`\int_0^\infty|H|^2\,df=\frac{\pi f_n}{4\zeta}=\Big(\frac{1}{4\zeta^2}\Big)\times\pi\zeta f_n`, '', 23],
    ['>So the mean square of one mode is its peak level times \\(\\pi\\zeta f_n\\). With (12):'],
    [r`x_{\text{rms, mode}}\approx\sqrt{\pi\,\zeta\,f_n\,G_{\text{peak}}}`, '← Miles’ equation, read off a PSD', 24, 'box'],
    ['>Only for light damping (\\(\\zeta\\lesssim0.1\\)) and modes well apart, and only if the bins are much narrower than the hump: at least five across \\(\\Delta f\\). Coarser bins widen it and overstate \\(\\zeta\\).'],
  ]);

  // 10. Example 1: the pipe
  WORK.push([
    ['>Worked example 1, the pipe from the film: 256 s of data, Hann pieces of 4 s (0.25 Hz bins, 127 averages). A spike, a hump and a floor. What are they, how much damping, and how much of the vibration is the hump?'],
    [r`f_{\text{pump}}=\frac{1500\ \text{rpm}}{60}=25\ \text{Hz}`, '← the spike: a tone', 25],
    ['>The hump peaks at 45 Hz, at 0.0588 g²/Hz. Half of that is 0.0294, crossed at 43.54 and 46.25 Hz. By (22):'],
    [r`\Delta f=46.25-43.54=2.71\ \text{Hz},\qquad \zeta=\frac{2.71}{2\times45}=0.030=3.0\,\%`, '', 26, 'box'],
    ['>Check the resolution: \\(2.71/0.25\\approx11\\) bins across the half-power width. Plenty.'],
    ['>The hump’s RMS by (24):'],
    [r`\sqrt{\pi\times0.030\times45\times0.0588}=\sqrt{0.250}=0.50\ \text g`, '← the film’s mode was made with 0.50 g', 27],
    ['>The spike’s RMS from its area, by (9): a 0.3 g tone has \\(0.3^2/2=0.045\\) g², so \\(0.21\\) g RMS. Add mean squares (different frequencies don’t interfere on average):'],
    [r`\sqrt{0.50^2+0.21^2}=\sqrt{0.295}=0.54\ \text g`, '← the raw signal’s RMS: 0.543 g', 28],
    ['>The area from 35 to 55 Hz alone gives 0.48 g, so that band carries \\(0.48^2/0.543^2=78\\,\\%\\) of the mean square. (The mode itself is \\(0.25/0.295=85\\,\\%\\); a little of it lies outside 35–55 Hz.) That one mode is what a brace or a support change has to deal with.'],
  ]);

  // 11. Example 2: a random test
  {
    const T2 = TEST, grms = Math.sqrt(T2.G0 * (T2.f2 - T2.f1)), z = 1 / (2 * T2.Q), gpk = T2.Q * T2.Q * T2.G0, resp = Math.sqrt(Math.PI * z * T2.fn * gpk);
    WORK.push([
      ['>Worked example 2. A shaker test: a flat 0.04 g²/Hz from 20 to 2000 Hz. A bracket on the test piece has \\(f_n=150\\) Hz and \\(Q=10\\). What does the table put in, and what does the bracket see?'],
      ['>The input is a rectangle, so by (11):'],
      [r`g_{\text{rms}}=\sqrt{0.04\times(2000-20)}=\sqrt{${F(T2.G0 * (T2.f2 - T2.f1), 2)}}=${F(grms, 2)}\ \text g`, '', 29, 'box'],
      ['>At resonance a lightly damped mode multiplies the input by \\(Q^2\\) in power, with \\(\\zeta=1/2Q\\):'],
      [r`\zeta=\frac{1}{2\times10}=${F(z, 2)},\qquad G_{\text{peak}}=Q^2\times0.04=${F(gpk, 2)}\ \text{g}^2/\text{Hz}`, '', 30],
      ['>By (24):'],
      [r`\sqrt{\pi\times${F(z, 2)}\times150\times${F(gpk, 2)}}=\sqrt{${F(Math.PI * z * T2.fn * gpk, 1)}}=${F(resp, 2)}\ \text g`, '', 31, 'box'],
      ['>That is Miles’ equation, \\(\\sqrt{\\tfrac\\pi2f_nQ\\,G_{\\text{in}}}\\), the same thing written with the input level instead of the response peak. (There is a calculator for it in the Tools.) For a peak, designers use about three times the RMS.'],
    ]);
  }

  // 12. Your turn
  WORK.push((s) => {
    if (!s.ex) newEx(s);
    const e = s.ex, E = exNums(s);
    const given = [
      ['>Your turn. A PSD with'],
      [r`\text{floor }${e.G0}\ \text{g}^2/\text{Hz from }${e.f1}\text{ to }${e.f2}\ \text{Hz};\quad\text{hump: peak }${e.gp}\ \text{g}^2/\text{Hz, half power at }${e.lo}\text{ and }${e.hi}\ \text{Hz}`, '', 32],
    ];
    if (!s.showSol) return given;
    return [
      ...given,
      ['>Damping, by (22), with \\(f_n\\) midway between the half-power points:'],
      [r`\zeta=\frac{${e.hi}-${e.lo}}{2\times${F(E.fp, 2)}}=${F(E.z, 4)}`, '', 33],
      ['>The floor, by (11), and the hump, by (24):'],
      [r`\sqrt{${e.G0}\times(${e.f2}-${e.f1})}=${F(E.flat, 3)}\ \text g,\qquad \sqrt{\pi\times${F(E.z, 4)}\times${F(E.fp, 2)}\times${e.gp}}=${F(E.hump, 3)}\ \text g`, '', 34],
      ['>Add the mean squares:'],
      [r`\sqrt{${F(E.flat, 3)}^2+${F(E.hump, 3)}^2}=${F(E.tot, 3)}\ \text g`, '', 35],
    ];
  });

  // 13. Summary
  WORK.push([
    ['>Everything in this lesson on one card:'],
    [r`G=\frac{A^2/2}{\Delta f}=\frac{2|X|^2}{Nf_s}\quad[\text{g}^2/\text{Hz}],\qquad \text{white noise: }\frac{2\sigma^2}{f_s}`, '← (4), (5)', '', 'box'],
    [r`\text{noise: read the level}\qquad\text{tones: read the area, }\tfrac{A^2}{2}`, '← (9)', '', 'box'],
    [r`\overline{x^2}=\int G\,df,\qquad x_{\text{rms}}=\sqrt{\int G\,df}`, '← (11), (12)', '', 'box'],
    [r`\text{one record: }\pm100\,\%;\quad K\text{ pieces: }\tfrac{1}{\sqrt K},\ \Delta f=\tfrac{1}{T_s}`, '← (14), (16), (17)', '', 'box'],
    [r`\zeta\approx\frac{\Delta f}{2f_n},\qquad x_{\text{rms, mode}}\approx\sqrt{\pi\zeta f_nG_{\text{peak}}}`, '← (22), (24)', '', 'box'],
  ]);

  Lab.lesson({
    work: WORK,
    heads: true,
    next: '../',
    state: { T: '1', Ts: '0.25', z: 0.03, rb: '0.25' },
    steps: [
      {
        part: 'The puzzle',
        title: 'Which height is right?',
        text: `<p>One second of a 0.5 g tone buried in 1 g RMS of random noise, and its FFT. Then the same signal, four times longer.</p><p>The tone stays at 0.5 g. The noise floor halves. Nothing about the noise changed. So which height is the noise, and what number should go in a report?</p>
               <p class="hint">The working builds up below the board. Click any heading there to fold it away.</p>`,
        draw(g, s, t, api) { const [a, b] = twoFFTs(g, t, api); if (t > 1.9) api.verdict(`same noise, floor ${F(a, 3)} g → ${F(b, 3)} g`, 'bad'); },
      },
      {
        part: 'What we already know',
        title: 'The tools',
        text: `<p>Four facts, lettered (A) to (D). (B) is the one to remember: squaring and adding gives the same total in time and in frequency.</p>
               <p>On the board: the 1 s record, and its mean square counted sample by sample and bin by bin.</p>`,
        draw(g, s, t, api) {
          const c = g.col, P = g.plot({ box: [0.08, 0.08, 0.86, 0.36], x: [0, 1], y: [-4, 4] });
          frame(g, P, [[0, '0'], [0.5, '0.5'], [1, '1 s']], [[-4, '−4'], [0, '0'], [4, '4 g']]);
          const k = ease(t / 1.2); const xs = [], ys = []; for (let n = 0; n < 1000 * k; n++) { xs.push(n / FS); ys.push(X(n)); }
          trace(g, P, xs, ys, { color: c.ink, width: 1 });
          const Q = g.plot({ box: [0.08, 0.58, 0.86, 0.3], x: [0, 500], y: [0, 0.012] });
          frame(g, Q, fTicks([0, 100, 200, 300, 400, 500]), [[0, '0'], [0.01, '0.01']], { ylab: 'each bin’s share of the mean square, G·Δf (g²)' });
          const fu = full1(); const fs = fu.G.map((_, i) => i), ys2 = fu.G.map((v) => v * 1);
          if (t > 1) trace(g, Q, fs, ys2, { color: c.orange, width: 1, k: ease((t - 1) / 1) });
          const area = fu.G.reduce((p, q) => p + q, 0) * 1;
          api.legend([['the record x(t)', c.ink], ['|X_k|² per bin, as G·Δf', c.orange]]);
          api.verdict(`mean square: ${F(fu.ms, 4)} g² from the samples, ${F(area, 4)} g² from the bins`, 'good');
        },
      },
      {
        part: 'Derivation',
        title: 'Why the floor moves',
        text: `<p>Each bin of an FFT is \\(\\Delta f=1/T\\) wide. Noise is spread over every frequency, so a narrower bin catches less of it: the amplitude falls as \\(1/\\sqrt T\\) (2).</p>
               <p>Pick a record length and watch the floor. The tone does not move.</p>`,
        controls: [{ type: 'choice', key: 'T', options: RECS }],
        draw(g, s, t, api) {
          const c = g.col, S = spec(+s.T), P = g.plot({ box: [0.08, 0.1, 0.86, 0.66], x: [0, 200], y: [0, 0.6] });
          frame(g, P, fTicks([0, 40, 80, 120, 160, 200]), [[0, '0'], [0.3, '0.3'], [0.6, '0.6 g']], { ylab: 'amplitude (g)' });
          trace(g, P, S.f, S.amp, { color: c.orange, width: +s.T > 2 ? 1 : 1.5, k: ease(t / 0.8) });
          const m = mean(noiseBins(S.amp, F0 * S.T, 2)), th = Math.sqrt(Math.PI) * SIG / Math.sqrt(S.N);
          hline(g, P, th, c.ink, `predicted floor √π·σ/√N = ${F(th, 3)} g`, { dash: [3, 4], width: 1.4 });
          api.legend([['amplitude spectrum', c.orange], ['predicted mean floor', c.ink]]);
          api.verdict(`T = ${s.T} s, Δf = ${F(1 / S.T, 3)} Hz: floor ${F(m, 4)} g (predicted ${F(th, 4)}), tone ${F(S.amp[F0 * S.T], 3)} g`, 'good');
        },
      },
      {
        part: 'Derivation',
        title: 'Divide by the bin width',
        text: `<p>Square the amplitude, halve it (that is the bin’s mean square) and divide by the bin width (4). The \\(N\\) cancels and the noise sits at \\(2\\sigma^2/f_s\\) for every record length (5).</p>
               <p>Change the record length: the PSD’s floor stays on the 0.002 line. The scale is logarithmic, so the noise looks like a thick band.</p>`,
        controls: [{ type: 'choice', key: 'T', options: RECS }],
        draw(g, s, t, api) {
          const c = g.col, S = spec(+s.T), P = g.plot({ box: [0.1, 0.1, 0.84, 0.66], x: [0, 200], y: [-6, 0] });
          frame(g, P, fTicks([0, 40, 80, 120, 160, 200]), logTicks(-6, 0).filter((_, i) => i % 2 === 0), { ylab: 'PSD (g²/Hz)' });
          trace(g, P, S.f, S.G.map(L10), { color: c.orange, width: +s.T > 2 ? 0.9 : 1.3, k: ease(t / 0.8) });
          const m = mean(noiseBins(S.G, F0 * S.T, 2));
          hline(g, P, L10(G_WHITE), c.ink, '0.002 g²/Hz', { width: 1.6 });
          api.legend([['PSD of this record', c.orange], ['2σ²/fs', c.ink]]);
          api.verdict(`T = ${s.T} s: mean noise level ${F(m, 5)} g²/Hz (theory 0.002)`, Math.abs(m / G_WHITE - 1) < 0.15 ? 'good' : 'bad');
        },
      },
      {
        part: 'Derivation',
        title: 'A tone does the opposite',
        text: `<p>A tone has all its power at one frequency. Its amplitude stays put, so dividing by a shrinking \\(\\Delta f\\) makes its PSD peak grow with \\(T\\) (7). Its area, height times width, stays at \\(A^2/2\\) (9).</p>
               <p>So: noise by level, tones by area. Pick a record length and compare.</p>`,
        controls: [{ type: 'choice', key: 'T', options: RECS }],
        draw(g, s, t, api) {
          const c = g.col, S = spec(+s.T), P = g.plot({ box: [0.1, 0.1, 0.84, 0.66], x: [60, 100], y: [-4, 1] });
          frame(g, P, fTicks([60, 70, 80, 90, 100]), logTicks(-4, 1), { ylab: 'PSD (g²/Hz)' });
          const i0 = Math.round(60 * S.T), i1 = Math.round(100 * S.T);
          trace(g, P, S.f.slice(i0, i1 + 1), S.G.slice(i0, i1 + 1).map(L10), { color: c.orange, width: 1.6, k: ease(t / 0.8) });
          const kT = F0 * S.T, h = S.G[kT], ctx = g.ctx;
          ctx.fillStyle = c.accent; ctx.globalAlpha = 0.35; ctx.fillRect(P.X(80 - S.df / 2), P.Y(L10(h)), Math.max(2, P.X(80 + S.df / 2) - P.X(80 - S.df / 2)), P.t + P.h - P.Y(L10(h))); ctx.globalAlpha = 1;
          hline(g, P, L10(A0 * A0 / 2 * S.T), c.ink, `A²T/2 = ${F(A0 * A0 / 2 * S.T, 4)}`, { dash: [3, 4], width: 1.2 });
          api.legend([['PSD', c.orange], ['the tone’s bin: height × Δf', c.accent]]);
          api.verdict(`height ${F(h, 3)} g²/Hz × Δf ${F(S.df, 3)} Hz = area ${F(h * S.df, 3)} g²  (A²/2 = 0.125)`, 'good');
        },
      },
      {
        part: 'Derivation',
        title: 'The area is the mean square',
        text: `<p>Fold Parseval (B) onto positive frequencies and every term is a bin of PSD times its width (11). The area under a PSD, on a linear scale, is the mean square; its square root is the RMS (12).</p>
               <p>On the board the area is added up from 0 Hz upward. It ends on the record’s own mean square.</p>`,
        draw(g, s, t, api) {
          const c = g.col, fu = full1(), P = g.plot({ box: [0.1, 0.1, 0.84, 0.36], x: [0, 500], y: [0, 0.14] });
          frame(g, P, fTicks([0, 100, 200, 300, 400, 500]), [[0, '0'], [0.125, '0.125']], { ylab: 'PSD, linear (g²/Hz)' });
          const fs = fu.G.map((_, i) => i), k = ease(t / 2.4), n = Math.max(2, Math.round(fs.length * k));
          const ctx = g.ctx; ctx.fillStyle = c.orange; ctx.globalAlpha = 0.35;
          for (let i = 0; i < n; i++) ctx.fillRect(P.X(i - 0.5), P.Y(Math.min(fu.G[i], 0.14)), Math.max(1, P.X(1) - P.X(0)), P.Y(0) - P.Y(Math.min(fu.G[i], 0.14)));
          ctx.globalAlpha = 1; trace(g, P, fs, fu.G, { color: c.orange, width: 1 });
          const Q = g.plot({ box: [0.1, 0.6, 0.84, 0.28], x: [0, 500], y: [0, 1.4] });
          frame(g, Q, fTicks([0, 100, 200, 300, 400, 500]), [[0, '0'], [1, '1 g²']], { ylab: 'area so far, ∫G df' });
          const cum = []; let a = 0; fu.G.forEach((v) => { a += v; cum.push(a); });
          trace(g, Q, fs, cum, { color: c.accent, width: 2.6, k, glow: true });
          hline(g, Q, fu.ms, c.ink, `mean square of the record ${F(fu.ms, 3)} g²`, { dash: [3, 4], width: 1.2 });
          api.legend([['PSD (each bin is 1 Hz wide here)', c.orange], ['running area', c.accent]]);
          api.verdict(`area ${F(cum[n - 1], 3)} g²${k > 0.999 ? `: √ = ${F(Math.sqrt(cum[n - 1]), 3)} g RMS, the record says ${F(Math.sqrt(fu.ms), 3)} g` : ''}`, k > 0.999 ? 'good' : '');
        },
      },
      {
        part: 'Derivation',
        title: 'Why one record is jagged',
        text: `<p>Every bin of a single PSD is a random number with an exponential spread: its standard deviation equals its mean (14). That is why the band on the log plot is so thick, and why it never thins out with a longer record.</p>
               <p>The board sorts the 4 s record’s noise bins by height, divided by their mean. The curve is the exponential law.</p>`,
        draw(g, s, t, api) {
          const c = g.col, S = spec(4), v = noiseBins(S.G, 320, 2).map((x) => x / G_WHITE), m = mean(v), u = v.map((x) => x / m);
          const P = g.plot({ box: [0.08, 0.1, 0.86, 0.66], x: [0, 5], y: [0, 1.1] }), bw = 0.25, nb = 20, hist = new Array(nb).fill(0);
          u.forEach((x) => { const b = Math.floor(x / bw); if (b < nb) hist[b]++; });
          frame(g, P, [[0, '0'], [1, '1 (the mean)'], [2, '2'], [3, '3'], [4, '4'], [5, '5 × mean']], [[0, '0'], [1, '1']], { ylab: 'share of bins, per unit' });
          const ctx = g.ctx, k = ease(t / 1);
          hist.forEach((h, i) => { const y = h / u.length / bw * k; ctx.fillStyle = c.orange; ctx.globalAlpha = 0.7; ctx.fillRect(P.X(i * bw) + 1, P.Y(y), P.X(bw) - P.X(0) - 2, P.Y(0) - P.Y(y)); });
          ctx.globalAlpha = 1;
          if (t > 0.8) P.curve((x) => Math.exp(-x), { color: c.ink, width: 2.4, to: 5 * ease((t - 0.8) / 0.8) });
          api.legend([['the bins of one PSD', c.orange], ['exponential: e^(−x)', c.ink]]);
          api.verdict(`${u.length} bins: standard deviation ÷ mean = ${F(sd(u), 2)}  (theory 1)`, 'good');
        },
      },
      {
        part: 'Derivation',
        title: 'Average the pieces (Welch)',
        text: `<p>Cut the 4 s record into pieces, window each, and average their PSDs (15). The scatter falls as \\(1/\\sqrt K\\) (16), but each piece is shorter, so the bins get wider (17). Smooth, or sharp: you choose.</p>
               <p>Pick the piece length. Watch the band thin, and the tone’s peak go blunt.</p>`,
        controls: [{ type: 'choice', key: 'Ts', options: [['4', '4 s · K = 1'], ['1', '1 s · 7'], ['0.5', '½ s · 15'], ['0.25', '¼ s · 31'], ['0.125', '⅛ s · 63']] }],
        draw(g, s, t, api) {
          const c = g.col, W = welch(+s.Ts), P = g.plot({ box: [0.1, 0.1, 0.84, 0.66], x: [0, 200], y: [-5, 0] });
          frame(g, P, fTicks([0, 40, 80, 120, 160, 200]), logTicks(-5, 0).filter((_, i) => i % 2 === 1), { ylab: 'PSD (g²/Hz)' });
          trace(g, P, W.f, W.G.map(L10), { color: c.orange, width: W.K > 10 ? 2.6 : 1.2, k: ease(t / 0.8), glow: W.K > 10 });
          hline(g, P, L10(G_WHITE), c.ink, '0.002', { dash: [3, 4], width: 1.2 });
          api.legend([['Welch average', c.orange], ['true level', c.ink]]);
          api.verdict(`K = ${W.K}, Δf = ${F(W.df, 3)} Hz: scatter ${F(W.scatter, 2)} (theory ${F(scatterTheory(W.K), 2)}), level ${F(W.level, 5)}`, 'good');
        },
      },
      {
        part: 'Derivation',
        title: 'The hump’s width is the damping',
        text: `<p>A mode shaken by broadband turbulence makes a hump shaped like \\(|H|^2\\). It halves 1 ± ζ either side of \\(f_n\\), so its half-power width gives the damping (22), and its area gives the mode’s RMS (24).</p>
               <p>Drag \\(\\zeta\\). Then make the bins coarser: once only a few bins fit across the hump, the reading overstates the damping.</p>`,
        controls: [
          { type: 'range', key: 'z', label: 'Damping ζ', min: 0.005, max: 0.1, step: 0.005, fmt: (v) => `${(v * 100).toFixed(1)} %` },
          { type: 'choice', key: 'rb', options: [['0.25', 'bins 0.25 Hz'], ['1', '1 Hz'], ['2', '2 Hz'], ['4', '4 Hz']] },
        ],
        draw(g, s, t, api) {
          const c = g.col, fn = 45, z = s.z, df = +s.rb, pk = 1 / (4 * z * z);
          const P = g.plot({ box: [0.1, 0.1, 0.84, 0.66], x: [25, 65], y: [0, 1.15] });
          frame(g, P, fTicks([25, 35, 45, 55, 65]), [[0, '0'], [0.5, '½'], [1, 'peak']], { ylab: 'PSD ÷ true peak (linear)' });
          P.curve((f) => H2(f, fn, z) / pk, { color: c.muted, width: 1.4, n: 1200, to: 25 + 40 * ease(t / 0.8) });
          const [fs, ys] = seen(fn, z, df, 25, 65), yn = ys.map((y) => y / pk), hp = halfPower(fs, yn);
          trace(g, P, fs, yn, { color: c.orange, width: 2.2 }); fs.forEach((f, i) => P.dot(f, yn[i], { color: c.orange, r: df >= 1 ? 3.5 : 1.6 }));
          const ctx = g.ctx, yh = P.Y(hp.gp / 2); ctx.strokeStyle = c.accent; ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.moveTo(P.X(hp.f1), yh); ctx.lineTo(P.X(hp.f2), yh); ctx.stroke();
          const zest = (hp.f2 - hp.f1) / (2 * hp.fp), across = (2 * z * fn) / df, area = memo['i' + z] ?? (memo['i' + z] = integ((f) => H2(f, fn, z), 0, 2000)), want = Math.PI * fn / (4 * z);
          api.legend([['true |H|²', c.muted], ['what the analyser shows', c.orange], ['half-power width', c.accent]]);
          api.verdict(`${F(across, 1)} bins across: ζ reads ${F(zest * 100, 2)} % (true ${F(z * 100, 1)} %).  ∫|H|²df = ${F(area, 0)}, πfn/4ζ = ${F(want, 0)}`,
            Math.abs(zest / z - 1) < 0.1 ? 'good' : 'bad');
        },
      },
      {
        part: 'Worked example 1',
        title: 'The pipe from the film',
        text: `<p>256 s of a pipe’s vibration, Hann pieces of 4 s: a spike at 25 Hz (the pump at 1,500 rpm), a hump at 45 Hz (a pipe mode rung by the flow), and a floor.</p>
               <p>Read the damping from the hump’s half-power width, its RMS from its peak, and check the total against the raw signal.</p>`,
        draw(g, s, t, api) {
          const c = g.col, P = g.plot({ box: [0.1, 0.1, 0.84, 0.66], x: [5, 100], y: [-5, -0.5] });
          frame(g, P, fTicks([5, 25, 45, 65, 85, 100]), logTicks(-5, -1).filter((_, i) => i % 2 === 0), { ylab: 'PSD (g²/Hz)' });
          const fs = [], ys = []; for (let f = 5; f <= 100; f += 0.25) { fs.push(f); ys.push(L10(pipeG(f))); }
          trace(g, P, fs, ys, { color: c.orange, width: 2.4, k: ease(t / 1.2), glow: true });
          if (t > 1.2) {
            const yh = P.Y(L10(PIPE.gpk / 2)), ctx = g.ctx; ctx.strokeStyle = c.accent; ctx.lineWidth = 2.4;
            ctx.beginPath(); ctx.moveTo(P.X(PIPE.f1), yh); ctx.lineTo(P.X(PIPE.f2), yh); ctx.stroke();
            g.text('pump', P.X(25), P.Y(L10(0.12)) - 12, { color: c.accent, weight: 600 });
            g.text('pipe mode', P.X(45), P.Y(L10(PIPE.gpk)) - 14, { color: c.blue, weight: 600 });
            g.text('Δf = 2.71 Hz at half power', P.X(PIPE.f2) + 8, yh, { color: c.accent, align: 'left', size: 11 });
          }
          api.legend([['the pipe’s PSD (model of the film’s data)', c.orange], ['half-power width', c.accent]]);
          api.verdict('ζ = 2.71 / 90 = 3.0 %;  mode √(π·0.030·45·0.0588) = 0.50 g;  total 0.54 g', 'good');
        },
      },
      {
        part: 'Worked example 2',
        title: 'A random vibration test',
        text: `<p>A shaker plays a flat 0.04 g²/Hz from 20 to 2,000 Hz. The input’s RMS is the square root of the rectangle (29). A bracket at 150 Hz with \\(Q=10\\) turns that into a hump \\(Q^2\\) times higher, and (24) gives its RMS: Miles’ equation.</p>
               <p>Both axes are logarithmic here, as on a test specification.</p>`,
        draw(g, s, t, api) {
          const c = g.col, T2 = TEST, z = 1 / (2 * T2.Q), P = g.plot({ box: [0.1, 0.1, 0.84, 0.66], x: [Math.log10(10), Math.log10(3000)], y: [-3, 1] });
          frame(g, P, [[1, '10'], [Math.log10(20), '20'], [2, '100'], [Math.log10(150), '150'], [3, '1000'], [Math.log10(2000), '2000 Hz']], logTicks(-3, 1), { ylab: 'PSD (g²/Hz)' });
          const xs = [], yin = [], yout = [];
          for (let i = 0; i <= 600; i++) { const lf = Math.log10(20) + (Math.log10(2000) - Math.log10(20)) * i / 600, f = 10 ** lf; xs.push(lf); yin.push(L10(T2.G0)); yout.push(L10(T2.G0 * H2(f, T2.fn, z))); }
          const ctx = g.ctx; ctx.fillStyle = c.blue; ctx.globalAlpha = 0.18; ctx.fillRect(P.X(xs[0]), P.Y(L10(T2.G0)), P.X(xs[600]) - P.X(xs[0]), P.t + P.h - P.Y(L10(T2.G0))); ctx.globalAlpha = 1;
          trace(g, P, xs, yin, { color: c.blue, width: 2.6 });
          if (t > 0.6) trace(g, P, xs, yout, { color: c.orange, width: 2.4, k: ease((t - 0.6) / 1.2), glow: true });
          api.legend([['input, 0.04 g²/Hz', c.blue], ['bracket’s response, Q = 10 at 150 Hz', c.orange]]);
          api.verdict(`input ${F(Math.sqrt(T2.G0 * (T2.f2 - T2.f1)), 2)} g RMS;  bracket ${F(Math.sqrt(Math.PI / 2 * T2.fn * T2.Q * T2.G0), 2)} g RMS`, 'good');
        },
      },
      {
        part: 'Your turn',
        title: 'Try it with a calculator',
        tryLabel: 'Your answers',
        text: (s) => {
          if (!s.ex) newEx(s);
          const e = s.ex;
          return `<div class="problem"><p>A PSD has a flat floor of ${e.G0} g²/Hz from ${e.f1} to ${e.f2} Hz, and one hump that peaks at ${e.gp} g²/Hz, falling to half that at ${e.lo} and ${e.hi} Hz.</p>
                  <p>Find the damping, the RMS of the floor, the RMS of the hump, and the total RMS.</p></div>`;
        },
        controls: [
          { type: 'answer', label: 'Damping \\(\\zeta\\)', unit: '', value: (s) => exNums(s).z, rel: 0.03 },
          { type: 'answer', label: 'RMS of the floor', unit: 'g', value: (s) => exNums(s).flat, rel: 0.03 },
          { type: 'answer', label: 'RMS of the hump', unit: 'g', value: (s) => exNums(s).hump, rel: 0.03 },
          { type: 'answer', label: 'Total RMS', unit: 'g', value: (s) => exNums(s).tot, rel: 0.03 },
          { type: 'check' },
          { type: 'button', label: 'Show working', action: (s, api) => { s.showSol = true; api.rewrite(); } },
          { type: 'button', label: 'New numbers', action: (s, api) => { newEx(s); api.refresh(); api.rewrite(); } },
        ],
        draw(g, s, t, api) {
          if (!s.ex) newEx(s);
          const c = g.col, e = s.ex, E = exNums(s), top = Math.ceil(L10(e.gp + e.G0)) + 0.3, bot = Math.floor(L10(e.G0)) - 1;
          const P = g.plot({ box: [0.1, 0.1, 0.84, 0.66], x: [0, Math.min(e.f2, 3 * e.fn)], y: [bot, top] });
          frame(g, P, [[0, '0'], [e.fn, s.showSol ? `${F(E.fp, 1)} Hz` : '?'], [P.x1, `${P.x1} Hz`]], logTicks(bot, Math.floor(top)), { ylab: 'PSD (g²/Hz)' });
          const pk = 1 / (4 * e.z * e.z);
          P.curve((f) => (f < e.f1 ? bot - 1 : L10(e.G0 + e.gp * H2(f, e.fn, e.z) / pk)), { color: c.orange, width: 2.4, n: 1600, to: P.x0 + (P.x1 - P.x0) * ease(t / 1) });
          api.legend([['the PSD', c.orange]]);
        },
      },
      {
        part: 'Summary',
        title: 'On one card',
        text: `<p>A PSD is the FFT made fair to noise: square, halve, divide by the bin width. Read noise by its level and tones by their area. The area is the mean square, so the RMS of any band is the square root of its area. One record is jagged; averaging \\(K\\) pieces smooths it by \\(1/\\sqrt K\\) and widens the bins. A hump’s half-power width gives its damping, and its peak times \\(\\pi\\zeta f_n\\) gives its mean square.</p>`,
        draw(g, s, t, api) { twoFFTs(g, 3, api); api.verdict('per hertz: the noise agrees, whatever the record length', 'good'); },
      },
    ],
  });
})();
