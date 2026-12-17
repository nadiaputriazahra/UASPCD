const $ = (id) => document.getElementById(id);
const A = $("ca"), R = $("cr");
const xa = A.getContext("2d", { willReadFrequently: true });
const xr = R.getContext("2d");

let src = null, src2 = null, msg = "", histMode = "gray";

const cp = (i) => new ImageData(new Uint8ClampedArray(i.data), i.width, i.height);
const cl = (v, a = 0, b = 255) => (v < a ? a : v > b ? b : v);
const lum = (d, k, w = [0.299, 0.587, 0.114]) => w[0] * d[k] + w[1] * d[k + 1] + w[2] * d[k + 2];
const toG = (i, w) => {
  const g = new Uint8ClampedArray(i.width * i.height), d = i.data;
  for (let p = 0; p < g.length; p++) g[p] = lum(d, p * 4, w);
  return g;
};
const fromG = (g, w, h) => {
  const o = new ImageData(w, h);
  for (let p = 0; p < g.length; p++) {
    const k = p * 4;
    o.data[k] = o.data[k + 1] = o.data[k + 2] = g[p];
    o.data[k + 3] = 255;
  }
  return o;
};
const pt = (i, f) => {
  const o = cp(i), d = o.data;
  for (let k = 0; k < d.length; k += 4) {
    d[k] = f(d[k]); d[k + 1] = f(d[k + 1]); d[k + 2] = f(d[k + 2]);
  }
  return o;
};
const mapG = (i, f, w) => fromG(toG(i, w).map(f), i.width, i.height);

function getSrc2(w, h) {
  if (!src2) {
    const o = new ImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      const v = Math.round((x / w) * 255);
      o.data[k] = v; o.data[k + 1] = Math.round((y / h) * 255); o.data[k + 2] = 255 - v; o.data[k + 3] = 255;
    }
    return o;
  }
  if (src2.width === w && src2.height === h) return src2;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const cx = c.getContext("2d");
  const t = document.createElement("canvas");
  t.width = src2.width; t.height = src2.height;
  t.getContext("2d").putImageData(src2, 0, 0);
  cx.drawImage(t, 0, 0, w, h);
  return cx.getImageData(0, 0, w, h);
}

function hsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
  let h = 0;
  if (d) {
    h = mx == r ? ((g - b) / d) % 6 : mx == g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return [h, mx ? (d / mx) * 100 : 0, mx * 100];
}
function rgbToHsvImg(i) {
  const o = cp(i), d = o.data;
  for (let k = 0; k < d.length; k += 4) {
    const [h, s, v] = hsv(d[k], d[k + 1], d[k + 2]);
    d[k] = Math.round((h / 360) * 255);
    d[k + 1] = Math.round((s / 100) * 255);
    d[k + 2] = Math.round((v / 100) * 255);
  }
  return o;
}
function rgbToYcbcrImg(i) {
  const o = cp(i), d = o.data;
  for (let k = 0; k < d.length; k += 4) {
    const r = d[k], g = d[k + 1], b = d[k + 2];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    d[k] = cl(Math.round(y));
    d[k + 1] = cl(Math.round(cb));
    d[k + 2] = cl(Math.round(cr));
  }
  return o;
}

function arith(i, op, scale = 1) {
  const i2 = getSrc2(i.width, i.height);
  const o = cp(i), d = o.data, s = i2.data;
  for (let k = 0; k < d.length; k += 4) {
    for (let c = 0; c < 3; c++) {
      const a = d[k + c], b = s[k + c];
      let v = a;
      if (op === "add") v = a + b * scale;
      else if (op === "sub") v = a - b * scale;
      else if (op === "mul") v = (a * b) / 255;
      else if (op === "div") v = b === 0 ? 255 : (a / b) * 255;
      d[k + c] = cl(Math.round(v));
    }
  }
  return o;
}
function logicOp(i, op, t) {
  const i2 = getSrc2(i.width, i.height);
  const g1 = toG(i), g2 = toG(i2);
  const o = new Uint8ClampedArray(g1.length);
  for (let p = 0; p < g1.length; p++) {
    const a = g1[p] >= t ? 1 : 0;
    const b = g2[p] >= t ? 1 : 0;
    let r = 0;
    if (op === "not") r = a ? 0 : 1;
    else if (op === "and") r = a & b;
    else if (op === "or") r = a | b;
    else if (op === "xor") r = a ^ b;
    o[p] = r ? 255 : 0;
  }
  return fromG(o, i.width, i.height);
}
function adaptive(i, k, C) {
  const w = i.width, h = i.height, g = toG(i);
  const I = new Float64Array((w + 1) * (h + 1)), r = k >> 1;
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let x = 0; x < w; x++) { s += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + s; }
  }
  const o = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    const S = I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0];
    o[y * w + x] = g[y * w + x] > S / ((x1 - x0) * (y1 - y0)) - C ? 255 : 0;
  }
  return fromG(o, w, h);
}

