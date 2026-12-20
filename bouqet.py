#!/usr/bin/env python3
"""bouqet.py -- the Miss You Flowers bouquet, generated in Python.

A faithful Python port of the bouquet generator in the live page
(``index.html``), which is itself a browser port of bouqet.py v2 by
Red Ivan Clay (github.com/snappytappyy/probable-waffle).

The page used to grow its bouquet at runtime from JavaScript. Carmel
asked for the bouquet to be built with Python and CSS instead, so this
script is now the source of the bouquet: it runs the same generation
(the same seed, 21, the same mulberry32 random stream, the same dome
placement, cone, collar, ribbon, bow, leaves, lavender and sparkles),
with the clarity fixes baked in, and writes the scene out as JSON.
The page loads that JSON and renders it -- the spin, the bloom, the
tap-to-pause and the HD/4K/8K detail button all still run in the
browser, and all styling stays in the page's CSS.

Clarity fixes baked in here (desktop-first, phones keep their own
approved values in the page):
  * BAKE_K = 1.5 -- denser than the HD level's 1.0, so the bouquet
    reads fuller and clearer on a PC screen.
  * TONE_LIFT = +0.12 -- every point's tone is lifted, so the
    characters come out denser ('@' and '%' instead of '.' and ':')
    and the colours come out brighter. The same lift is handed to
    the page for the flower bases (see "toneLift" in the output).
  * Lavender sprigs are kept short (elevation 46-58 degrees,
    tip radius 0.86-0.94 instead of 48-80 degrees / 0.95-1.07),
    so their tips stay inside the dome instead of rising above it
    as thin stray dotted streaks.
  * Flower shapes (flower_shape, baked as "shapes"): the retouch
    so each flower reads as itself at a glance -- roses with a
    dark heart and strong spiral arms, sunflowers with a solid
    dark centre disc and sharp yellow petal lobes, lilies as a
    clear six-point star with bright tips and a gold star centre.
    Daisies and sakura keep their original profiles. The page's
    renderer uses these baked shapes for the Python scene; its
    own SPEC/makeTables stay as the fallback when no baked data
    is present.
  * Phone flowers (phone_flowers, baked as "flowersPhone"): on a
    ~390px phone the grid is only 43 columns wide, and Carmel's
    phone screenshot showed the 11-head set still reading as one
    dense blob of symbols -- the heads packed into a dome blend
    into each other, so making them a little bigger again would
    not fix it. The phone set is now a different layout, not just
    bigger heads: 3 GIANT heads, each 25-29 cells wide on the
    43-column grid, spaced apart with clear dark gaps between
    them -- one big sunflower on top, two roses low left and
    right -- so each flower reads on its own and fills a large
    part of the screen. Five giant heads were tried first, but
    the real-render smoke test showed the two low corner heads
    buried in the stem and cone band and the two roses touching
    each other in the middle: a 43-by-26 grid cannot fit five
    heads this big with real dark gaps, so the set was cut to
    three. The heads face the camera (axes mostly +z) instead
    of pointing radially out of a dome, and their positions were
    checked against the page's real projection (see the geometry
    notes in phone_flowers) and against the actual raster crop,
    which is the judge -- the ellipse-gap metric was found to
    understate how much two heads overlap. The stems, leaves,
    cone and bow stay as baked in the shared points; desktop
    keeps all 27 flowers.

Usage:
  python3 bouqet.py                 -- bake the scene, write bouquet-data.json
  python3 bouqet.py --verify        -- build the plain scene (K=1, no
                                     clarity changes) and dump it as JSON
                                     for comparison against the JS engine
  python3 bouqet.py --out FILE      -- write the baked JSON to FILE
"""

import json
import math
import sys

# ---------------------------------------------------------------- constants
# Straight from the page (and from bouqet.py v2 before it).
CEN = [0.0, 0.14, 0.0]
DOME = 0.68
NECK = [0.0, -0.10, 0.0]
STEM_CUT = 0.24
Y0, Y1 = -0.30, 0.30
R0, R1 = 0.05, 0.44
KC = (R1 - R0) / (Y1 - Y0)
BY = -0.06
TWO_PI = 2.0 * math.pi
HEART_CH = "\u2665"  # ♥

ROSE, SUN, DAISY, SAKURA, LILY, TULIP, HYDRA = 0, 1, 2, 3, 4, 5, 6
RADIAL = [1.0, 0.99, 0.98, 1.0, 1.04, 1.10, 0.96]
LEAF_OFFS = [[-0.7, 0], [-0.3, -0.45], [-0.3, 0], [-0.3, 0.45],
             [0.1, -0.5], [0.1, 0], [0.1, 0.5], [0.5, 0]]

