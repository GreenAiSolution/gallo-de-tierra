#!/usr/bin/env python3
"""Procedural material textures for the Gallo de Tierra site.

Every image is rendered from noise + geometry (no photos), and every one
tiles seamlessly (FFT noise is periodic; geometry wraps). Output: assets/tex/*.webp

    python3 tools/gen_textures.py
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), "..", "assets", "tex")
os.makedirs(OUT, exist_ok=True)


# ---------------------------------------------------------------- utilities
def fnoise(n, beta=2.0, seed=0, sx=1.0, sy=1.0, m=None):
    """Periodic 1/f^beta noise, normalised 0..1. sx/sy stretch frequencies
    (sx<1 = features elongated along x)."""
    m = m or n
    rng = np.random.default_rng(seed)
    wn = rng.standard_normal((m, n))
    fy = np.fft.fftfreq(m)[:, None] * m / sy
    fx = np.fft.fftfreq(n)[None, :] * n / sx
    f = np.sqrt(fx * fx + fy * fy)
    f[0, 0] = 1
    amp = 1.0 / f ** (beta / 2)
    amp[0, 0] = 0
    out = np.real(np.fft.ifft2(np.fft.fft2(wn) * amp))
    out -= out.min()
    out /= out.max()
    return out


def bandnoise(n, lo, hi, seed=0, m=None):
    """Periodic band-limited noise (frequencies lo..hi cycles per tile)."""
    m = m or n
    rng = np.random.default_rng(seed)
    wn = rng.standard_normal((m, n))
    fy = np.fft.fftfreq(m)[:, None] * m
    fx = np.fft.fftfreq(n)[None, :] * n
    f = np.sqrt(fx * fx + fy * fy)
    mask = ((f >= lo) & (f <= hi)).astype(float)
    out = np.real(np.fft.ifft2(np.fft.fft2(wn) * mask))
    out -= out.min()
    out /= out.max()
    return out


def shade(h, strength=1.0, light=(-0.55, -0.65, 0.52)):
    """Lambert shading of a periodic heightmap. Returns ~0..1.4 multiplier."""
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * strength
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * strength
    nz = 1.0 / np.sqrt(gx * gx + gy * gy + 1)
    nx, ny = -gx * nz, -gy * nz
    L = np.array(light, float)
    L /= np.linalg.norm(L)
    d = nx * L[0] + ny * L[1] + nz * L[2]
    flat = L[2]
    return np.clip(d / flat, 0, 2)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def save(rgb, name, q=80):
    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB")
    path = os.path.join(OUT, name)
    img.save(path, "WEBP", quality=q, method=6)
    print(f"{name:28s} {img.size[0]}x{img.size[1]}  {os.path.getsize(path)//1024} KB")
    return img


def stamp_particles(n, count, rmin, rmax, palette, seed, height=None, colmap=None,
                    angular=0.0, flat=0.0, squash=(0.6, 1.0)):
    """Scatter shaded pebbles/grains (domes) into height + colour maps, wrapping."""
    rng = np.random.default_rng(seed)
    if height is None:
        height = np.zeros((n, n))
    if colmap is None:
        colmap = np.zeros((n, n, 3))
    pal = np.array(palette, float)
    for _ in range(count):
        r = rng.uniform(rmin, rmax)
        cx, cy = rng.uniform(0, n, 2)
        ang = rng.uniform(0, np.pi)
        sq = rng.uniform(*squash)
        R = int(np.ceil(r)) + 2
        ys = np.arange(int(cy) - R, int(cy) + R + 1)
        xs = np.arange(int(cx) - R, int(cx) + R + 1)
        X, Y = np.meshgrid(xs - cx, ys - cy)
        u = X * np.cos(ang) + Y * np.sin(ang)
        v = (-X * np.sin(ang) + Y * np.cos(ang)) / sq
        if angular:
            th = np.arctan2(v, u)
            k = rng.integers(4, 7)
            ph = rng.uniform(0, 6.28)
            rr = r * (1 - angular * np.abs(np.cos(k * th / 2 + ph)) * 0.5)
        else:
            rr = r
        d = np.sqrt(u * u + v * v) / rr
        inside = d < 1
        if not inside.any():
            continue
        dome = np.sqrt(np.clip(1 - d * d, 0, 1))
        if flat:
            dome = np.minimum(dome, 1 - flat) / (1 - flat)
        z = dome * r * 0.9 + 0.001
        col = pal[rng.integers(len(pal))] * rng.uniform(0.85, 1.12)
        yy = ys % n
        xx = xs % n
        sub_h = height[np.ix_(yy, xx)]
        win = inside & (z > sub_h)
        sub_h[win] = z[win]
        height[np.ix_(yy, xx)] = sub_h
        sub_c = colmap[np.ix_(yy, xx)]
        sub_c[win] = col
        colmap[np.ix_(yy, xx)] = sub_c
    return height, colmap


# ------------------------------------------------------------- TRAVERTINE
def rect_field(n, rects, gap, edge_noise_seed=1, chip=6.0):
    """Tile-id map and distance-to-edge map for axis-aligned rects (pixels)."""
    tid = -np.ones((n, n), int)
    dist = np.zeros((n, n))
    for i, (x0, y0, x1, y1) in enumerate(rects):
        xa, xb, ya, yb = x0 + gap, x1 - gap, y0 + gap, y1 - gap
        ys = np.arange(int(ya), int(yb))
        xs = np.arange(int(xa), int(xb))
        X, Y = np.meshgrid(xs + 0.5, ys + 0.5)
        d = np.minimum(np.minimum(X - xa, xb - X), np.minimum(Y - ya, yb - Y))
        yy, xx = ys % n, xs % n
        tid[np.ix_(yy, xx)] = i
        dist[np.ix_(yy, xx)] = d
    return tid, dist


def travertine(name, rects, n, seed=7, tones=None):
    rng = np.random.default_rng(seed)
    gap = 1.6
    tid, dist = rect_field(n, rects, gap)
    tones = tones or [(231, 216, 190), (222, 204, 174), (236, 224, 202),
                      (214, 194, 162), (226, 208, 178), (219, 198, 165)]
    tones = np.array(tones, float)
    # chipped, tumbled edge: jitter the distance with noise
    en = fnoise(n, 1.4, seed + 1)
    d2 = dist - (en - 0.5) * 7.0 - bandnoise(n, 60, 140, seed + 2) * 2.5
    edge = smoothstep(0.0, 9.0, d2)
    # stone banding (two orientations)
    bands_h = fnoise(n, 2.6, seed + 3, sx=6.0, sy=0.7)
    bands_v = fnoise(n, 2.6, seed + 4, sx=0.7, sy=6.0)
    fine = fnoise(n, 1.2, seed + 5)
    mott = fnoise(n, 3.0, seed + 6)
    col = np.zeros((n, n, 3))
    hgt = np.zeros((n, n))
    orient = rng.integers(0, 2, len(rects))
    tint = tones[rng.integers(0, len(tones), len(rects))] * rng.uniform(0.95, 1.04, (len(rects), 1))
    valid = tid >= 0
    T = np.where(valid, tid, 0)
    bands = np.where(orient[T] == 0, bands_h, bands_v)
    vein = smoothstep(0.5, 0.9, bands) * 0.30 + smoothstep(0.42, 0.1, bands) * 0.10
    wisp = smoothstep(0.62, 0.7, bands) - smoothstep(0.7, 0.78, bands)
    vein = vein + wisp * 0.12
    base = tint[T]
    shadecol = np.array([150, 118, 82], float)
    col = base * (1 - vein[..., None]) + shadecol * vein[..., None]
    col *= (0.94 + 0.10 * mott)[..., None]
    col *= (0.97 + 0.06 * fine)[..., None]
    # pits: irregular voids from anisotropic noise, clustered along bands
    ph = bandnoise(n, 40, 160, seed + 10, m=None)
    pa = fnoise(n, 1.6, seed + 11, sx=3.0, sy=0.8)
    pb = fnoise(n, 1.6, seed + 12, sx=0.8, sy=3.0)
    pn = np.where(orient[T] == 0, pa, pb)
    cluster = smoothstep(0.45, 0.8, bands) * 0.6 + 0.4
    pv = pn * 0.6 + ph * 0.4 + (cluster - 0.7) * 0.15
    pits = smoothstep(0.64, 0.675, pv)
    hgt = edge * 2.4 + fine * 0.5 - pits * 1.4
    hgt = np.where(valid, hgt, -1.0)
    sh = shade(hgt, 1.2)
    # pit interior darkening (filled-looking dirt in the voids)
    pitcol = np.array([168, 138, 98], float)
    col = col * (1 - 0.8 * pits[..., None]) + pitcol * 0.8 * pits[..., None]
    col = col * (0.78 + 0.22 * edge[..., None])
    joint = np.array([196, 176, 140], float) * (0.75 + 0.25 * fine[..., None])
    joint = joint * 0.85
    col = np.where(valid[..., None], col, joint)
    out = col * (0.74 + 0.30 * sh[..., None])
    save(out, name)


def french_rects(cell):
    mod = [(0, 0, 3, 2), (3, 0, 2, 3), (5, 0, 1, 1), (5, 1, 1, 2), (0, 2, 2, 2), (2, 2, 1, 1),
           (2, 3, 1, 2), (3, 3, 3, 2), (0, 4, 2, 2), (2, 5, 1, 1), (3, 5, 2, 1), (5, 5, 1, 1)]
    rects = []
    for my in range(2):
        for mx in range(-1, 3):
            off = 3 if my % 2 else 0
            for (x, y, w, h) in mod:
                X = (mx * 6 + x + off)
                Y = my * 6 + y
                rects.append((X * cell, Y * cell, (X + w) * cell, (Y + h) * cell))
    # dedupe (wrapping duplicates harmless but keep within 0..2n)
    n = 12 * cell
    keep = []
    seen = set()
    for r in rects:
        key = (r[0] % n, r[1] % n)
        if key in seen:
            continue
        seen.add(key)
        keep.append(r)
    return keep


def straight_rects(cell, n):
    # 16x24 in straight-lay, every other row offset (running/brick lay)
    rects = []
    w, h = 3 * cell, 2 * cell
    rows = n // h
    for r in range(rows):
        off = (w // 2) if r % 2 else 0
        for c in range(-1, n // w + 1):
            x0 = c * w + off
            rects.append((x0, r * h, x0 + w, r * h + h))
    seen, keep = set(), []
    for rc in rects:
        k = (rc[0] % n, rc[1] % n)
        if k not in seen:
            seen.add(k)
            keep.append(rc)
    return keep


# ------------------------------------------------------------------ PAVERS
def herringbone_rects(u, n):
    # lattice (1,1),(2,-2); H brick 2x1 at origin, V brick 1x2 at offset found by search
    def cover(off):
        g = np.zeros((8, 8), int)
        for a in range(-12, 12):
            for b in range(-12, 12):
                ox, oy = a + 2 * b, a - 2 * b
                for (x, y, w, h) in [(ox, oy, 2, 1), (ox + off[0], oy + off[1], 1, 2)]:
                    for yy in range(y, y + h):
                        for xx in range(x, x + w):
                            if 0 <= xx < 8 and 0 <= yy < 8:
                                g[yy, xx] += 1
        return g
    off = None
    for rx in range(-3, 4):
        for ry in range(-3, 4):
            if (cover((rx, ry)) == 1).all():
                off = (rx, ry)
                break
        if off:
            break
    assert off, "no herringbone tiling found"
    units = n // u
    rects = []
    seen = set()
    for a in range(-units * 2, units * 2):
        for b in range(-units, units):
            ox, oy = a + 2 * b, a - 2 * b
            for (x, y, w, h) in [(ox, oy, 2, 1), (ox + off[0], oy + off[1], 1, 2)]:
                if -2 <= x < units and -2 <= y < units:
                    k = (x % units, y % units, w)
                    if k in seen:
                        continue
                    seen.add(k)
                    rects.append((x * u, y * u, (x + w) * u, (y + h) * u))
    return rects


def runbond_rects(u, n):
    rects = []
    units = n // u
    for r in range(units):
        off = 1 if r % 2 else 0
        for c in range(-1, units // 2 + 1):
            x = c * 2 + off
            rects.append((x * u, r * u, (x + 2) * u, (r + 1) * u))
    seen, keep = set(), []
    for rc in rects:
        k = (rc[0] % n, rc[1] % n)
        if k not in seen:
            seen.add(k)
            keep.append(rc)
    return keep


def pavers(name, rects, n, seed=11):
    rng = np.random.default_rng(seed)
    tid, dist = rect_field(n, rects, 1.8)
    valid = tid >= 0
    T = np.where(valid, tid, 0)
    # warm Valley blend: sand, tan, rust, a few charcoal
    pal = np.array([(196, 166, 128), (178, 146, 110), (160, 120, 88), (204, 178, 140),
                    (146, 108, 80), (120, 104, 92), (186, 150, 112)], float)
    weights = np.array([.2, .2, .16, .14, .12, .06, .12])
    tint = pal[rng.choice(len(pal), len(rects), p=weights / weights.sum())]
    tint *= rng.uniform(0.92, 1.06, (len(rects), 1))
    alt = pal[rng.choice(len(pal), len(rects))]
    blendn = fnoise(n, 2.4, seed + 1)
    mix = smoothstep(0.45, 0.75, blendn)[..., None] * 0.55
    col = tint[T] * (1 - mix) + alt[T] * mix
    grain = bandnoise(n, 150, 512, seed + 2)
    speck = (bandnoise(n, 200, 512, seed + 3) > 0.78).astype(float)
    col *= (0.93 + 0.12 * grain)[..., None]
    col *= (1 - 0.12 * speck)[..., None]
    bevel = smoothstep(0.0, 3.2, dist - (fnoise(n, 1.8, seed + 4) - .5) * 1.2)
    face = bandnoise(n, 120, 512, seed + 5)
    hgt = np.where(valid, bevel * 1.8 + face * 0.9 + grain * 0.3, -1.0)
    sh = shade(hgt, 1.0)
    joint = np.array([150, 136, 116], float)[None, None, :] * (0.8 + 0.3 * grain[..., None])
    col = np.where(valid[..., None], col * (0.8 + 0.2 * bevel[..., None]), joint * 0.7)
    out = col * (0.72 + 0.32 * sh[..., None])
    save(out, name)


# ---------------------------------------------------------------- CONCRETE
def concrete_broom(name, n=1024, seed=21):
    base = np.array([204, 194, 178], float)
    mott = fnoise(n, 3.2, seed)
    mott2 = fnoise(n, 2.2, seed + 1)
    yy0 = np.arange(n)[:, None]; xx0 = np.arange(n)[None, :]
    wav = (fnoise(n, 3.0, seed + 9) - 0.5) * 18
    rng = np.random.default_rng(seed + 2)
    fy = np.abs(np.fft.fftfreq(n)[:, None] * n); fx = np.abs(np.fft.fftfreq(n)[None, :] * n)
    mask = (fx <= 4) * ((fy >= 50) & (fy <= 300))
    bro = np.real(np.fft.ifft2(np.fft.fft2(rng.standard_normal((n, n))) * mask))
    bro = (bro - bro.min()) / (bro.max() - bro.min())
    broom = bro[((yy0 + wav).astype(int)) % n, xx0 % n]   # long thin streaks along x, wavy
    broom2 = bandnoise(n, 90, 400, seed + 3)
    pores = (bandnoise(n, 250, 512, seed + 4) > 0.83).astype(float)
    # control joints: tooled grooves every 512px with smooth trowel border
    y = np.arange(n)[:, None] * np.ones((1, n))
    x = np.ones((n, 1)) * np.arange(n)[None, :]
    period = n // 2
    dy = np.abs(((y + period / 2) % period) - period / 2)
    dx = np.abs(((x + period / 2) % period) - period / 2)
    dj = np.minimum(dx, dy)
    border = smoothstep(26, 34, dj)              # broom only away from the joint border
    groove = 1 - smoothstep(1.5, 3.5, dj)
    hgt = (broom * 1.1 + broom2 * 0.5) * border + mott2 * 0.4 - groove * 3.0 - pores * 0.5
    sh = shade(hgt, 1.6, light=(-0.2, -0.9, 0.45))
    col = base * (0.9 + 0.12 * mott[..., None]) * (0.96 + 0.06 * mott2[..., None])
    col = col * (1 - 0.06 * (1 - border[..., None]) * -1)  # trowel border slightly lighter
    col = col * (1 - 0.5 * groove[..., None])
    out = col * (0.66 + 0.38 * sh[..., None])
    save(out, name)


def concrete_aggregate(name, n=1024, seed=31):
    matrix = np.array([176, 166, 150], float)
    mott = fnoise(n, 3.0, seed)
    pal = [(150, 120, 92), (120, 112, 104), (176, 150, 120), (98, 86, 76), (196, 178, 150),
           (140, 96, 70), (90, 92, 92), (210, 196, 172)]
    h, c = stamp_particles(n, 15000, 3.0, 8.0, pal, seed + 1, squash=(0.55, 0.95), flat=0.25)
    peb = h > 0.01
    sand = bandnoise(n, 180, 512, seed + 2)
    hgt = h * 0.55 + sand * 0.5
    sh = shade(hgt, 1.4)
    col = np.where(peb[..., None], c, matrix * (0.85 + 0.25 * sand[..., None]))
    col = col * (0.9 + 0.14 * mott[..., None])
    # sealer sheen: a tiny highlight boost on domes
    spec = np.clip(sh - 1.3, 0, 1) * 60 * peb
    out = col * (0.55 + 0.5 * sh[..., None]) + spec[..., None]
    save(out, name)


# -------------------------------------------------------------------- TURF
def turf(name, n=1024, seed=41, ss=2):
    N = n * ss
    rng = np.random.default_rng(seed)
    thatch_base = fnoise(N, 2.0, seed)
    bg = np.zeros((N, N, 3))
    bg[:] = np.array([58, 64, 34], float)
    bg *= (0.7 + 0.5 * thatch_base[..., None])
    img = Image.fromarray(bg.astype(np.uint8), "RGB")
    d = ImageDraw.Draw(img)

    def blade(x, y, ang, L, w, color):
        x2, y2 = x + np.cos(ang) * L, y + np.sin(ang) * L
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                if ox and not (x < L or x > N - L):
                    continue
                if oy and not (y < L or y > N - L):
                    continue
                d.line([(x + ox, y + oy), (x2 + ox, y2 + oy)], fill=color, width=w)
    # curly tan thatch
    for _ in range(int(N * N / 260)):
        x, y = rng.uniform(0, N, 2)
        c = tuple(int(v) for v in np.array([150, 132, 82]) * rng.uniform(0.6, 1.1))
        blade(x, y, rng.uniform(0, 6.28), rng.uniform(3, 7) * ss, max(1, ss), c)
    lay = fnoise(N, 2.6, seed + 2)  # grain direction varies across lawn
    greens = np.array([(86, 140, 52), (70, 122, 44), (104, 152, 60), (122, 164, 70), (60, 104, 40)], float)
    count = int(N * N / 34)
    xs = rng.uniform(0, N, count)
    ys = rng.uniform(0, N, count)
    order = np.argsort(rng.uniform(size=count))
    for i in order:
        x, y = xs[i], ys[i]
        base_ang = lay[int(y) % N, int(x) % N] * 6.28 * 1.2 - 2.0
        ang = base_ang + rng.normal(0, 0.9)
        L = rng.uniform(4, 13) * ss
        g = greens[rng.integers(len(greens))] * rng.uniform(0.8, 1.15)
        # lighter tip facing the light reads as a raised blade
        lit = 0.85 + 0.35 * max(0, np.cos(ang + 2.3))
        c = tuple(int(min(255, v * lit)) for v in g)
        blade(x, y, ang, L, max(2, int(rng.uniform(1.3, 2.4) * ss)), c)
    img = img.resize((n, n), Image.LANCZOS)
    a = np.asarray(img).astype(float)
    vary = fnoise(n, 3.0, seed + 3)
    a *= (0.88 + 0.2 * vary[..., None])
    save(a, name, q=78)


# ------------------------------------------------------------ GROUND LAYERS
def dg(name, n=1024, seed=51):
    pal = [(196, 150, 104), (176, 124, 84), (210, 172, 128), (150, 112, 86), (186, 158, 134),
           (220, 196, 160), (128, 98, 78), (164, 140, 120)]
    h, c = stamp_particles(n, 70000, 1.1, 3.2, pal, seed, angular=0.4, flat=0.2)
    dust = fnoise(n, 1.0, seed + 1)
    mott = fnoise(n, 3.0, seed + 2)
    g = h > 0.01
    hgt = h * 0.8 + dust * 0.3
    sh = shade(hgt, 1.2)
    fines = np.array([188, 146, 104], float) * (0.85 + 0.25 * dust[..., None])
    col = np.where(g[..., None], c, fines)
    col *= (0.9 + 0.16 * mott[..., None])
    save(col * (0.6 + 0.45 * sh[..., None]), name)


def dirt(name, n=1024, seed=61):
    mott = fnoise(n, 3.0, seed)
    m2 = fnoise(n, 2.0, seed + 1)
    fine = fnoise(n, 1.0, seed + 2)
    soil = np.array([168, 128, 92], float)
    caliche = np.array([214, 196, 168], float)
    cal = smoothstep(0.62, 0.8, fnoise(n, 3.2, seed + 3))[..., None] * 0.55
    col = soil * (0.82 + 0.3 * mott[..., None]) * (1 - cal) + caliche * cal
    # dry cracks: thin ridges of band noise
    rn = bandnoise(n, 6, 22, seed + 4)
    crack = 1 - smoothstep(0.0, 0.018, np.abs(rn - 0.5))
    crack *= smoothstep(0.35, 0.6, fnoise(n, 2.8, seed + 5)) * 0.0
    h, c = stamp_particles(n, 4200, 1.2, 5.0, [(150, 120, 96), (120, 104, 92), (180, 156, 128),
                                               (110, 86, 66)], seed + 6, angular=0.3)
    st = h > 0.01
    hgt = m2 * 4 + fine * 0.8 + h * 0.6 - crack * 2.5
    sh = shade(hgt, 1.4)
    col = np.where(st[..., None], c, col)
    col = col * (1 - 0.55 * crack[..., None])
    col *= (0.95 + 0.08 * fine[..., None])
    save(col * (0.62 + 0.42 * sh[..., None]), name)


def base_course(name, n=1024, seed=71):
    pal = [(150, 144, 134), (128, 122, 114), (170, 160, 144), (112, 106, 100), (184, 172, 152),
           (140, 126, 108), (96, 92, 88)]
    h, c = stamp_particles(n, 32000, 2.0, 6.5, pal, seed, angular=0.5, flat=0.35)
    fines = fnoise(n, 1.0, seed + 1)
    g = h > 0.01
    hgt = h * 0.7 + fines * 0.4
    sh = shade(hgt, 1.3)
    fc = np.array([154, 142, 124], float) * (0.75 + 0.3 * fines[..., None])
    col = np.where(g[..., None], c, fc * 0.8)
    save(col * (0.58 + 0.46 * sh[..., None]), name)


def sand(name, n=768, seed=81):
    g1 = bandnoise(n, 120, 384, seed)
    g2 = bandnoise(n, 60, 200, seed + 1)
    mott = fnoise(n, 3.0, seed + 2)
    col = np.array([214, 190, 150], float) * (0.86 + 0.18 * g1[..., None]) * (0.95 + 0.08 * mott[..., None])
    dark = (g2 > 0.8)[..., None]
    col = np.where(dark, col * 0.82, col)
    sh = shade(g1 * 1.2 + g2 * 0.6, 1.0)
    save(col * (0.75 + 0.3 * sh[..., None]), name)


if __name__ == "__main__":
    import sys
    only = set(sys.argv[1:])

    def want(k):
        return not only or k in only
    if want("trav"):
        travertine("travertine-french.webp", french_rects(96), 1152, seed=7)
        travertine("travertine-straight.webp", straight_rects(96, 1152), 1152, seed=9)
    if want("pav"):
        pavers("pavers-herringbone.webp", herringbone_rects(48, 1152), 1152, seed=11)
        pavers("pavers-runningbond.webp", runbond_rects(64, 1024), 1024, seed=13)
    if want("conc"):
        concrete_broom("concrete-broom.webp")
        concrete_aggregate("concrete-aggregate.webp")
    if want("turf"):
        turf("turf.webp")
    if want("ground"):
        dg("dg.webp")
        dirt("dirt.webp")
        base_course("base.webp")
        sand("sand.webp")