function cdfNorm(g) {
  const H = new Array(256).fill(0);
  g.forEach((v) => H[v]++);
  let c = 0;
  return H.map((v) => (c += v) / g.length);
}
function histMatch(i) {
  const ref = getSrc2(i.width, i.height);
  const gs = toG(i), gr = toG(ref);
  const cs = cdfNorm(gs), cr = cdfNorm(gr);
  const lut = new Uint8Array(256);
  for (let v = 0; v < 256; v++) {
    let best = 0, md = 2;
    for (let t = 0; t < 256; t++) {
      const d = Math.abs(cs[v] - cr[t]);
      if (d < md) { md = d; best = t; }
    }
    lut[v] = best;
  }
  msg = src2
    ? "Histogram Matching selesai menggunakan Citra Kedua sebagai target CDF."
    : "Belum ada Citra Kedua diunggah → menggunakan target gradien sintetis otomatis.";
  return fromG(gs.map((v) => lut[v]), i.width, i.height);
}
function stretch(i) {
  const g = toG(i); let a = 255, b = 0;
  g.forEach((v) => { if (v < a) a = v; if (v > b) b = v; });
  msg = `rmin=${a}, rmax=${b}` + (a == b ? " (konstan: tidak diubah)" : "");
  return a == b ? fromG(g, i.width, i.height) : fromG(g.map((v) => Math.round((255 * (v - a)) / (b - a))), i.width, i.height);
}

const T = (x, y) => [[1, 0, x], [0, 1, y], [0, 0, 1]];
const mul = (A, B) => A.map((_, r) => [0, 1, 2].map((c) => A[r][0] * B[0][c] + A[r][1] * B[1][c] + A[r][2] * B[2][c]));
function geo(i, M, ctr) {
  const w = i.width, h = i.height;
  if (ctr) M = mul(mul(T(w / 2, h / 2), M), T(-w / 2, -h / 2));
  const [[a, b, c], [d, e, f]] = M, det = a * e - b * d;
  msg = "Matriks 3x3 yang dipakai:\n" + M.map((r) => r.map((v) => v.toFixed(3).padStart(9)).join(" ")).join("\n");
  if (Math.abs(det) < 1e-9) { msg += "\n⚠ Determinan ≈ 0: matriks tidak dapat dibalik."; return null; }
  const ia = e / det, ib = -b / det, ic = (b * f - c * e) / det;
  const id = -d / det, ie = a / det, iff = (c * d - a * f) / det;
  const o = new ImageData(w, h), s = i.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const xs = Math.round(ia * x + ib * y + ic), ys = Math.round(id * x + ie * y + iff);
    if (xs >= 0 && xs < w && ys >= 0 && ys < h)
      for (let c = 0; c < 4; c++) o.data[(y * w + x) * 4 + c] = s[(ys * w + xs) * 4 + c];
  }
  return o;
}

const c3 = (g, w, h, K) => {
  const o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let t = 0;
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++)
      t += K[a][b] * g[cl(y + a - 1, 0, h - 1) * w + cl(x + b - 1, 0, w - 1)];
    o[y * w + x] = t;
  }
  return o;
};
const SX = [[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]], SY = [[-1, -2, -1], [0, 0, 0], [1, 2, 1]];
const PX = [[-1, 0, 1], [-1, 0, 1], [-1, 0, 1]], PY = [[-1, -1, -1], [0, 0, 0], [1, 1, 1]];
function edge(i, KX, KY) {
  const w = i.width, h = i.height, g = toG(i);
  const a = c3(g, w, h, KX), b = c3(g, w, h, KY);
  return fromG(a.map((v, k) => cl(Math.round(Math.hypot(v, b[k])))), w, h);
}
function roberts(i) {
  const w = i.width, h = i.height, g = toG(i), o = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const p00 = g[y * w + x], p01 = g[y * w + x + 1];
    const p10 = g[(y + 1) * w + x], p11 = g[(y + 1) * w + x + 1];
    o[y * w + x] = cl(Math.round(Math.hypot(p00 - p11, p01 - p10)));
  }
  return fromG(o, w, h);
}
function edgeStats(img, thr = 40) {
  const g = toG(img);
  let sum = 0, cnt = 0;
  for (let p = 0; p < g.length; p++) { sum += g[p]; if (g[p] >= thr) cnt++; }
  return { mean: sum / g.length, ratio: (cnt / g.length) * 100 };
}
function sideBySide(a, b, labelA, labelB) {
  const w = a.width, h = a.height;
  const c = document.createElement("canvas");
  c.width = w * 2; c.height = h;
  const cx = c.getContext("2d");
  cx.putImageData(a, 0, 0);
  cx.putImageData(b, w, 0);
  cx.fillStyle = "rgba(96,71,52,0.82)";
  cx.fillRect(0, 0, w * 2, 26);
  cx.strokeStyle = "#fcf7d9";
  cx.beginPath(); cx.moveTo(w, 0); cx.lineTo(w, h); cx.stroke();
  cx.fillStyle = "#fcf7d9";
  cx.font = "bold 13px Poppins, sans-serif";
  cx.fillText(labelA, 10, 18);
  cx.fillText(labelB, w + 10, 18);
  return cx.getImageData(0, 0, w * 2, h);
}

function rleEncodeBytes(arr) {
  let runs = 0, i = 0;
  while (i < arr.length) {
    const val = arr[i];
    let count = 1;
    while (i + count < arr.length && arr[i + count] === val && count < 255) count++;
    runs++;
    i += count;
  }
  return { runs, bytes: runs * 2 };
}