# Palette names, in a fixed order. The page's loader holds the same
# table (name -> the colour array it already defines), so a point only
# needs to carry the small palette id, not the whole colour list.
PALETTES = ["GREENS", "BLUE", "EUCALYPTUS", "LAVENDER",
            "PAPER_PINK", "PAPER_LAV", "PAPER_CREAM",
            "TISSUE", "TISSUE_LAV", "RIBBON",
            "HEART_PRINT", "TWINE", "CUT_END",
            "ROSE_RED", "ROSE_BLUSH", "ROSE_PEACH", "ROSE_LAV",
            "ROSE_CORAL", "SUN_PETAL", "LILY_PINK", "LILY_WHITE",
            "SAKURA_PAL", "DAISY_WHITE", "ASTER",
            "TULIP_RED", "TULIP_PINK", "TULIP_YELLOW", "TULIP_PURPLE"]
PAL_ID = {name: i for i, name in enumerate(PALETTES)}

# Clarity settings (see the module docstring).
BAKE_K = 1.5
TONE_LIFT = 0.12
LAV_EL_BASE, LAV_EL_SPAN = 46.0, 12.0   # was 48 + 32
LAV_R_MIN, LAV_R_MAX = 0.86, 0.94       # was 0.95 - 1.07
# Phone heads: the giant phone layout (see phone_flowers below).
# The radii are absolute -- the page applies no extra multiplier
# to the baked flowersPhone set. The sunflower is ~29 cells wide
# and each rose ~25 cells wide on a 43-column phone grid, with
# real dark gaps between them (checked on the actual raster crop,
# not just on the ellipse metric).

# ------------------------------------------------------------------- rng
# mulberry32, exactly as the page's makeRng(21). Every value is kept
# as an unsigned 32-bit bit pattern, which is all Math.imul and the
# bit operators ever look at.
_M32 = 0xFFFFFFFF


def _imul(a, b):
    return ((a & _M32) * (b & _M32)) & _M32


class Rng:
    def __init__(self, seed):
        self.a = seed & _M32

    def next(self):
        a = (self.a + 0x6D2B79F5) & _M32
        self.a = a
        t = _imul(a ^ (a >> 15), (1 | a) & _M32)
        t = (((t + _imul(t ^ (t >> 7), (61 | t) & _M32)) & _M32) ^ t) & _M32
        return ((t ^ (t >> 14)) & _M32) / 4294967296.0

    def random(self):
        return self.next()

    def uniform(self, lo, hi):
        return lo + (hi - lo) * self.next()

    def gauss(self):
        u = 0.0
        v = 0.0
        while u == 0.0:
            u = self.next()
        while v == 0.0:
            v = self.next()
        return math.sqrt(-2.0 * math.log(u)) * math.cos(TWO_PI * v)

    def choice(self, arr):
        return arr[int(self.next() * len(arr))]


# ---------------------------------------------------------------- helpers
def fmod1(x):
    return x - math.floor(x)


def clamp(x, lo, hi):
    return lo if x < lo else (hi if x > hi else x)


def norm(v):
    m = math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) or 1.0
    return [v[0] / m, v[1] / m, v[2] / m]


def cross(a, b):
    return [a[1] * b[2] - a[2] * b[1],
            a[2] * b[0] - a[0] * b[2],
            a[0] * b[1] - a[1] * b[0]]


def basis(axis):
    helper = [0, 1, 0] if abs(axis[1]) < 0.9 else [1, 0, 0]
    u = norm(cross(helper, axis))
    return [u, cross(axis, u)]


def vadd(p, d, k):
    return [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k]


def vdist(a, b):
    dx, dy, dz = a[0] - b[0], a[1] - b[1], a[2] - b[2]
    return math.sqrt(dx * dx + dy * dy + dz * dz)


def cone_r(y):
    return max(R0, R0 + KC * (y - Y0))


# ------------------------------------------------------------ the scene
# Flower-head shapes, retouched so each flower reads as itself at a
# glance (Carmel: "the flowers don't look like flowers"). The page
# rasterises each flower head at runtime from these tables -- the
# silhouette (reach), the petal shading (tone), the centre disc
# (cr + cpal), and the per-kind extras (rose swirl, sunflower solid
# centre, lily star centre). Daisy and sakura keep the profiles the
# page's makeTables always had; only rose, sunflower and lily change.
NTAB = 96


