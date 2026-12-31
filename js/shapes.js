const TAU = Math.PI * 2;
let _S = 1;
function seedRng(n) { _S = n >>> 0; }
const rnd = () => { _S |= 0; _S = (_S + 0x6D2B79F5) | 0; let t = Math.imul(_S ^ (_S >>> 15), 1 | _S); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function rgb(h) {
    const f = (v) => Math.pow(v / 255, 2.2);
    return [f((h >> 16) & 255), f((h >> 8) & 255), f(h & 255)];
}
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

class Writer {
    constructor(n) { this.n = n; this.i = 0; this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3); }
    put(x, y, z, c, k = 1) {
        const j = this.i * 3;
        this.pos[j] = x; this.pos[j + 1] = y; this.pos[j + 2] = z;
        this.col[j] = c[0] * k; this.col[j + 1] = c[1] * k; this.col[j + 2] = c[2] * k;
        this.i++;
    }
    result() { return { pos: this.pos, col: this.col }; }
}

export function makeTextMask(lines) {
    const W = 1024, H = 1024, fs = 54, pitch = 82;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.font = `700 ${fs}px Poppins, "Segoe UI", Arial, sans-serif`;
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const rows = Math.floor(H / pitch);
    for (let r = 0; r < rows; r++) {
        const phrase = lines[r % lines.length] + '      ';
        let str = phrase;
        while (ctx.measureText(str).width < W * 2) str += phrase;
        ctx.fillText(str, -Math.random() * ctx.measureText(phrase).width, r * pitch + pitch / 2);
    }
    const d = ctx.getImageData(0, 0, W, H).data;
    const m = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) m[i] = d[i * 4 + 3] > 140 ? 1 : 0;
    return {
        tile: 3.6,
        at(a, b) {
            const ix = Math.floor((a - Math.floor(a)) * W), iy = Math.floor((b - Math.floor(b)) * H);
            return m[iy * W + ix] === 1;
        },
    };
}

export function buildCloud(N) {
    const w = new Writer(N);
    const a = rgb(0xff7fbd), b = rgb(0xffd9b0);
    const g = () => { let u = 0; for (let i = 0; i < 4; i++) u += rnd(); return (u - 2) * 1.2; };
    for (let i = 0; i < N; i++) {
        w.put(g() * 1.1, g() * 1.3 + 0.2, g() * 1.1, mix(a, b, rnd() * 0.6), 0.35 + 0.3 * rnd());
    }
    return w.result();
}