function huffmanStats(arr) {
  const freq = new Array(256).fill(0);
  for (let i = 0; i < arr.length; i++) freq[arr[i]]++;

  const nodes = [];
  for (let v = 0; v < 256; v++) {
    if (freq[v] > 0) nodes.push({ sym: v, f: freq[v], l: null, r: null });
  }
  if (nodes.length === 0) return { bits: 0, bytes: 0, entropy: 0, avgLen: 0, symbols: 0 };
  if (nodes.length === 1) {
    const bits = arr.length;
    return { bits, bytes: Math.ceil(bits / 8), entropy: 0, avgLen: 1, symbols: 1 };
  }

  const total = arr.length;
  let entropy = 0;
  for (const n of nodes) {
    const p = n.f / total;
    entropy -= p * Math.log2(p);
  }

  const pq = nodes.slice();
  while (pq.length > 1) {
    pq.sort((a, b) => a.f - b.f);
    const a = pq.shift(), b = pq.shift();
    pq.push({ sym: null, f: a.f + b.f, l: a, r: b });
  }

  const lengths = new Array(256).fill(0);
  (function walk(node, depth) {
    if (!node) return;
    if (node.sym !== null) { lengths[node.sym] = depth; return; }
    walk(node.l, depth + 1);
    walk(node.r, depth + 1);
  })(pq[0], 0);

  let bits = 0;
  for (let v = 0; v < 256; v++) {
    if (freq[v] > 0) bits += freq[v] * lengths[v];
  }

  return {
    bits,
    bytes: Math.ceil(bits / 8),
    entropy,
    avgLen: bits / total,
    symbols: nodes.length
  };
}

function compareLossless(i) {
  const g = toG(i);
  const origBytes = g.length;
  const rle = rleEncodeBytes(g);
  const huf = huffmanStats(g);

  const rleRatio = origBytes / rle.bytes;
  const hufRatio = origBytes / huf.bytes;
  const rleSaving = (1 - rle.bytes / origBytes) * 100;
  const hufSaving = (1 - huf.bytes / origBytes) * 100;

  const w = Math.max(420, i.width), h = 220;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const cx = c.getContext("2d");

  cx.fillStyle = "#fcf7d9";
  cx.fillRect(0, 0, w, h);

  const maxVal = Math.max(origBytes, rle.bytes, huf.bytes, 1);
  const bars = [
    { label: "Asli (Raw)", val: origBytes, col: "#866852" },
    { label: "RLE", val: rle.bytes, col: "#cfa49b" },
    { label: "Huffman", val: huf.bytes, col: "#604734" }
  ];

  cx.fillStyle = "#604734";
  cx.font = "bold 14px Poppins, sans-serif";
  cx.fillText("Perbandingan Ukuran Data Lossless (Grayscale)", 18, 28);

  bars.forEach((b, idx) => {
    const y = 58 + idx * 50;
    const bw = Math.max(6, Math.round((b.val / maxVal) * (w - 190)));
    cx.fillStyle = "#604734";
    cx.font = "600 12px Poppins, sans-serif";
    cx.fillText(b.label, 18, y + 18);

    cx.fillStyle = b.col;
    cx.fillRect(105, y, bw, 28);

    cx.fillStyle = "#604734";
    cx.font = "600 11px JetBrains Mono, monospace";
    cx.fillText(`${(b.val / 1024).toFixed(1)} KB`, 112 + bw, y + 18);
  });

  const winner = huf.bytes < rle.bytes ? "Huffman Coding" : (rle.bytes < huf.bytes ? "Run-Length Encoding (RLE)" : "Seimbang");
  msg =
    `Pemampatan Lossless (Citra Grayscale, ${i.width}×${i.height})\n` +
    `• Ukuran Asli (Raw) : ${origBytes.toLocaleString()} byte (${(origBytes / 1024).toFixed(2)} KB)\n\n` +
    `1. Run-Length Encoding (RLE):\n` +
    `   • Jumlah run       : ${rle.runs.toLocaleString()} pasangan [nilai, hitung]\n` +
    `   • Ukuran kompresi  : ${rle.bytes.toLocaleString()} byte (${(rle.bytes / 1024).toFixed(2)} KB)\n` +
    `   • Rasio / Hemat    : ${rleRatio.toFixed(2)}× / ${rleSaving.toFixed(1)}%\n\n` +
    `2. Huffman Coding:\n` +
    `   • Simbol unik      : ${huf.symbols} dari 256 level keabuan\n` +
    `   • Entropi / Rerata : ${huf.entropy.toFixed(3)} bit / ${huf.avgLen.toFixed(3)} bit/piksel\n` +
    `   • Ukuran kompresi  : ${huf.bytes.toLocaleString()} byte (${(huf.bytes / 1024).toFixed(2)} KB)\n` +
    `   • Rasio / Hemat    : ${hufRatio.toFixed(2)}× / ${hufSaving.toFixed(1)}%\n\n` +
    `Kesimpulan: Pada citra ini, metode yang lebih efisien adalah ${winner}.\n` +
    `(Lossless: citra dapat direkonstruksi 100% identik tanpa kehilangan informasi).`;

  return cx.getImageData(0, 0, w, h);
}


const JPEG_Q_LUM = [
  [16, 11, 10, 16, 24, 40, 51, 61],
  [12, 12, 14, 19, 26, 58, 60, 55],
  [14, 13, 16, 24, 40, 57, 69, 56],
  [14, 17, 22, 29, 51, 87, 80, 62],
  [18, 22, 37, 56, 68, 109, 103, 77],
  [24, 35, 55, 64, 81, 104, 113, 92],
  [49, 64, 78, 87, 103, 121, 120, 101],
  [72, 92, 95, 98, 112, 100, 103, 99]
];
const JPEG_Q_CHR = [
  [17, 18, 24, 47, 99, 99, 99, 99],
  [18, 21, 26, 66, 99, 99, 99, 99],
  [24, 26, 56, 99, 99, 99, 99, 99],
  [47, 66, 99, 99, 99, 99, 99, 99],
  [99, 99, 99, 99, 99, 99, 99, 99],
  [99, 99, 99, 99, 99, 99, 99, 99],
  [99, 99, 99, 99, 99, 99, 99, 99],
  [99, 99, 99, 99, 99, 99, 99, 99]
];