def flower_shape(kind):
    """The retouched shape of one flower kind, as baked data.

    Returns a dict the page's Flower constructor reads directly:
    reach/tone are 96-entry tables over the angle around the flower
    face, cr/base/slope/cup/petals/cpal are the old SPEC values,
    swirl is the rose spiral [turns, dark below, dark amount,
    light above, light amount, dark-centre radius, dark-centre
    amount] (rose only), and center is 'solid' for the sunflower's
    dark disc or 'star' for the lily's gold centre star."""
    reach, tone = [], []
    if kind == ROSE:
        cr, base, slope, cup, petals, cpal = 0.0, 0.50, 0.0, 0.45, 0, None
        for i in range(NTAB):
            ph = (i + 0.5) / NTAB * TWO_PI
            reach.append(0.88 + 0.12 * math.cos(5 * ph))
            tone.append(0.0)
        swirl = [3.5, 0.30, 0.42, 0.78, 0.24, 0.18, 0.30]
        center = None
    elif kind == SUN:
        cr, base, slope, cup, petals, cpal = 0.46, 0.50, 0.30, 0.10, 18, "SUN_CENTER"
        for i in range(NTAB):
            ph = (i + 0.5) / NTAB * TWO_PI
            c = abs(math.cos(9 * ph))
            reach.append(0.52 + 0.48 * c ** 1.6)
            tone.append(0.22 * (c - 0.5))
        swirl = None
        center = "solid"
    elif kind == DAISY:
        cr, base, slope, cup, petals, cpal = 0.30, 0.62, 0.15, 0.10, 13, "GOLD_CENTER"
        for i in range(NTAB):
            ph = (i + 0.5) / NTAB * TWO_PI
            c = abs(math.cos(13 * ph / 2))
            reach.append(0.34 + 0.66 * c ** 1.2)
            tone.append(0.14 * (c - 0.5))
        swirl = None
        center = None
    elif kind == SAKURA:
        cr, base, slope, cup, petals, cpal = 0.13, 0.56, 0.35, 0.05, 5, "SAKURA_CENTER"
        for i in range(NTAB):
            ph = (i + 0.5) / NTAB * TWO_PI
            pa = (ph * 5 / TWO_PI) % 1.0
            r = 0.64 + 0.36 * max(0.0, math.sin(math.pi * pa)) ** 0.6
            dn = abs(pa - 0.5)
            if dn < 0.07:
                r -= 0.18 * (1 - dn / 0.07)
            reach.append(r)
            tone.append(-0.20 * math.exp(-(((pa - 0.5) / 0.09) ** 2)))
        swirl = None
        center = None
    elif kind == LILY:
        cr, base, slope, cup, petals, cpal = 0.15, 0.50, 0.35, 0.10, 6, "LILY_CENTER"
        for i in range(NTAB):
            ph = (i + 0.5) / NTAB * TWO_PI
            c = abs(math.cos(3 * ph))
            reach.append(0.12 + 0.88 * c ** 2.6)
            tone.append(0.28 * c ** 2.0 - 0.12)
        swirl = None
        center = "star"
    else:
        raise ValueError("unknown flower kind %r" % (kind,))
    return {
        "reach": [round(v, 3) for v in reach],
        "tone": [round(v, 3) for v in tone],
        "cr": round(cr, 3), "base": round(base, 3),
        "slope": round(slope, 3), "cup": round(cup, 3),
        "petals": petals, "cpal": cpal,
        "swirl": swirl, "center": center,
    }