export function buildRose(N, mask = null, open = 0) {
    const w = new Writer(N);
    const o = open;
    const nHead = Math.floor(N * 0.62);
    const nSep = Math.floor(N * 0.03);
    const nStem = Math.floor(N * 0.12);

    const L = 11;
    const ks = [3, 3, 4, 4, 5, 5, 6, 6, 7, 8, 9];
    const layers = [];
    for (let l = 0; l < L; l++) {
        const t = l / (L - 1);
        const ly = {
            t, k: ks[l], ph: l * 2.399,
            rb: 0.10 + 0.22 * t,
            rm: 0.28 + 0.52 * t + o * (0.10 + 0.55 * t),
            close: 0.25 * Math.pow(1 - t, 1.2) * (1 - 0.6 * o),
            H: 1.05 - 0.12 * t - o * (0.05 + 0.35 * t),
            y0: 0.10 * (1 - t),
            droop: 0.28 * t + o * (0.10 + 0.40 * t),
            bulge: 0.12 + 0.08 * (1 - t) + 0.10 * t,
            rref: 0.3 + 0.55 * t,
        };
        ly.w = ly.k * (ly.rb + ly.rm) * 0.5 * ly.H + 0.05;
        layers.push(ly);
    }
    const wref = layers.map((q) => q.k * (q.rb + (0.28 + 0.52 * q.t + 0.5 * (0.10 + 0.55 * q.t))) * 0.5 * 0.8 + 0.25 * (1 - q.t));
    const totalW = wref.reduce((x, y) => x + y, 0);

    const wprof = (u) => (u < 0.65 ? 0.75 + 0.25 * (u / 0.65) : Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.65) / 0.35, 2))));
    const cIn = rgb(0xb0155f), cOut = rgb(0xff4fa3), cTip = rgb(0xffc4e0);

    const headPoint = () => {
        let r = rnd() * totalW, li = L - 1;
        for (let q = 0; q < L; q++) { if ((r -= wref[q]) <= 0) { li = q; break; } }
        const ly = layers[li];
        let x, y, z, c, k;
        for (let tr = 0; tr < 40; tr++) {
            const p = Math.floor(rnd() * ly.k);
            let u, wp;
            do { u = rnd(); wp = wprof(u); } while (rnd() > wp);
            const v = rnd() * 2 - 1;
            let rad = ly.rb + (ly.rm - ly.rb) * Math.pow(u, 0.8) - ly.close * u * u * u + ly.bulge * Math.sin(Math.PI * u) * (1 - 0.5 * o);
            rad += 0.05 * (1 - v * v) * u * (0.3 + ly.t);
            rad += 0.03 * ly.t * Math.sin(u * 9 + v * 4 + p) * u;
            rad += (rnd() - 0.5) * 0.012;
            y = ly.y0 + ly.H * (u - ly.droop * u * u * u) + 0.04 * ly.t * Math.sin(v * 5 + p * 2) * u * u;
            const phiP = ly.ph + (p * TAU) / ly.k + v * (Math.PI / ly.k) * 1.3 * wp;
            x = rad * Math.cos(phiP); z = rad * Math.sin(phiP);
            c = mix(cIn, cOut, 0.2 + 0.8 * ly.t);
            c = mix(c, cTip, smooth(0.7, 1, u) * 0.7);
            k = (0.9 + 0.6 * u) * (0.9 + 0.2 * rnd());
            if (!mask) break;
            if (mask.at(-(phiP * ly.rref) / mask.tile + ly.ph * 0.37, -(u * 0.9) / mask.tile + ly.t * 0.31 + p * 0.17)) break;
        }
        w.put(x, y, z, c, k);
    };

    const gS = rgb(0x1fa070), gL = rgb(0x8dffd0);
    const sepPoint = () => {
        if (rnd() < 0.35) {
            const a = rnd() * TAU, b = Math.acos(2 * rnd() - 1), r = 0.2;
            w.put(r * Math.sin(b) * Math.cos(a), -0.17 + r * Math.cos(b) * 0.9, r * Math.sin(b) * Math.sin(a), mix(gS, gL, rnd() * 0.5), 1.0 + 0.2 * rnd());
            return;
        }
        const p = Math.floor(rnd() * 5), u = rnd(), v = rnd() * 2 - 1;
        const hw = 0.2 * Math.pow(1 - u, 0.7) * (0.6 + 0.4 * Math.sin(u * Math.PI * 0.9));
        const rad = 0.16 + (0.6 + 0.45 * o) * u;
        const y = -0.02 - 0.3 * Math.pow(u, 1.3) * (1 - 0.3 * o);
        const phi = 0.31 + (p * TAU) / 5 + (v * hw) / Math.max(rad, 0.2);
        w.put(rad * Math.cos(phi), y, rad * Math.sin(phi), mix(gS, gL, u * 0.7 + rnd() * 0.2), 1.0 + 0.2 * rnd());
    };

    const stemPath = (s) => ({ x: 0.22 * Math.sin(s * Math.PI * 1.3), y: -0.25 - 3.15 * s, z: 0.08 * Math.sin(s * 5) });
    const stemPoint = () => {
        const s = rnd(), P = stemPath(s), a = rnd() * TAU, r = 0.055 * (1 - 0.25 * s);
        w.put(P.x + r * Math.cos(a), P.y, P.z + r * Math.sin(a), mix(rgb(0x2fbf8a), rgb(0x9dffd8), rnd() * 0.7), 1.0 + 0.3 * rnd());
    };

    const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const leafDefs = [
        { s: 0.28, side: -1, L: 1.45, W: 0.46, tilt: 0.45, wt: 0.4 },
        { s: 0.45, side: 1, L: 1.3, W: 0.42, tilt: 0.4, wt: 0.35 },
        { s: 0.68, side: -1, L: 1.0, W: 0.34, tilt: 0.5, wt: 0.25 },
    ];
    for (const lf of leafDefs) {
        lf.base = stemPath(lf.s);
        lf.d = norm([lf.side * Math.cos(lf.tilt), Math.sin(lf.tilt), 0.15 * lf.side]);
        let n = [-lf.side * 0.25, 0.55, 1];
        const k = dot(n, lf.d);
        n = norm([n[0] - lf.d[0] * k, n[1] - lf.d[1] * k, n[2] - lf.d[2] * k]);
        lf.n = n;
        lf.wv = norm(cross(n, lf.d));
    }
    const cLeafA = rgb(0x1c9a6c), cLeafB = rgb(0x70f0bc), cVein = rgb(0xd6fff0);
    const leafPoint = () => {
        let r = rnd(), lf = leafDefs[2];
        for (const q of leafDefs) { if ((r -= q.wt) <= 0) { lf = q; break; } }
        let px, py, pz, c, b;
        for (let tr = 0; tr < 40; tr++) {
            let u, hw;
            do {
                u = rnd();
                hw = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 0.9) * (1 + 0.05 * Math.sin(u * 45));
            } while (rnd() > hw);
            const v = rnd() * 2 - 1;
            const half = lf.W * hw;
            const fold = 0.6 * Math.abs(v) * half;
            const droop = 0.18 * u * u * lf.L;
            px = lf.base.x + lf.side * 0.04 + lf.d[0] * u * lf.L + lf.wv[0] * v * half + lf.n[0] * fold;
            py = lf.base.y + lf.d[1] * u * lf.L + lf.wv[1] * v * half + lf.n[1] * fold - droop;
            pz = lf.base.z + lf.d[2] * u * lf.L + lf.wv[2] * v * half + lf.n[2] * fold;
            c = mix(cLeafA, cLeafB, 0.3 + 0.5 * (1 - Math.abs(v)) * (0.6 + 0.4 * u));
            b = 1.0 + 0.3 * rnd();
            if (Math.abs(v) < 0.04) c = mix(c, cVein, 0.5);
            if (!mask) break;
            if (mask.at((lf.side * u * lf.L) / mask.tile + lf.s, -(v * half) / mask.tile + lf.s * 3)) break;
        }
        w.put(px, py, pz, c, b);
    };

    for (let i = 0; i < N; i++) {
        seedRng(i * 2654435761 + 12345);
        if (i < nHead) headPoint();
        else if (i < nHead + nSep) sepPoint();
        else if (i < nHead + nSep + nStem) stemPoint();
        else leafPoint();
    }

    const K = 1.3, DY = 1.17;
    for (let i = 0; i < N; i++) { w.pos[i * 3] *= K; w.pos[i * 3 + 1] = (w.pos[i * 3 + 1] + DY) * K; w.pos[i * 3 + 2] *= K; }
    return w.result();
}