const DCT_C = Array.from({ length: 8 }, (_, u) => {
  const a = u === 0 ? Math.SQRT1_2 : 1;
  return Array.from({ length: 8 }, (__, x) => a * 0.5 * Math.cos(((2 * x + 1) * u * Math.PI) / 16));
});

function scaleQTable(baseQ, quality) {
  const q = cl(quality, 1, 100);
  const s = q < 50 ? 5000 / q : 200 - 2 * q;
  return baseQ.map((row) => row.map((v) => Math.max(1, Math.floor((v * s + 50) / 100))));
}

function dct8(blk) {
  const tmp = new Float32Array(64);
  for (let y = 0; y < 8; y++) {
    for (let u = 0; u < 8; u++) {
      let sum = 0;
      for (let x = 0; x < 8; x++) sum += blk[y * 8 + x] * DCT_C[u][x];
      tmp[y * 8 + u] = sum;
    }
  }
  const out = new Float32Array(64);
  for (let v = 0; v < 8; v++) {
    for (let u = 0; u < 8; u++) {
      let sum = 0;
      for (let y = 0; y < 8; y++) sum += tmp[y * 8 + u] * DCT_C[v][y];
      out[v * 8 + u] = sum;
    }
  }
  return out;
}

function idct8(coeff) {
  const tmp = new Float32Array(64);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      let sum = 0;
      for (let u = 0; u < 8; u++) sum += coeff[y * 8 + u] * DCT_C[u][x];
      tmp[y * 8 + x] = sum;
    }
  }
  const out = new Float32Array(64);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      let sum = 0;
      for (let v = 0; v < 8; v++) sum += tmp[v * 8 + x] * DCT_C[v][y];
      out[y * 8 + x] = sum;
    }
  }
  return out;
}

function psnrAndMse(a, b) {
  let err = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    err += d * d;
  }
  const mse = err / (a.length || 1);
  const psnr = mse === 0 ? Infinity : 10 * Math.log10((255 * 255) / mse);
  return { mse, psnr };
}

function processPlaneBlocks(plane, w, h, qTable, keepTopK = 64) {
  const pw = Math.ceil(w / 8) * 8;
  const ph = Math.ceil(h / 8) * 8;
  const rec = new Uint8ClampedArray(w * h);
  const spec = new Float32Array(w * h);

  let totalCoeffs = 0;
  let zeroCoeffs = 0;
  let acEnergy = 0;

  const blk = new Float32Array(64);
  for (let by = 0; by < ph; by += 8) {
    for (let bx = 0; bx < pw; bx += 8) {
      for (let y = 0; y < 8; y++) {
        const py = Math.min(h - 1, by + y);
        for (let x = 0; x < 8; x++) {
          const px = Math.min(w - 1, bx + x);
          blk[y * 8 + x] = plane[py * w + px] - 128;
        }
      }

      const c = dct8(blk);
      const deq = new Float32Array(64);

      for (let v = 0; v < 8; v++) {
        for (let u = 0; u < 8; u++) {
          const idx = v * 8 + u;
          totalCoeffs++;
          let val = c[idx];
          if (u + v >= keepTopK) val = 0;

          if (qTable) {
            const qv = qTable[v][u];
            const qIdx = Math.round(val / qv);
            if (qIdx === 0) zeroCoeffs++;
            deq[idx] = qIdx * qv;
          } else {
            if (Math.abs(val) < 1e-3) zeroCoeffs++;
            deq[idx] = val;
          }

          if (!(u === 0 && v === 0)) acEnergy += deq[idx] * deq[idx];

          const sy = by + y, sx = bx + x;
          if (sy < h && sx < w) {
            spec[sy * w + sx] = Math.log1p(Math.abs(deq[idx]));
          }
        }
      }

      const id = idct8(deq);
      for (let y = 0; y < 8; y++) {
        const sy = by + y;
        if (sy >= h) continue;
        for (let x = 0; x < 8; x++) {
          const sx = bx + x;
          if (sx >= w) continue;
          rec[sy * w + sx] = cl(Math.round(id[y * 8 + x] + 128));
        }
      }
    }
  }

  let maxSpec = 0.001;
  for (let i = 0; i < spec.length; i++) if (spec[i] > maxSpec) maxSpec = spec[i];
  const specImg = new Uint8ClampedArray(spec.length);
  for (let i = 0; i < spec.length; i++) specImg[i] = cl(Math.round((spec[i] / maxSpec) * 255));

  return { rec, specImg, totalCoeffs, zeroCoeffs, acEnergy };
}

function runDct8(img, mode) {
  const w = img.width, h = img.height, g = toG(img);
  const { rec, specImg, acEnergy } = processPlaneBlocks(g, w, h, null, 64);
  const { mse, psnr } = psnrAndMse(g, rec);

  if (mode === "spec") {
    msg =
      `2D Discrete Cosine Transform (DCT) Blok 8×8\n` +
      `• Spektrum frekuensi : log(1 + |F(u,v)|) pada tiap blok 8×8\n` +
      `• Pojok kiri-atas tiap blok = koefisien DC (rerata blok), kanan-bawah = frekuensi tinggi\n` +
      `• Energi AC total   : ${acEnergy.toFixed(0)} · MSE rekonstruksi=${mse.toFixed(4)} · PSNR=${Number.isFinite(psnr) ? psnr.toFixed(2) + " dB" : "∞"}`;
    return fromG(specImg, w, h);
  }

  msg =
    `Rekonstruksi DCT 8×8 → IDCT 8×8 (Lossless secara teoritis tanpa kuantisasi)\n` +
    `• MSE  : ${mse.toFixed(4)}\n` +
    `• PSNR : ${Number.isFinite(psnr) ? psnr.toFixed(2) + " dB" : "∞ (identik)"}\n` +
    `(Perbedaan kecil ≤1 level berasal dari pembulatan integer 8-bit)`;
  return fromG(rec, w, h);
}