def build_scene(K, tone_lift=0.0,
                lav_el_base=48.0, lav_el_span=32.0,
                lav_r_min=0.95, lav_r_max=1.07):
    """Grow the bouquet. Same order, same draws as the page's buildScene."""
    rnd = Rng(21)

    def n1(n):
        return max(3, int(math.floor(n * K)))

    pts = []

    def P(x, y, z, nx, ny, nz, pal, tone=None, two=True, ov=None, zb=0.0):
        pts.append({
            "x": x, "y": y, "z": z,
            "nx": nx, "ny": ny, "nz": nz,
            "pal": PAL_ID[pal],
            "tone": (tone if tone is not None else 0.0) + tone_lift,
            "two": bool(two),
            "ov": ov,
            "zb": zb,
        })

    # The wish list: 8 roses, 2 sunflowers, 3 lilies, 5 sakura,
    # 5 daisies/asters, 4 tulips, 3 hydrangea.
    wish = []
    for p in ["ROSE_RED", "ROSE_BLUSH", "ROSE_PEACH", "ROSE_LAV",
              "ROSE_CORAL", "ROSE_BLUSH", "ROSE_RED", "ROSE_PEACH"]:
        wish.append([ROSE, p, 0.175])
    wish.append([SUN, "SUN_PETAL", 0.21])
    wish.append([SUN, "SUN_PETAL", 0.20])
    for p in ["LILY_PINK", "LILY_WHITE", "LILY_PINK"]:
        wish.append([LILY, p, 0.185])
    for _ in range(5):
        wish.append([SAKURA, "SAKURA_PAL", 0.135])
    for _ in range(4):
        wish.append([DAISY, "DAISY_WHITE", 0.125])
    wish.append([DAISY, "ASTER", 0.125])
    for p in ["TULIP_RED", "TULIP_PINK", "TULIP_YELLOW", "TULIP_PURPLE"]:
        wish.append([TULIP, p, 0.13])
    for _ in range(3):
        wish.append([HYDRA, "BLUE", 0.11])

    # Place the flowers on the dome, biggest first, no overlaps.
    order = sorted(range(len(wish)), key=lambda idx: -wish[idx][2])
    placed, slots = [], []
    shi = math.sin(86 * math.pi / 180)
    for idx in order:
        kind, pal, R = wish[idx]
        slo = math.sin((40 if kind == TULIP else 12) * math.pi / 180)
        factor, pos, d = 0.82, None, None
        for attempt in range(480):
            if attempt and attempt % 80 == 0:
                factor *= 0.92
            s = rnd.uniform(slo, shi)
            c = math.sqrt(1 - s * s)
            az = rnd.uniform(0, TWO_PI)
            d = [c * math.cos(az), s, c * math.sin(az)]
            pos = vadd(CEN, d, DOME * RADIAL[kind] * rnd.uniform(0.97, 1.04))
            ok = True
            for q in range(len(placed)):
                if vdist(pos, placed[q][0]) < factor * (R + placed[q][1]):
                    ok = False
                    break
            if ok:
                break
        placed.append([pos, R])
        slots.append([kind, pal, R, pos, d])
    slots.sort(key=lambda slot: slot[4][1])

    # Stems down to the neck, hydrangea clusters, flower objects.
    flowers = []
    for rank, slot in enumerate(slots):
        kind, pal, R, pos, d = slot
        axis = norm([d[0] + rnd.uniform(-0.18, 0.18),
                     d[1] + rnd.uniform(-0.08, 0.20),
                     d[2] + rnd.uniform(-0.18, 0.18)])
        base = vadd(pos, axis, -0.03)
        if base[1] > STEM_CUT:
            tcut = (base[1] - STEM_CUT) / (base[1] - NECK[1])
            ns = n1(22)
            for j in range(ns):
                tt = tcut * j / (ns - 1)
                P(base[0] + (NECK[0] - base[0]) * tt,
                  base[1] + (NECK[1] - base[1]) * tt,
                  base[2] + (NECK[2] - base[2]) * tt,
                  axis[0], 0, axis[2], "GREENS", -0.25, True, None, 0)
        if kind == HYDRA:
            nh = n1(70)
            for _ in range(nh):
                v = norm([rnd.gauss(), rnd.gauss(), rnd.gauss()])
                q = vadd(pos, v, R * rnd.uniform(0.78, 1.0))
                P(q[0], q[1], q[2], v[0], v[1], v[2], "BLUE",
                  rnd.uniform(-0.1, 0.12), False,
                  rnd.choice(["*", "o", "+", "*"]), 0)
            continue
        flowers.append({
            "kind": kind, "pal": PAL_ID[pal], "R": R,
            "pos": pos, "axis": axis,
            "seed": rnd.uniform(0, 6.28),
            "delay": 0.45 + rank * 0.085 + rnd.uniform(0, 0.12),
        })

    # Eucalyptus sprays with little leaves.
    def leaf(q, e, f, ln, wd, tone):
        n = norm(cross(e, f))
        for a, b in LEAF_OFFS:
            P(q[0] + e[0] * a * ln + f[0] * b * wd,
              q[1] + e[1] * a * ln + f[1] * b * wd,
              q[2] + e[2] * a * ln + f[2] * b * wd,
              n[0], n[1], n[2], "EUCALYPTUS",
              tone - 0.10 + 0.10 * a - 0.05 * abs(b), True, None, 0)

    for i in range(10):
        az2 = (i + rnd.uniform(0, 0.8)) / 10 * TWO_PI
        c2, s2 = math.cos(az2), math.sin(az2)
        dd = norm([c2, rnd.uniform(0.15, 0.7), s2])
        side = [-s2, 0, c2]
        bs = [0.30 * c2, 0.27, 0.30 * s2]
        Ls = rnd.uniform(0.42, 0.58)
        droop = rnd.uniform(0.10, 0.22)

        def sp(u, bs=bs, dd=dd, Ls=Ls, droop=droop):
            return [bs[0] + dd[0] * Ls * u,
                    bs[1] + dd[1] * Ls * u - droop * u * u,
                    bs[2] + dd[2] * Ls * u]

        nst = n1(12)
        for j in range(nst):
            p = sp(j / (nst - 1))
            P(p[0], p[1], p[2], c2, 0.3, s2, "EUCALYPTUS", -0.2, True, None, 0)
        for k in range(6):
            u = 0.28 + 0.12 * k
            pA = sp(u)
            pB = sp(min(1, u + 0.05))
            tang = norm([pB[0] - pA[0], pB[1] - pA[1], pB[2] - pA[2]])
            for sgn in (-1, 1):
                e = norm([tang[0] + side[0] * sgn * 0.9, tang[1],
                          tang[2] + side[2] * sgn * 0.9])
                f = norm(cross(e, [0, 1, 0]))
                if f[0] == 0 and f[1] == 0 and f[2] == 0:
                    f = basis(e)[0]
                leaf(vadd(pA, e, 0.03), e, f, 0.062 - 0.012 * k / 5, 0.034,
                     rnd.uniform(-0.08, 0.08))

    # Big leaves.
    for i in range(8):
        a3 = (i + 0.5) / 8 * TWO_PI + rnd.uniform(-0.1, 0.1)
        c3, s3 = math.cos(a3), math.sin(a3)
        base3 = [0.30 * c3, 0.27, 0.30 * s3]
        d3 = norm([c3, 0.30 + rnd.uniform(-0.1, 0.15), s3])
        side3 = [-s3, 0, c3]
        n3 = norm(cross(side3, d3))
        Ll = rnd.uniform(0.30, 0.40)
        W = 0.075
        nu, nv = n1(24), n1(9) | 1
        for ti in range(nu):
            tl = ti / (nu - 1)
            wid = W * math.sin(math.pi * math.pow(tl, 0.85)) * \
                (1 + 0.10 * math.sin(26 * tl))
            for wi in range(nv):
                w = wi / (nv - 1) * 2 - 1
                rib = 0.22 if wi == nv // 2 else 0.0
                P(base3[0] + d3[0] * Ll * tl + side3[0] * wid * w + n3[0] * 0.03 * w * w,
                  base3[1] + d3[1] * Ll * tl - 0.16 * tl * tl + n3[1] * 0.03 * w * w,
                  base3[2] + d3[2] * Ll * tl + side3[2] * wid * w + n3[2] * 0.03 * w * w,
                  n3[0], n3[1], n3[2], "GREENS",
                  rib - 0.28 - 0.15 * abs(w), True, None, 0)

    # Lavender sprigs. (Shortened here: see the module docstring. The
    # verify build uses the page's original reach.)
    for i in range(7):
        azL = i / 7 * TWO_PI + rnd.uniform(-0.3, 0.3)
        el = (lav_el_base + rnd.uniform(0, lav_el_span)) * math.pi / 180
        dL = [math.cos(el) * math.cos(azL), math.sin(el),
              math.cos(el) * math.sin(azL)]
        bu, bv = basis(dL)
        rEnd = rnd.uniform(lav_r_min, lav_r_max)
        nStem = n1(14)
        for j in range(nStem):
            qL = vadd(CEN, dL, 0.45 + (rEnd * 0.78 - 0.45) * j / (nStem - 1))
            P(qL[0], qL[1], qL[2], dL[0], 0, dL[2], "GREENS", -0.1, True, None, 0)
        nb = n1(16)
        for j in range(nb):
            rr = rEnd * 0.76 + (rEnd - rEnd * 0.76) * j / (nb - 1)
            for k in range(3):
                angK = k / 3 * TWO_PI + j * 1.7
                off = 0.013 * (1 - 0.5 * j / nb)
                q2 = vadd(vadd(vadd(CEN, dL, rr), bu, off * math.cos(angK)),
                          bv, off * math.sin(angK))
                P(q2[0], q2[1], q2[2], dL[0], dL[1], dL[2], "LAVENDER",
                  rnd.uniform(-0.1, 0.12), False, ";" if k else ":", 0.01)

    # The paper wrap cone.
    rings = n1(52)
    for i in range(rings):
        tw = i / (rings - 1)
        rw = R0 + (R1 - R0) * tw
        cnt = max(10, int(math.floor(170 * rw * K)))
        for j in range(cnt):
            ph = (j + rnd.random() * 0.9) / cnt * TWO_PI
            cw, sw = math.cos(ph), math.sin(ph)
            cuff = tw > 0.9
            rrw = rw * (1.0 + 0.05 * (0.3 + 0.7 * tw) *
                        math.sin(7 * ph + 1.3 * tw))
            if cuff:
                rrw *= 1.0 + 0.08 * (tw - 0.9) / 0.1
            yw = Y0 + (Y1 - Y0) * tw + 0.045 * \
                (abs(math.sin(5 * ph + 0.3)) - 0.55) * math.pow(tw, 4)
            dw = fmod1(ph - (0.7 + 2.1 * tw) + math.pi + TWO_PI) - math.pi
            toneW = 0.30 + 0.17 * math.cos(7 * ph + 1.3 * tw) - 0.14 * (1 - tw)
            if cuff:
                palW = "PAPER_CREAM"
                toneW += 0.10
            elif abs(dw) < 0.55:
                palW = "PAPER_LAV"
                if abs(abs(dw) - 0.55) < 0.05:
                    toneW += 0.30
            else:
                palW = "PAPER_PINK"
            nw = norm([cw, -KC, sw])
            P(rrw * cw, yw, rrw * sw, nw[0], nw[1], nw[2], palW, toneW,
              True, None, 0)

    # Little hearts printed on the wrap.
    for k in range(7):
        th2 = 0.14 + 0.11 * k
        rh = R0 + (R1 - R0) * th2
        cntH = max(5, int(math.floor(rh * 17 * K)))
        for j in range(cntH):
            phH = (j + 0.5 * (k % 2)) / cntH * TWO_PI
            dH = fmod1(phH - (0.7 + 2.1 * th2) + math.pi + TWO_PI) - math.pi
            if abs(dH) < 0.68:
                continue
            cH, sH = math.cos(phH), math.sin(phH)
            rrH = rh * (1.0 + 0.05 * (0.3 + 0.7 * th2) *
                        math.sin(7 * phH + 1.3 * th2)) * 1.012
            nH = norm([cH, -KC, sH])
            P(rrH * cH, Y0 + (Y1 - Y0) * th2, rrH * sH,
              nH[0], nH[1], nH[2], "HEART_PRINT", 0.30, False, HEART_CH, 0.03)

    # Tissue paper collars sticking out of the top.
    def collar(ya, yb, ra, rb, nrings, kCnt, pal, crink, rimAmp, phase):
        nr = n1(nrings)
        slope = (rb - ra) / (yb - ya)
        for ci in range(nr):
            tc = ci / (nr - 1)
            rc = ra + (rb - ra) * math.pow(tc, 0.8)
            cntC = max(10, int(math.floor(kCnt * rc * K)))
            for cj in range(cntC):
                phC = (cj + rnd.random()) / cntC * TWO_PI
                cC, sC = math.cos(phC), math.sin(phC)
                rrC = rc * (1.0 + crink * tc *
                            (math.sin(9 * phC + 3 * tc + phase) +
                             0.5 * math.sin(23 * phC + phase)))
                yC = ya + (yb - ya) * tc + rimAmp * math.pow(tc, 3) * \
                    (abs(math.sin(6.5 * phC + phase)) - 0.5)
                toneC = 0.18 + 0.22 * math.cos(9 * phC + 3 * tc + phase) + \
                    0.10 * math.sin(23 * phC) - 0.10 * (1 - tc)
                nC = norm([cC, -slope * 0.8, sC])
                P(rrC * cC, yC, rrC * sC, nC[0], nC[1], nC[2], pal, toneC,
                  True, None, 0)

    collar(0.24, 0.45, 0.34, 0.66, 18, 120, "TISSUE", 0.07, 0.07, 0.4)
    collar(0.24, 0.56, 0.32, 0.50, 14, 100, "TISSUE_LAV", 0.06, 0.06, 2.0)

    # Ribbon band around the cone.
    br = cone_r(BY) + 0.012
    nbBand = n1(110)
    for j in range(nbBand):
        phB = j / nbBand * TWO_PI
        cB, sB = math.cos(phB), math.sin(phB)
        for dy in (-0.016, -0.005, 0.005, 0.016):
            rrB = br + KC * dy
            P(rrB * cB, BY + dy, rrB * sB, cB, -0.1, sB, "RIBBON",
              0.28 + 0.12 * math.sin(3 * phB) + (0.12 if dy == 0.005 else 0),
              True, None, 0)

    # The bow: two loops and a knot, on the front of the cone.
    k0y = BY
    k0z = cone_r(BY) + 0.03
    e1 = [1, 0, 0]
    e2 = norm([0, 1, KC])
    nB = norm([0, -KC, 1])

    def bow_pt(xx, yy, h):
        return [xx * e1[0] + yy * e2[0] + nB[0] * h,
                k0y + xx * e1[1] + yy * e2[1] + nB[1] * h,
                k0z + xx * e1[2] + yy * e2[2] + nB[2] * h]

    BL, BW = 0.20, 0.075
    nuB, nvB = n1(24), n1(9)
    for sideS in (-1, 1):
        alpha = 0.42
        dx2 = sideS * math.cos(alpha)
        dy2 = math.sin(alpha)
        px2, py2 = -dy2, dx2
        for iu in range(nuB):
            uu = 0.06 + 0.94 * iu / (nuB - 1)
            wv = BW * math.pow(max(0, math.sin(math.pi * math.pow(uu, 0.8))), 0.8) * \
                min(1, 0.35 + uu * 1.2)
            for iv in range(nvB):
                vv = iv / (nvB - 1) * 2 - 1
                xx = dx2 * BL * uu + px2 * wv * vv
                yy = dy2 * BL * uu + py2 * wv * vv
                toneB = 0.26 - 0.34 * (1 - abs(vv)) * math.sin(math.pi * uu) + \
                    (0.10 if abs(vv) > 0.8 else 0)
                pb = bow_pt(xx, yy, 0.010)
                P(pb[0], pb[1], pb[2], nB[0], nB[1], nB[2], "RIBBON",
                  toneB, True, None, 0.01)
    for i in range(6):
        for j in range(6):
            pk = bow_pt((i / 5 * 2 - 1) * 0.030, (j / 5 * 2 - 1) * 0.026, 0.020)
            P(pk[0], pk[1], pk[2], nB[0], nB[1], nB[2], "RIBBON",
              0.40 - 0.08 * j / 5, True, None, 0.02)

    # Cut stem ends fanning out below the wrap, and the twine rings.
    for i in range(9):
        aS = i / 9 * TWO_PI + rnd.uniform(-0.2, 0.2)
        caS, saS = math.cos(aS), math.sin(aS)
        spread = rnd.uniform(0.02, 0.07)
        ey = -0.56 - rnd.uniform(0, 0.03)
        nsS = n1(26)
        for j in range(nsS):
            tS = j / (nsS - 1)
            rad = 0.02 + (spread - 0.02) * tS
            P(rad * caS, (Y0 + 0.04) + (ey - Y0 - 0.04) * tS, rad * saS,
              caS, 0, saS, "GREENS", 0.0, True, None, 0)
        P(spread * caS, ey, spread * saS, caS, -1, saS, "CUT_END",
          0.2, True, "o", 0.01)
    for yy in (-0.43, -0.445):
        for j in range(24):
            phT = j / 24 * TWO_PI
            P(0.055 * math.cos(phT), yy, 0.055 * math.sin(phT),
              math.cos(phT), 0, math.sin(phT), "TWINE", 0.25, True, None, 0.02)

    # Baby's breath, sparkles, fireflies, stars.
    babies = []
    nBab = n1(130)
    for _ in range(nBab):
        aB = rnd.random() * TWO_PI
        elB = rnd.uniform(0.15, 1.45)
        rrBab = rnd.uniform(0.62, 0.88)
        babies.append([rrBab * math.cos(aB) * math.cos(elB),
                       CEN[1] + rrBab * math.sin(elB),
                       rrBab * math.sin(aB) * math.cos(elB),
                       rnd.uniform(0, 6.28)])
    sparkles = []
    for _ in range(40):
        aSp = rnd.random() * TWO_PI
        rrSp = rnd.uniform(0.80, 1.05)
        sparkles.append([rrSp * math.cos(aSp), rnd.uniform(-0.3, 1.0),
                         rrSp * math.sin(aSp),
                         rnd.uniform(0, 6.28), rnd.uniform(1.5, 4.0)])
    flies = []
    for _ in range(12):
        flies.append([rnd.uniform(0.85, 1.15), rnd.uniform(-0.2, 0.9),
                      rnd.uniform(0.6, 1.15) * rnd.choice([-1, 1]),
                      rnd.uniform(0, 6.28)])
    stars = []
    for _ in range(70):
        stars.append([rnd.random(), rnd.random(),
                      rnd.uniform(0, 6.28), rnd.uniform(0.6, 2.2)])

    return {"pts": pts, "flowers": flowers, "babies": babies,
            "sparkles": sparkles, "flies": flies, "stars": stars, "K": K}