export function buildHeart(N, mask = null) {
    const w = new Writer(N);
    const S = 0.135, DEPTH = 0.62, CYC = -2.5;
    const cEdge = rgb(0xff86c0), cCore = rgb(0xc2185b);
    for (let i = 0; i < N; i++) {
        let x, y, z, c, k;
        for (let tr = 0; tr < 40; tr++) {
            const t = rnd() * TAU;
            const hx = 16 * Math.pow(Math.sin(t), 3);
            const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
            const roll = rnd();
            let s, zf, ring = false;
            if (roll < 0.06) { s = 1; zf = 1; ring = true; }
            else if (roll < 0.88) { s = Math.pow(rnd(), 0.4); zf = 1; }
            else { s = Math.pow(rnd(), 0.5) * 0.9; zf = rnd() * 0.85; }
            const sg = rnd() < 0.5 ? -1 : 1;
            x = hx * s * S;
            y = (hy - CYC) * s * S;
            z = sg * DEPTH * Math.sqrt(Math.max(0, 1 - s * s)) * zf + (rnd() - 0.5) * 0.03;
            c = mix(cCore, cEdge, Math.pow(s, 2));
            k = 1.0 + 0.5 * rnd();
            if (!mask || ring) break;
            if (mask.at(x / mask.tile, -y / mask.tile)) break;
        }
        w.put(x, y, z, c, k);
    }
    return w.result();
}

export function buildText(str, N, theme) {
    const W = 1400, H = 300;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    const family = `Poppins, "Segoe UI", Arial, sans-serif`;
    let size = 170;
    ctx.font = `700 ${size}px ${family}`;
    const mw = ctx.measureText(str).width;
    if (mw > W * 0.94) { size *= (W * 0.94) / mw; ctx.font = `700 ${size}px ${family}`; }
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(str, W / 2, H / 2);
    const d = ctx.getImageData(0, 0, W, H).data;
    const idx = [];
    for (let i = 3; i < d.length; i += 4) if (d[i] > 128) idx.push((i - 3) / 4);
    const sc = 8.6 / W;
    const base = rgb(theme), white = rgb(0xffffff);
    const w = new Writer(N);
    for (let i = 0; i < N; i++) {
        const p = idx[Math.floor(rnd() * idx.length)] || 0;
        const px = p % W, py = Math.floor(p / W);
        w.put((px - W / 2 + rnd()) * sc, -(py - H / 2 + rnd()) * sc, (rnd() - 0.5) * 0.15, mix(base, white, 0.3 * rnd()), 0.85 + 0.35 * rnd());
    }
    return w.result();
}

function boxBlur(src, w, h, r) {
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
        let acc = 0;
        for (let x = -r; x <= r; x++) acc += src[y * w + clamp(x, 0, w - 1)];
        for (let x = 0; x < w; x++) {
            tmp[y * w + x] = acc / (2 * r + 1);
            acc += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)];
        }
    }
    for (let x = 0; x < w; x++) {
        let acc = 0;
        for (let y = -r; y <= r; y++) acc += tmp[clamp(y, 0, h - 1) * w + x];
        for (let y = 0; y < h; y++) {
            out[y * w + x] = acc / (2 * r + 1);
            acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
        }
    }
    return out;
}