function runQuantization(img, quality) {
  const w = img.width, h = img.height, g = toG(img);
  const qTab = scaleQTable(JPEG_Q_LUM, quality);
  const { rec, totalCoeffs, zeroCoeffs } = processPlaneBlocks(g, w, h, qTab, 64);
  const { mse, psnr } = psnrAndMse(g, rec);
  const zeroPct = ((zeroCoeffs / (totalCoeffs || 1)) * 100).toFixed(1);

  msg =
    `Quantization Blok 8×8 (Quality = ${quality})\n` +
    `• Rumus           : F_q(u,v) = round(F(u,v) / Q_s(u,v)), lalu dikalikan kembali saat IDCT\n` +
    `• Koefisien nol   : ${zeroCoeffs.toLocaleString()} / ${totalCoeffs.toLocaleString()} (${zeroPct}%)\n` +
    `• MSE / PSNR      : ${mse.toFixed(2)} / ${Number.isFinite(psnr) ? psnr.toFixed(2) + " dB" : "∞"}\n` +
    `• Efek visual     : Quality rendah memperbesar langkah kuantisasi → muncul blok 8×8 (blocking artifact).`;
  return fromG(rec, w, h);
}

function runJpegSim(img, quality) {
  const w = img.width, h = img.height, d = img.data;
  const Y = new Float32Array(w * h);
  const Cb = new Float32Array(w * h);
  const Cr = new Float32Array(w * h);

  for (let p = 0; p < w * h; p++) {
    const k = p * 4;
    const r = d[k], g = d[k + 1], b = d[k + 2];
    Y[p] = 0.299 * r + 0.587 * g + 0.114 * b;
    Cb[p] = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    Cr[p] = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  }

  const cbSub = new Float32Array(w * h);
  const crSub = new Float32Array(w * h);
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      let sb = 0, sr = 0, cnt = 0;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const yy = y + dy, xx = x + dx;
        if (yy < h && xx < w) {
          const idx = yy * w + xx;
          sb += Cb[idx]; sr += Cr[idx]; cnt++;
        }
      }
      const mb = sb / (cnt || 1), mr = sr / (cnt || 1);
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const yy = y + dy, xx = x + dx;
        if (yy < h && xx < w) {
          const idx = yy * w + xx;
          cbSub[idx] = mb; crSub[idx] = mr;
        }
      }
    }
  }

  const qY = scaleQTable(JPEG_Q_LUM, quality);
  const qC = scaleQTable(JPEG_Q_CHR, quality);

  const rY = processPlaneBlocks(Y, w, h, qY, 64);
  const rCb = processPlaneBlocks(cbSub, w, h, qC, 64);
  const rCr = processPlaneBlocks(crSub, w, h, qC, 64);

  const out = new ImageData(w, h);
  const o = out.data;
  for (let p = 0; p < w * h; p++) {
    const yv = rY.rec[p];
    const cbv = rCb.rec[p] - 128;
    const crv = rCr.rec[p] - 128;
    const r = yv + 1.402 * crv;
    const g = yv - 0.344136 * cbv - 0.714136 * crv;
    const b = yv + 1.772 * cbv;
    const k = p * 4;
    o[k] = cl(Math.round(r));
    o[k + 1] = cl(Math.round(g));
    o[k + 2] = cl(Math.round(b));
    o[k + 3] = 255;
  }

  const gOrig = toG(img), gRec = toG(out);
  const { mse, psnr } = psnrAndMse(gOrig, gRec);
  const rawBytes = w * h * 3;
  const nonZeroRatio = 1 - (rY.zeroCoeffs + rCb.zeroCoeffs + rCr.zeroCoeffs) / ((rY.totalCoeffs + rCb.totalCoeffs + rCr.totalCoeffs) || 1);
  const estBytes = Math.max(256, Math.round(rawBytes * Math.max(0.03, nonZeroRatio * 0.55)));
  const ratio = rawBytes / estBytes;

  msg =
    `Simulasi Pipeline JPEG (YCbCr + 4:2:0 + DCT 8×8 + Quantization, Quality = ${quality})\n` +
    `• Ukuran Raw (RGB 24-bit) : ${rawBytes.toLocaleString()} byte (${(rawBytes / 1024).toFixed(1)} KB)\n` +
    `• Estimasi Data JPEG      : ~${estBytes.toLocaleString()} byte (${(estBytes / 1024).toFixed(1)} KB) · Rasio ~${ratio.toFixed(1)}×\n` +
    `• Kualitas Luminansi      : MSE=${mse.toFixed(2)}, PSNR=${Number.isFinite(psnr) ? psnr.toFixed(2) + " dB" : "∞"}`;

  return out;
}


const P = (id, l, a, b, s, v) => [id, l, a, b, s, v];
const GEO = (p, m, ctr = 1) => ({ p, f: (i, V) => geo(i, m(V), ctr) });