def phone_flowers(flowers):
    """The phone flower set: 3 GIANT heads in a loose arrangement,
    for narrow screens. This replaces the old 11-head dome set:
    Carmel's phone screenshot showed the 11 heads still reading
    as one dense blob of symbols, so a different layout was
    needed, not just bigger heads in the same dome.

    Layout (scene units; the phone grid is 43 columns wide, 26
    rows tall, and a head's width in cells is about 54 * R):
      SUN    ( 0.00, 0.85, 0.32) R 0.54  ~29 cells wide
      ROSE L (-0.62,-0.10, 0.28) R 0.52  ~25 cells wide
      ROSE R ( 0.62,-0.10, 0.28) R 0.52  ~25 cells wide
    One big sunflower on top, two roses low left and right, with
    the bow and the middle of the wrap cone showing in the gap
    between the roses. The heads face the camera (axes mostly
    +z) instead of pointing radially out of a dome, so each face
    reads fully. A 5-head version (a lily and a sakura low in the
    corners) was tried first: the real-render smoke test showed
    the two low heads buried in the stem and cone band and the
    roses touching each other in the middle, so the set was cut
    to three -- a 43-by-26 grid cannot fit five heads this big
    with real dark gaps. The positions were checked against the
    page's real projection (43 cols, scale 11.71, tilt 0.30,
    sway +/-0.65 rad) and against the actual raster crop: at
    rest the sunflower's bottom tip sits in the middle gap
    between the roses with a few dark columns on either side,
    and the roses leave a ~5-column dark gap between their
    inner edges; at the sway extremes the heads swing but do
    not merge. The stems, leaves, cone and bow are the shared
    baked points, unchanged; desktop is untouched: it uses the
    full 27-flower list.

    The `flowers` argument is ignored now -- the giant heads do
    not sit on the dome positions, so keeping the old signature
    would be a lie. Delays are re-spaced by height rank so the
    smaller set still blooms bottom-to-top without a pause."""
    giant = [
        # kind, palette, R, pos, seed
        (SUN, "SUN_PETAL", 0.54, [0.00, 0.85, 0.32], 0.5),
        (ROSE, "ROSE_RED", 0.52, [-0.62, -0.10, 0.28], 1.7),
        (ROSE, "ROSE_BLUSH", 0.52, [0.62, -0.10, 0.28], 2.9),
    ]
    out = []
    for rank, (kind, pal, R, pos, seed) in enumerate(
            sorted(giant, key=lambda g: g[3][1])):
        # Face the camera, tilted slightly outward so the bouquet
        # keeps a little depth instead of looking pasted flat.
        ax = norm([pos[0] * 0.25, (pos[1] - 0.14) * 0.2, 1.0])
        out.append({
            "kind": kind, "pal": PAL_ID[pal], "R": R,
            "pos": pos, "axis": ax,
            "seed": seed,
            "delay": 0.45 + rank * 0.085 + (seed % 0.12),
        })
    return out