export function buildPortrait(img, N, theme, o) {
    seedRng(20270101);
    const maxDim = 520;
    const sc0 = maxDim / Math.max(img.width, img.height);
    const w = Math.max(8, Math.round(img.width * sc0)), h = Math.max(8, Math.round(img.height * sc0));
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;

    let lum = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
        lum[i] = (0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2]) / 255;
    }
    const blur = boxBlur(lum, w, h, Math.max(3, Math.round(w / 60)));
    for (let i = 0; i < lum.length; i++) lum[i] = clamp(lum[i] + o.sharpen * (lum[i] - blur[i]) * 1.0, -0.5, 1.5);
    const sorted = Float32Array.from(lum).sort();
    const lo = sorted[Math.floor(sorted.length * 0.02)], hi = sorted[Math.floor(sorted.length * 0.98)];
    const range = Math.max(0.05, hi - lo);
    for (let i = 0; i < lum.length; i++) {
        const v = clamp((lum[i] - lo) / range);
        lum[i] = o.invert ? 1 - v : v;
    }
    const wt = new Float64Array(w * h);
    for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
            const i = y * w + x;
            const gx = -lum[i - w - 1] - 2 * lum[i - 1] - lum[i + w - 1] + lum[i - w + 1] + 2 * lum[i + 1] + lum[i + w + 1];
            const gy = -lum[i - w - 1] - 2 * lum[i - w] - lum[i - w + 1] + lum[i + w - 1] + 2 * lum[i + w] + lum[i + w + 1];
            const edge = clamp(Math.hypot(gx, gy) * 0.6);
            const nx = (x / w - 0.5) * 2, ny = (y / h - 0.5) * 2;
            const r = Math.pow(Math.pow(Math.abs(nx), 3) + Math.pow(Math.abs(ny), 3), 1 / 3);
            const vig = o.vignette ? 1 - smooth(0.78, 1.05, r) : 1;
            wt[i] = (Math.pow(lum[i], o.gamma) * o.fill + edge * o.edge) * vig + 0.0005;
        }
    }
    const cum = new Float64Array(w * h);
    let acc = 0;
    for (let i = 0; i < w * h; i++) { acc += wt[i]; cum[i] = acc; }

    const pick = new Uint32Array(N);
    for (let n = 0; n < N; n++) {
        const target = ((n + rnd()) / N) * acc;
        let a = 0, b = cum.length - 1;
        while (a < b) { const m = (a + b) >> 1; if (cum[m] < target) a = m + 1; else b = m; }
        pick[n] = a;
    }
    for (let n = N - 1; n > 0; n--) { const j = Math.floor(rnd() * (n + 1)); const t = pick[n]; pick[n] = pick[j]; pick[j] = t; }

    const aspect = w / h;
    let Hw = o.height, Ww = Hw * aspect;
    if (Ww > o.maxWidth) { Ww = o.maxWidth; Hw = Ww / aspect; }
    const lo2 = rgb(0x9b1d6a), mid = rgb(0xff5fa2), hi2 = rgb(0xffeed6), base = rgb(theme);
    const ramp = (l) => (l < 0.5 ? mix(lo2, mid, l * 2) : mix(mid, hi2, (l - 0.5) * 2));
    const out = new Writer(N);
    for (let n = 0; n < N; n++) {
        const a = pick[n];
        const px = a % w, py = Math.floor(a / w);
        const fx = (px + rnd()) / w, fy = (py + rnd()) / h;
        const x = (fx - 0.5) * Ww, y = -(fy - 0.5) * Hw;
        const nx = (fx - 0.5) * 2, ny = (fy - 0.5) * 2;
        const rr = clamp(nx * nx * 0.9 + ny * ny * 0.8);
        const z = (lum[a] - 0.5) * o.depth + o.bulge * (1 - rr) + (rnd() - 0.5) * 0.03;
        let c, k;
        if (o.usePhotoColors) {
            const j = a * 4;
            c = [Math.pow(data[j] / 255, 2.2), Math.pow(data[j + 1] / 255, 2.2), Math.pow(data[j + 2] / 255, 2.2)];
            k = 1.3;
        } else if (o.duotone) {
            c = ramp(lum[a]); k = 0.55 + 0.9 * lum[a];
        } else {
            c = base; k = 0.3 + 1.1 * lum[a];
        }
        out.put(x, y, z, c, k);
    }
    return { ...out.result(), aspect };
}