const M = {
  warna: { n: "1. Konversi Warna", m: {
    gray: { n: "RGB ke Grayscale (BT.601)", p: [], f: (i) => { msg = "gray = 0.299R + 0.587G + 0.114B"; return mapG(i, (v) => v); } },
    bin: { n: "RGB ke Biner (Thresholding)", p: [P("t", "Threshold T", 0, 255, 1, 120)], f: (i, V) => { msg = "g = 255 jika f >= T, selain itu 0"; return mapG(i, (v) => (v >= V.t ? 255 : 0)); } },
    hsv: { n: "RGB ke HSV", p: [], f: (i) => { msg = "Kanal R=Hue(0-360°→0-255), G=Saturation(0-255), B=Value(0-255)"; return rgbToHsvImg(i); } },
    ycbcr: { n: "RGB ke YCbCr (BT.601)", p: [], f: (i) => { msg = "Y=0.299R+0.587G+0.114B\nCb=128-0.169R-0.331G+0.5B\nCr=128+0.5R-0.419G-0.081B"; return rgbToYcbcrImg(i); } }
  } },
  piksel: { n: "2. Operasi Piksel", m: {
    add: { n: "Aritmetika · Penjumlahan (+)", p: [P("k", "Bobot Citra 2", 0.1, 1, 0.1, 0.5)], two: 1, f: (i, V) => { msg = `out = clip(I1 + ${V.k}×I2)` + (src2 ? "" : "\n(Tip: unggah Citra Kedua di sidebar)"); return arith(i, "add", V.k); } },
    sub: { n: "Aritmetika · Pengurangan (−)", p: [P("k", "Bobot Citra 2", 0.1, 1, 0.1, 1)], two: 1, f: (i, V) => { msg = `out = clip(I1 - ${V.k}×I2)` + (src2 ? "" : "\n(Tip: unggah Citra Kedua di sidebar)"); return arith(i, "sub", V.k); } },
    mul: { n: "Aritmetika · Perkalian (×)", p: [], two: 1, f: (i) => { msg = "out = (I1 × I2) / 255" + (src2 ? "" : "\n(Tip: unggah Citra Kedua di sidebar)"); return arith(i, "mul"); } },
    div: { n: "Aritmetika · Pembagian (÷)", p: [], two: 1, f: (i) => { msg = "out = clip((I1 / I2) × 255)" + (src2 ? "" : "\n(Tip: unggah Citra Kedua di sidebar)"); return arith(i, "div"); } },
    and: { n: "Logika · AND", p: [P("t", "Threshold Biner T", 0, 255, 1, 128)], two: 1, f: (i, V) => { msg = "out = (I1 >= T) AND (I2 >= T)"; return logicOp(i, "and", V.t); } },
    or: { n: "Logika · OR", p: [P("t", "Threshold Biner T", 0, 255, 1, 128)], two: 1, f: (i, V) => { msg = "out = (I1 >= T) OR (I2 >= T)"; return logicOp(i, "or", V.t); } },
    not: { n: "Logika · NOT", p: [P("t", "Threshold Biner T", 0, 255, 1, 128)], f: (i, V) => { msg = "out = NOT (I1 >= T)"; return logicOp(i, "not", V.t); } },
    xor: { n: "Logika · XOR", p: [P("t", "Threshold Biner T", 0, 255, 1, 128)], two: 1, f: (i, V) => { msg = "out = (I1 >= T) XOR (I2 >= T)"; return logicOp(i, "xor", V.t); } },
    br: { n: "Intensitas · Brightness", p: [P("b", "β", -255, 255, 1, 40)], f: (i, V) => { msg = "R' = clip(R + β)"; return pt(i, (v) => v + V.b); } },
    ct: { n: "Intensitas · Contrast", p: [P("c", "Faktor C", 0, 3, 0.1, 1.5)], f: (i, V) => { msg = "P' = clip(128 + C(P - 128))"; return pt(i, (v) => 128 + V.c * (v - 128)); } },
    inv: { n: "Intensitas · Image Negative", p: [], f: (i) => { msg = "R' = 255 - R"; return pt(i, (v) => 255 - v); } },
    gl: { n: "Ambang · Global Thresholding", p: [P("t", "T", 0, 255, 1, 128)], f: (i, V) => { msg = "g = 255 jika f > T, selain itu 0"; return mapG(i, (v) => (v > V.t ? 255 : 0)); } },
    ad: { n: "Ambang · Adaptive Thresholding", p: [P("k", "Block size (ganjil)", 3, 51, 2, 11), P("c", "Konstanta C", -30, 30, 1, 5)], f: (i, V) => { msg = "T(x,y) = mean(k×k) − C"; return adaptive(i, V.k, V.c); } }
  } },
  hist: { n: "3. Histogram Citra", m: {
    h: { n: "Analisis · Histogram Grayscale", p: [], hmode: "gray", f: (i) => { msg = "Histogram dihitung dari luminance 0.299R+0.587G+0.114B (256 bin)."; return mapG(i, (v) => v); } },
    hrgb: { n: "Analisis · Histogram RGB", p: [], hmode: "rgb", f: (i) => { msg = "Histogram ditampilkan terpisah untuk kanal Merah (R), Hijau (G), dan Biru (B)."; return i; } },
    hnorm: { n: "Analisis · Histogram Normalisasi", p: [], hmode: "norm", f: (i) => { msg = "Histogram ternormalisasi: p(r_k) = n_k / N sehingga total probabilitas = 1.000."; return mapG(i, (v) => v); } },
    hm: { n: "Pengolahan · Histogram Matching", p: [], two: 1, hmode: "gray", f: histMatch },
    hs: { n: "Pengolahan · Histogram Stretching", p: [], hmode: "gray", f: stretch }
  } },
  geo: { n: "4. Transformasi Geometri", m: {
    tr: GEO([P("a", "Tx (px)", -300, 300, 1, 60), P("b", "Ty (px)", -300, 300, 1, 40)], (V) => T(V.a, V.b), 0),
    ro: GEO([P("a", "Sudut (derajat)", -360, 360, 1, 45)], (V) => { const r = (V.a * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]; }),
    sk: GEO([P("a", "Sx", -3, 3, 0.1, 1.5), P("b", "Sy", -3, 3, 0.1, 1.5)], (V) => [[V.a, 0, 0], [0, V.b, 0], [0, 0, 1]]),
    rf: GEO([P("a", "Fx (-1/1)", -1, 1, 2, -1), P("b", "Fy (-1/1)", -1, 1, 2, 1)], (V) => [[V.a, 0, 0], [0, V.b, 0], [0, 0, 1]])
  }, nm: { tr: "Translasi", ro: "Rotasi (thd pusat)", sk: "Scaling", rf: "Flipping" } },
  tepi: { n: "5. Pelacakan Tepi", m: {
    sob: { n: "Sobel", p: [], f: (i) => { msg = "mag = sqrt(Gx² + Gy²), kernel Sobel 3×3"; return edge(i, SX, SY); } },
    pre: { n: "Prewitt", p: [], f: (i) => { msg = "mag = sqrt(Gx² + Gy²), kernel Prewitt 3×3 (bobot seragam)"; return edge(i, PX, PY); } },
    rob: { n: "Roberts", p: [], f: (i) => { msg = "Gx = p(x,y)−p(x+1,y+1), Gy = p(x+1,y)−p(x,y+1)"; return roberts(i); } },
    cmp_sp: { n: "Bandingkan: Sobel vs Prewitt", p: [], f: (i) => {
      const a = edge(i, SX, SY), b = edge(i, PX, PY);
      const sa = edgeStats(a), sb = edgeStats(b);
      msg = `Perbandingan Sobel vs Prewitt:\n• Sobel   : rerata=${sa.mean.toFixed(1)}, rasio tepi(≥40)=${sa.ratio.toFixed(2)}%\n• Prewitt : rerata=${sb.mean.toFixed(1)}, rasio tepi(≥40)=${sb.ratio.toFixed(2)}%`;
      return sideBySide(a, b, "Sobel", "Prewitt");
    } },
    cmp_sr: { n: "Bandingkan: Sobel vs Roberts", p: [], f: (i) => {
      const a = edge(i, SX, SY), b = roberts(i);
      const sa = edgeStats(a), sb = edgeStats(b);
      msg = `Perbandingan Sobel vs Roberts:\n• Sobel   : rerata=${sa.mean.toFixed(1)}, rasio tepi(≥40)=${sa.ratio.toFixed(2)}%\n• Roberts : rerata=${sb.mean.toFixed(1)}, rasio tepi(≥40)=${sb.ratio.toFixed(2)}%`;
      return sideBySide(a, b, "Sobel", "Roberts");
    } },
    cmp_pr: { n: "Bandingkan: Prewitt vs Roberts", p: [], f: (i) => {
      const a = edge(i, PX, PY), b = roberts(i);
      const sa = edgeStats(a), sb = edgeStats(b);
      msg = `Perbandingan Prewitt vs Roberts:\n• Prewitt : rerata=${sa.mean.toFixed(1)}, rasio tepi(≥40)=${sa.ratio.toFixed(2)}%\n• Roberts : rerata=${sb.mean.toFixed(1)}, rasio tepi(≥40)=${sb.ratio.toFixed(2)}%`;
      return sideBySide(a, b, "Prewitt", "Roberts");
    } }
  } },
  bonus: { n: "6. Penampatan Citra", m: {
    cmp_ll: { n: "Lossless · Bandingkan RLE vs Huffman", p: [], f: compareLossless },
    dct_rec: { n: "Lossy · DCT 8×8 (Rekonstruksi IDCT)", p: [], f: (i) => runDct8(i, "rec") },
    dct_spec: { n: "Lossy · DCT 8×8 (Spektrum Frekuensi)", p: [], f: (i) => runDct8(i, "spec") },
    quant: { n: "Lossy · Quantization (8×8)", p: [P("q", "Quality (1–100)", 1, 100, 1, 50)], f: (i, V) => runQuantization(i, V.q) },
    jpeg_sim: { n: "Lossy · Simulasi JPEG", p: [P("q", "Quality (1–100)", 1, 100, 1, 60)], f: (i, V) => runJpegSim(i, V.q) }
  } }
};