# ------------------------------------------------------------- output
def pack_pts(flat):
    """Pack the flat integer point array (stride 11) into a short
    base64 string, so the page file stays small and opens fast.

    Column-wise delta encoding: for each of the 11 columns, the
    first value is stored as a signed 16-bit big-endian integer,
    then each following value is stored as its delta from the
    previous value in the same column. Deltas in [-127, 127] take
    one byte (delta + 128, so byte 0 never occurs); larger deltas
    take a 0 byte followed by a signed 16-bit big-endian delta.
    Consecutive points sit on the same surface patch, so ~97% of
    deltas fit in one byte. The 11 column streams are concatenated
    in column order and base64-encoded. See unpack_pts (the exact
    inverse) and the page's decodePts, which must match this."""
    n = len(flat) // 11
    out = bytearray()
    for c in range(11):
        col = flat[c::11]
        prev = col[0]
        out += int(prev).to_bytes(2, "big", signed=True)
        for v in col[1:]:
            d = int(v) - int(prev)
            prev = v
            if -127 <= d <= 127:
                out.append(d + 128)
            else:
                out.append(0)
                out += int(d).to_bytes(2, "big", signed=True)
    import base64
    return base64.b64encode(bytes(out)).decode("ascii"), n


def unpack_pts(b64, n):
    """Exact inverse of pack_pts, for verification. Returns the flat
    integer array."""
    import base64
    raw = base64.b64decode(b64)
    flat = [0] * (n * 11)
    pos = 0
    for c in range(11):
        prev = int.from_bytes(raw[pos:pos + 2], "big", signed=True)
        pos += 2
        flat[c] = prev
        for p in range(1, n):
            b = raw[pos]
            pos += 1
            if b == 0:
                d = int.from_bytes(raw[pos:pos + 2], "big", signed=True)
                pos += 2
            else:
                d = b - 128
            prev = prev + d
            flat[p * 11 + c] = prev
    return flat