const cur = () => M[$("mod").value].m[$("met").value];

function populateModules() {
  $("mod").innerHTML = Object.keys(M).map((k) => `<option value="${k}">${M[k].n}</option>`).join("");
}

function fillMet() {
  const m = M[$("mod").value];
  if (!m) return;
  $("met").innerHTML = Object.keys(m.m).map((k) => `<option value="${k}">${(m.nm && m.nm[k]) || m.m[k].n}</option>`).join("");
  par();
}

function par() {
  const item = cur();
  if (!item) return;
  $("f2-wrap").style.display = item.two ? "block" : "none";
  histMode = item.hmode || "gray";
  const lbl = histMode === "rgb" ? "Histogram RGB (R,G,B)" : histMode === "norm" ? "Histogram Normalisasi" : "Histogram Luminance";
  $("hla").textContent = lbl;
  $("hlr").textContent = histMode === "rgb" ? "Histogram RGB Hasil" : histMode === "norm" ? "Histogram Normalisasi Hasil" : "Histogram Hasil";
  $("par").innerHTML = item.p.map(([id, l, a, b, s, v]) =>
    Array.isArray(a)
      ? `<label for="p_${id}">${l}</label><select id="p_${id}">${a.map((o) => `<option>${o}</option>`).join("")}</select>`
      : `<label for="p_${id}">${l}</label><input type="range" id="p_${id}" min="${a}" max="${b}" step="${s}" value="${v}"><output id="o_${id}">${v}</output>`
  ).join("");
  document.querySelectorAll("#par input, #par select").forEach((e) => (e.oninput = run));
  run();
}

function hist(img, cv, txt) {
  const x = cv.getContext("2d"), g = toG(img), N = g.length || 1;
  x.clearRect(0, 0, 256, 90);
  if (histMode === "rgb") {
    const HR = new Array(256).fill(0), HG = new Array(256).fill(0), HB = new Array(256).fill(0);
    const d = img.data;
    for (let k = 0; k < d.length; k += 4) { HR[d[k]]++; HG[d[k + 1]]++; HB[d[k + 2]]++; }
    const mx = Math.max(...HR, ...HG, ...HB, 1);
    [[HR, "rgba(198,60,60,0.6)"], [HG, "rgba(60,150,80,0.6)"], [HB, "rgba(60,110,198,0.6)"]].forEach(([H, col]) => {
      x.fillStyle = col;
      H.forEach((c, k) => { const h = Math.round((c / mx) * 86); x.fillRect(k, 90 - h, 1, h); });
    });
  } else {
    const H = new Array(256).fill(0);
    g.forEach((v) => H[v]++);
    const mx = Math.max(...H, 1);
    x.fillStyle = "#604734";
    H.forEach((c, k) => { const h = Math.round((c / mx) * 86); x.fillRect(k, 90 - h, 1, h); });
    if (histMode === "norm") {
      x.fillStyle = "#866852";
      x.font = "10px JetBrains Mono, monospace";
      x.fillText(`max p=${(mx / N).toFixed(4)}`, 6, 12);
    }
  }
  const mean = g.reduce((a, b) => a + b, 0) / N;
  if (txt) {
    const s = [...g].sort((a, b) => a - b);
    const p = s[Math.floor(s.length * 0.02)] ?? 0;
    const q = s[Math.floor(s.length * 0.98)] ?? 0;
    return {
      mean,
      info: `Rerata=${mean.toFixed(1)} · rentang efektif ${p}–${q} → ` + (q - p < 100 ? "KONTRAS RENDAH" : mean < 85 ? "GELAP (under-exposed)" : mean > 170 ? "TERANG (over-exposed)" : "kontras baik")
    };
  }
  return { mean };
}

function run() {
  if (!src) return;
  const item = cur();
  if (!item) return;
  const V = {};
  item.p.forEach(([id, , a]) => {
    const e = $("p_" + id);
    if (!e) return;
    V[id] = Array.isArray(a) ? e.value : +e.value;
    const o = $("o_" + id);
    if (o) o.textContent = e.value;
  });
  msg = "";
  const t0 = performance.now();
  const out = item.f(src, V);
  const o = out || src;
  R.width = o.width; R.height = o.height;
  xr.putImageData(o, 0, 0);
  hist(src, $("ha"));
  const r = hist(o, $("hr"), 1);
  const dur = (performance.now() - t0).toFixed(0);
  $("st-dim").textContent = `${o.width}×${o.height}`;
  $("st-mean").textContent = r.mean.toFixed(1);
  $("st-time").textContent = `${dur} ms`;
  $("msg").textContent = (msg ? msg + "\n\n" : "") + "Histogram hasil: " + r.info + `\nWaktu proses: ${dur} ms`;
}

function loadImg(file, cb) {
  const im = new Image();
  im.onload = () => {
    const k = Math.min(1, 600 / Math.max(im.width, im.height));
    const w = Math.max(1, Math.round(im.width * k));
    const h = Math.max(1, Math.round(im.height * k));
    cb(im, w, h);
  };
  im.src = URL.createObjectURL(file);
}

$("mod").onchange = fillMet;
$("met").onchange = par;
$("rs").onclick = par;

$("f").onchange = (e) => {
  const f = e.target.files[0]; if (!f) return;
  loadImg(f, (im, w, h) => {
    A.width = w; A.height = h;
    xa.drawImage(im, 0, 0, w, h);
    src = xa.getImageData(0, 0, w, h);
    run();
  });
};
$("f2").onchange = (e) => {
  const f = e.target.files[0]; if (!f) return;
  loadImg(f, (im, w, h) => {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const cx = c.getContext("2d");
    cx.drawImage(im, 0, 0, w, h);
    src2 = cx.getImageData(0, 0, w, h);
    run();
  });
};

A.onmousemove = (e) => {
  if (!src) return;
  const r = A.getBoundingClientRect();
  const x = Math.min(A.width - 1, Math.max(0, Math.floor(((e.clientX - r.left) * A.width) / r.width)));
  const y = Math.min(A.height - 1, Math.max(0, Math.floor(((e.clientY - r.top) * A.height) / r.height)));
  const k = (y * A.width + x) * 4, d = src.data;
  $("px").textContent = `(${x},${y}) idx=${k}  R=${d[k]} G=${d[k + 1]} B=${d[k + 2]} A=${d[k + 3]}`;
};

$("dl").onclick = () => {
  if (!src) return alert("Unggah citra dulu.");
  const a = document.createElement("a");
  a.href = R.toDataURL("image/png");
  a.download = "hasil.png";
  a.click();
};

populateModules();
fillMet();