def to_compact(scene, tone_lift):
    """Pack the scene the way the page's loader reads it: points as
    one flat array of integers (x1000), stride 11."""
    flat = []
    for pt in scene["pts"]:
        flat.extend([
            int(round(pt["x"] * 1000)), int(round(pt["y"] * 1000)),
            int(round(pt["z"] * 1000)),
            int(round(pt["nx"] * 1000)), int(round(pt["ny"] * 1000)),
            int(round(pt["nz"] * 1000)),
            pt["pal"], int(round(pt["tone"] * 1000)),
            1 if pt["two"] else 0,
            ord(pt["ov"]) if pt["ov"] else 0,
            int(round(pt["zb"] * 1000)),
        ])
    packed, n = pack_pts(flat)
    flowers = [[f["kind"], f["pal"], round(f["R"], 4),
                [round(v, 4) for v in f["pos"]],
                [round(v, 4) for v in f["axis"]],
                round(f["seed"], 4), round(f["delay"], 4)]
               for f in scene["flowers"]]
    phone = [[f["kind"], f["pal"], round(f["R"], 4),
              [round(v, 4) for v in f["pos"]],
              [round(v, 4) for v in f["axis"]],
              round(f["seed"], 4), round(f["delay"], 4)]
             for f in phone_flowers(scene["flowers"])]
    return {
        "k": scene["K"],
        "toneLift": tone_lift,
        "palettes": PALETTES,
        "pts": packed,
        "ptsFmt": "d8",
        "n": n,
        "flowers": flowers,
        "flowersPhone": phone,
        "shapes": [flower_shape(k) for k in range(5)],
        "babies": [[round(v, 4) for v in b] for b in scene["babies"]],
        "sparkles": [[round(v, 4) for v in s] for s in scene["sparkles"]],
        "flies": [[round(v, 4) for v in f] for f in scene["flies"]],
        "stars": [[round(v, 4) for v in s] for s in scene["stars"]],
    }


def to_full(scene):
    """Full-precision dump, for verification against the JS engine."""
    return {
        "pts": [{**pt, "pal": PALETTES[pt["pal"]]} for pt in scene["pts"]],
        "flowers": [{**f, "pal": PALETTES[f["pal"]]} for f in scene["flowers"]],
        "babies": scene["babies"], "sparkles": scene["sparkles"],
        "flies": scene["flies"], "stars": scene["stars"],
    }


def main(argv):
    verify = "--verify" in argv
    out = "bouquet-data.json"
    if "--out" in argv:
        out = argv[argv.index("--out") + 1]
    if verify:
        scene = build_scene(1.0, tone_lift=0.0,
                            lav_el_base=48.0, lav_el_span=32.0,
                            lav_r_min=0.95, lav_r_max=1.07)
        with open(out, "w", encoding="utf-8") as fh:
            json.dump(to_full(scene), fh)
        print("verify scene: pts=%d flowers=%d" %
              (len(scene["pts"]), len(scene["flowers"])))
    else:
        scene = build_scene(BAKE_K, tone_lift=TONE_LIFT,
                            lav_el_base=LAV_EL_BASE, lav_el_span=LAV_EL_SPAN,
                            lav_r_min=LAV_R_MIN, lav_r_max=LAV_R_MAX)
        data = to_compact(scene, TONE_LIFT)
        with open(out, "w", encoding="utf-8") as fh:
            json.dump(data, fh, separators=(",", ":"))
        import os
        print("baked scene: K=%s pts=%d flowers=%d phoneFlowers=%d bytes=%d -> %s" %
              (BAKE_K, len(scene["pts"]), len(scene["flowers"]),
               len(phone_flowers(scene["flowers"])),
               os.path.getsize(out), out))


if __name__ == "__main__":
    main(sys.argv[1:])
