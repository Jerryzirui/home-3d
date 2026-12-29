"""Everyday things that were missing (#708, #920), each in the pack where its kind lives.

    python tools/gen_items27.py

Our own designs at true sizes. Only the files of these items are written; the packs' other items stay as they are:

* `amluto.decor`: oval, arched and chain-hung wall mirrors, a mantel clock, a door wreath for the whole year, and
  tablecloths that hang down over the table's edge (their colour is a row of the item panel).
* `amluto.household`: suitcases, a cardboard box and a stack of moving boxes, a coat stand with coats.
* `amluto.kitchen-bath`: an inset sink with its drainer and tap, to lay on a worktop.
* `amluto.living`: oval dining and coffee tables, a wooden saddle stool.
* `amluto.office`: a saddle stool on castors, a cash register.
* `amluto.outdoor`: a garden arch with climbing roses, a cold frame, and the small rattan table's top as real glass.
"""

from __future__ import annotations

import math

from gen_festive import FI, arc_band, bar
from pack_builder import Item, add_items

TAU = 2 * math.pi
WOOD_DARK, WOOD_MID = "#6b4326", "#7d5132"
BRASS = "#c2a05a"
STEEL, STEEL_DARK = "#c4c8cd", "#8d959c"
INK = "#232326"
MIRROR, GLINT = "#8fa8b4", "#d3e4ec"
CARD, CARD_TOP, CARD_EDGE, TAPE = "#c49a6c", "#cfa87c", "#a67f54", "#e3cfa2"


class G(FI):
    """An item with a few more helpers; a part never leaves its box, the box grows (FI.fit)."""

    def turned(
        self, shape: str, a: float, r: float, along: float, w: float, d: float, y: float, h: float, color: str, **kw
    ) -> None:
        """A part that looks outwards from the item's middle at the angle `a` (radians, 0 = +x, a quarter turn = the
        front): `r` out, `along` to its side, `w` wide across that direction."""
        x, z = r * math.cos(a) - along * math.sin(a), r * math.sin(a) + along * math.cos(a)
        self.p(shape, x, z, w, d, y, h, color, rot=round(math.degrees(a) - 90, 2), **kw)

    def slat(
        self,
        a: tuple[float, float, float],
        b: tuple[float, float, float],
        t: float,
        color: str,
        t2: float | None = None,
        **kw,
    ) -> None:
        """A straight round-the-corner bar between two points (x, y, z), `t` thick at `a` and `t2` at `b`."""
        t2 = t if t2 is None else t2
        if a[1] > b[1]:
            a, b, t, t2 = b, a, t2, t
        self.p("loft", a[0], a[2], t, t, a[1], b[1] - a[1], color, tx=b[0], tz=b[2], tw=t2, td=t2, **kw)

    def plate(self, pts: list[tuple[float, float]], y: float, h: float, color: str, **kw) -> None:
        """A flat plate of an outline (x, z), lying at `y`."""
        xs, zs = [p[0] for p in pts], [p[1] for p in pts]
        cx, cz, w, d = (min(xs) + max(xs)) / 2, (min(zs) + max(zs)) / 2, max(xs) - min(xs), max(zs) - min(zs)
        self.p(
            "poly",
            cx,
            cz,
            w,
            d,
            y,
            h,
            color,
            axis="y",
            pts=[[round((x - cx) / w, 4), round((z - cz) / d, 4)] for x, z in pts],
            **kw,
        )

    def done(
        self, rooms: list[str], tags: list[str], family: str | None = None, variant: str | None = None, **extra
    ) -> "G":
        assert len(tags) <= 12 and all(len(t) <= 30 for t in tags), self.id
        self.meta = {"room": rooms, "tags": tags}
        if family:
            self.meta["family"] = family
            self.meta["variant"] = {"en": variant or ""}
        self.meta.update(extra)
        return self


def oval(rx: float, ry: float, cx: float = 0.0, cy: float = 0.0, n: int = 24) -> list[tuple[float, float]]:
    return [(cx + rx * math.cos(TAU * (i + 0.5) / n), cy + ry * math.sin(TAU * (i + 0.5) / n)) for i in range(n)]


# ------------------------------------------------------------------------------------------------ decor
def half_ring(outer, inner, side: int, cy: float, n: int = 11) -> list[tuple[float, float]]:
    """One half (side -1 left, 1 right) of an oval frame, from its bottom to its top and back along the inside."""
    ang = [math.radians(-90 + 180 * i / n) for i in range(n + 1)]
    out = [(side * outer[0] * math.cos(a), cy + outer[1] * math.sin(a)) for a in ang]
    back = [(side * inner[0] * math.cos(a), cy + inner[1] * math.sin(a)) for a in reversed(ang)]
    return out + back


def glints(it: G, cx: float, cy: float, s: float, z: float) -> None:
    """Two slanted light streaks: they say "mirror" in every style."""
    for dx, t in ((-0.16, 0.13), (0.1, 0.05)):
        x0 = cx + dx * s
        it.poly(
            [
                (x0 - 0.2 * s, cy - 0.32 * s),
                (x0 - (0.2 - t) * s, cy - 0.32 * s),
                (x0 + (0.2 + t) * s, cy + 0.32 * s),
                (x0 + 0.2 * s, cy + 0.32 * s),
            ],
            z,
            0.002,
            GLINT,
        )


def mirror_oval() -> G:
    W, H, f = 0.5, 0.75, 0.024
    it = G("mirror_oval_50x75", "Oval wall mirror", (W, 0.03, H))
    it.poly(oval(W / 2 - 0.008, H / 2 - 0.008, 0, H / 2), -0.006, 0.018, MIRROR)
    for s in (-1, 1):
        it.poly(half_ring((W / 2, H / 2), (W / 2 - f, H / 2 - f), s, H / 2), 0, 0.03, BRASS, finish="metal")
    glints(it, 0, H / 2, 0.42, 0.0045)
    it.symbol = [{"shape": "line", "x1": -0.5, "z1": 0, "x2": 0.5, "z2": 0}]
    return it.done(
        ["hall", "living", "bedroom", "bath", "dining"],
        ["mirror", "oval mirror", "wall mirror", "brass", "gold frame", "hallway mirror"],
        mount="wall",
        wall_y=1.15,
        role_names={"metal": "frame"},
    )


def mirror_arched() -> G:
    W, H, f = 0.6, 0.9, 0.022
    it = G("mirror_arched_60x90", "Arched wall mirror", (W, 0.03, H))
    r, spring = W / 2, H - W / 2

    def arch(rad: float, low: float, n: int, side: int) -> list[tuple[float, float]]:
        return [(0, low), (side * rad, low)] + [
            (side * rad * math.cos(math.radians(90 * i / n)), spring + rad * math.sin(math.radians(90 * i / n)))
            for i in range(n + 1)
        ]

    n = 9
    full = [(-(r - 0.008), 0.008), (r - 0.008, 0.008)] + [
        (
            (r - 0.008) * math.cos(math.radians(180 * i / 20)),
            spring + (r - 0.008) * math.sin(math.radians(180 * i / 20)),
        )
        for i in range(21)
    ]
    it.poly(full, -0.006, 0.018, MIRROR)
    for s in (-1, 1):
        it.poly(arch(r, 0, n, s) + arch(r - f, f, n, s)[::-1], 0, 0.03, INK, finish="metal")
    glints(it, 0, H / 2 + 0.02, 0.5, 0.0045)
    # a window mirror's slim bars would hide the glass: the plain arch is the common one
    it.symbol = [{"shape": "line", "x1": -0.5, "z1": 0, "x2": 0.5, "z2": 0}]
    return it.done(
        ["hall", "living", "bedroom", "bath", "dining"],
        ["mirror", "arched mirror", "arch mirror", "wall mirror", "black frame", "overmantel mirror"],
        mount="wall",
        wall_y=1.1,
        role_names={"metal": "frame"},
    )


def mirror_chain() -> G:
    D, f = 0.56, 0.024
    H = 0.86
    it = G("mirror_round_chain_56", "Round mirror on a chain", (D, 0.045, H))
    cy, R = D / 2, D / 2
    it.poly(oval(R - 0.008, R - 0.008, 0, cy), -0.012, 0.018, MIRROR)
    for s in (-1, 1):
        it.poly(half_ring((R, R), (R - f, R - f), s, cy), -0.006, 0.03, BRASS, finish="metal")
    glints(it, 0, cy, 0.42, -0.0015)
    # the hook on the wall and the chain: links by turns flat to the wall and on edge
    top = H - 0.03
    it.cyl(0, -0.002, 0.034, 0.04, top - 0.012, 0.034, BRASS, axis="z", finish="metal")
    it.p("sphere", 0, 0.018, 0.03, 0.02, top - 0.01, 0.03, BRASS, finish="metal")
    for s in (-1, 1):
        a = math.radians(52)
        x1, y1 = s * (R - 0.01) * math.cos(a), cy + (R - 0.01) * math.sin(a)
        it.cyl(x1, 0, 0.03, 0.03, y1 - 0.012, 0.03, BRASS, axis="z", finish="metal")
        n = 9
        for k in range(n):
            t0, t1 = (k - 0.12) / n, (k + 1.12) / n
            p, q = [(x1 * (1 - t), y1 + 0.004 + (top - y1) * t) for t in (max(0, t0), min(1, t1))]
            it.poly(bar(*p, *q, 0.015 if k % 2 else 0.006), 0.004, 0.005 if k % 2 else 0.013, BRASS, finish="metal")
    it.symbol = [{"shape": "line", "x1": -0.5, "z1": 0, "x2": 0.5, "z2": 0}]
    return it.done(
        ["hall", "living", "bedroom", "bath", "dining"],
        ["mirror", "chain mirror", "hanging mirror", "wall mirror", "round mirror", "brass", "vintage"],
        mount="wall",
        wall_y=1.2,
        role_names={"metal": "frame"},
    )


def mantel_clock() -> G:
    W, D, H = 0.42, 0.12, 0.23
    it = G("mantel_clock", "Mantel clock", (W, D, H))
    for sx in (-1, 1):
        for sz in (-1, 1):
            it.cyl(sx * 0.18, sz * 0.04, 0.022, 0.022, 0, 0.012, BRASS, fix="wdh")
    it.p("rbox", 0, 0, W, D, 0.01, 0.024, WOOD_DARK, round=0.3, finish="wood")
    # the tambour: a round case with shoulders that run out to both sides
    right = [(0.195, 0.034), (0.193, 0.052), (0.165, 0.062), (0.135, 0.078), (0.112, 0.105)]
    dome = [(0.1 * math.cos(math.radians(a)), 0.13 + 0.1 * math.sin(math.radians(a))) for a in (8, 26, 45, 63, 81)]
    half = right + dome
    it.poly(half + [(-x, y) for x, y in reversed(half)], -0.002, 0.088, WOOD_MID, finish="wood")
    cy = 0.13
    z = 0.042
    it.poly(oval(0.084, 0.084, 0, cy), z + 0.004, 0.01, BRASS, finish="metal")
    it.poly(oval(0.073, 0.073, 0, cy), z + 0.0105, 0.004, "#f7f1e0")
    for k in range(12):
        a = TAU * k / 12
        r0 = 0.055 if k % 3 == 0 else 0.06
        it.poly(
            bar(
                r0 * math.cos(a),
                cy + r0 * math.sin(a),
                0.067 * math.cos(a),
                cy + 0.067 * math.sin(a),
                0.006 if k % 3 == 0 else 0.003,
            ),
            z + 0.0132,
            0.002,
            INK,
        )
    # ten past ten
    for deg, ln, t in ((150 - 5, 0.036, 0.0065), (30, 0.054, 0.0045)):
        a = math.radians(deg)
        it.poly(
            bar(-0.008 * math.cos(a), cy - 0.008 * math.sin(a), ln * math.cos(a), cy + ln * math.sin(a), t),
            z + 0.0145,
            0.002,
            INK,
        )
    it.cyl(0, z + 0.0155, 0.011, 0.004, cy - 0.0055, 0.011, BRASS, axis="z")
    it.rect_symbol()
    return it.done(
        ["living", "dining", "study", "hall", "bedroom"],
        [
            "clock",
            "mantel clock",
            "mantle clock",
            "mantelpiece clock",
            "fireplace clock",
            "table clock",
            "napoleon clock",
            "wooden clock",
            "shelf clock",
        ],
        mount="surface",
        role_names={"wood": "case", "metal": "details"},
    )


def door_wreath() -> G:
    it = G("door_wreath_olive", "Door wreath, olive leaves and roses", (0.48, 0.09, 0.5))
    cy, R = 0.26, 0.17
    it.poly(arc_band(0, cy, R + 0.012, R - 0.012, 0, 180, 11), -0.022, 0.026, "#7a5a3a")
    it.poly(arc_band(0, cy, R + 0.012, R - 0.012, 180, 360, 11), -0.022, 0.026, "#7a5a3a")
    greens = ["#6f8a5a", "#86a072", "#5b7a4c", "#9db38a"]

    def leaf(a: float, r: float, ln: float, wide: float, lean: float, z: float, col: str) -> None:
        # a pointed leaf from the ring, along it and a little outwards or inwards
        x, y = r * math.cos(a), cy + r * math.sin(a)
        dx, dy = math.cos(a + math.pi / 2 + lean), math.sin(a + math.pi / 2 + lean)
        at = lambda u, v: (x + dx * ln * u - dy * wide * v, y + dy * ln * u + dx * wide * v)  # noqa: E731
        it.poly(
            [at(0, 0), at(0.3, 0.42), at(0.62, 0.42), at(1, 0), at(0.62, -0.42), at(0.3, -0.42)],
            z,
            0.006,
            col,
            finish="plant",
        )

    for k in range(18):
        a = TAU * k / 18
        leaf(a, R + 0.004, 0.105, 0.044, -0.62, -0.012, greens[k % 4])
        leaf(a + 0.17, R - 0.004, 0.09, 0.04, 0.6, -0.004 + 0.006 * (k % 2), greens[(k + 1) % 4])
    # three roses low on the left and small white berries
    for a, s, c in ((205, 0.07, "#e9c9bf"), (232, 0.082, "#f3e6da"), (258, 0.066, "#dba99f")):
        x, y = R * math.cos(math.radians(a)), cy + R * math.sin(math.radians(a))
        it.p("sphere", x, 0.012, s, 0.05, y - s / 2, s, c, finish="accent")
        it.p(
            "sphere",
            x + 0.004,
            0.03,
            s * 0.55,
            0.03,
            y - s * 0.26,
            s * 0.55,
            "#c98f86" if c != "#f3e6da" else "#e2cdbb",
        )
    for a in (180, 283, 300, 40, 75, 118, 150, 330):
        x, y = (R + 0.006) * math.cos(math.radians(a)), cy + (R + 0.006) * math.sin(math.radians(a))
        it.p("sphere", x, 0.004, 0.024, 0.044, y - 0.012, 0.024, "#f4f1e8")
    return it.done(
        ["porch", "hall"],
        [
            "door wreath",
            "wreath",
            "front door",
            "eucalyptus",
            "spring",
            "summer",
            "flowers",
            "all year",
            "wall decoration",
        ],
        mount="wall",
        wall_y=1.4,
        role_names={"plant": "plant", "accent": "second"},
    )


CLOTH, CLOTH_FOLD = "fabric", "fabric"
CLOTH_META = {"surface": True, "colors": {"fabric": "#d8ccb6"}, "role_names": {"fabric": "fabric"}}


def cloth_round() -> G:
    top, drop, Rt = 0.763, 0.27, 0.615
    it = G("tablecloth_round_hanging_120", "Round tablecloth, hanging down", (1.36, 1.36, top))
    y0 = top - drop
    it.lathe(
        0,
        0,
        1.31,
        1.31,
        y0 + 0.02,
        drop - 0.02,
        CLOTH,
        [
            [0.975, 0],
            [1, 0],
            [0.965, 0.55],
            [0.95, 0.93],
            [0.935, 1],
            [0, 1],
            [0, 0.965],
            [0.92, 0.965],
            [0.945, 0.5],
            [0.975, 0],
        ],
    )
    n = 24
    for k in range(n):
        a = TAU * (k + 0.5) / n
        big = k % 2 == 0
        w = 0.125 if big else 0.1
        it.turned(
            "loft",
            a,
            Rt + 0.012,
            0,
            w,
            0.075 if big else 0.055,
            y0 + (0 if big else 0.012),
            drop - (0.02 if big else 0.05),
            CLOTH,
            tw=0.03,
            td=0.012,
        )
    it.circle_symbol(0.5)
    return it.done(
        ["dining", "kitchen", "living", "garden", "conservatory"],
        [
            "tablecloth",
            "hanging tablecloth",
            "draped tablecloth",
            "table linen",
            "table cover",
            "cloth",
            "linen",
            "party",
        ],
        "tablecloth_hanging",
        "Round, for a 120 cm table",
        **CLOTH_META,
    )


def cloth_rect() -> G:
    top, drop, W, D = 0.763, 0.25, 1.62, 0.92
    it = G("tablecloth_rect_hanging_160", "Tablecloth, hanging down", (W + 0.12, D + 0.12, top))
    y0 = top - drop
    it.box(0, 0, W, D, top - 0.009, 0.009, CLOTH, fix="h")
    t, out = 0.012, 0.022
    for s in (-1, 1):
        it.p(
            "loft",
            0,
            s * (D / 2 + out - t / 2),
            W + 0.02,
            t,
            y0,
            drop - 0.002,
            CLOTH,
            tz=s * (D / 2 - t / 2),
            tw=W,
            td=t,
        )
        it.p(
            "loft",
            s * (W / 2 + out - t / 2),
            0,
            t,
            D + 0.02,
            y0,
            drop - 0.002,
            CLOTH,
            tx=s * (W / 2 - t / 2),
            tw=t,
            td=D,
        )
        # soft folds along the sides
        for k in range(7):
            x = (k - 3) * W / 7.6
            it.p(
                "loft",
                x,
                s * (D / 2 + out),
                0.11,
                0.04,
                y0,
                drop - 0.03,
                CLOTH,
                tx=x,
                tz=s * (D / 2 - 0.004),
                tw=0.03,
                td=0.012,
            )
        for k in range(4):
            z = (k - 1.5) * D / 4.6
            it.p(
                "loft",
                s * (W / 2 + out),
                z,
                0.04,
                0.11,
                y0,
                drop - 0.03,
                CLOTH,
                tx=s * (W / 2 - 0.004),
                tz=z,
                tw=0.012,
                td=0.03,
            )
        # the corners hang lower, in one deep fold
        for sz in (-1, 1):
            it.p(
                "loft",
                s * (W / 2 + 0.012),
                sz * (D / 2 + 0.012),
                0.065,
                0.065,
                y0 - 0.07,
                drop + 0.066,
                CLOTH,
                tx=s * (W / 2 - 0.008),
                tz=sz * (D / 2 - 0.008),
                tw=0.014,
                td=0.014,
                rot=45,
            )
    it.rect_symbol(False)
    return it.done(
        ["dining", "kitchen", "living", "garden", "conservatory"],
        [
            "tablecloth",
            "hanging tablecloth",
            "draped tablecloth",
            "table linen",
            "table cover",
            "cloth",
            "linen",
            "party",
        ],
        "tablecloth_hanging",
        "Rectangular, for a 160 × 90 cm table",
        **CLOTH_META,
    )


# ------------------------------------------------------------------------------------------------ household
def suitcase(item_id: str, w: float, d: float, h: float, col: str, variant: str) -> G:
    """A hard case on four wheels, its pull handle up; `h` is the case with its wheels."""
    pull = 0.3 if h > 0.6 else 0.36
    it = G(item_id, "Suitcase", (w + 0.03, d + 0.02, h + pull), "household")
    foot = 0.055
    ch = h - foot
    it.p("rbox", 0, 0, w, d, foot, ch, col, round=0.24, finish="body")
    # the zip all round, a hair proud of the shell
    it.p("rbox", 0, 0, w + 0.006, 0.014, foot - 0.003, ch + 0.006, "#26282c", round=0.4)
    n = 5
    for k in range(n):  # the shell's ribs, on both faces
        x = (k - (n - 1) / 2) * w * 0.165
        for s in (-1, 1):
            it.p("rbox", x, s * (d / 2), w * 0.07, 0.014, foot + ch * 0.1, ch * 0.8, col, round=0.45, finish="body")
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (w / 2 - 0.05), sz * (d / 2 - 0.045)
            it.box(x, z, 0.05, 0.05, 0.036, 0.034, "#26282c", fix="wdh")
            it.cyl(x, z, 0.03, 0.05, 0, 0.05, "#3a3d42", axis="x", fix="wdh")
    # carrying handles on the top and the side
    it.p("rbox", 0, 0.03, 0.15, 0.026, h - 0.004, 0.026, "#26282c", round=0.45, fix="wdh")
    it.p("rbox", w / 2 + 0.003, 0.03, 0.022, 0.026, foot + ch * 0.42, 0.15, "#26282c", round=0.45, fix="wdh")
    it.box(-w / 2 + 0.002, 0.03, 0.012, 0.035, foot + ch * 0.46, 0.055, STEEL, fix="wdh")  # the lock
    # the telescopic handle at the back
    zb = -d / 2 + 0.035
    for sx in (-1, 1):
        it.cyl(sx * w * 0.2, zb, 0.016, 0.016, h - 0.03, pull + 0.01, STEEL, fix="wd")
    it.p("rbox", 0, zb, w * 0.4 + 0.04, 0.03, h + pull - 0.032, 0.032, "#26282c", round=0.45, fix="dh")
    it.rect_symbol()
    return it.done(
        ["bedroom", "hall", "loft", "wardrobe", "dressing"],
        [
            "suitcase",
            "luggage",
            "travel case",
            "trolley case",
            "cabin bag",
            "baggage",
            "travel bag",
            "holiday",
            "hard shell",
        ],
        "suitcase",
        variant,
        role_names={"body": "case"},
    )


def carton(
    it: G,
    x: float,
    z: float,
    w: float,
    d: float,
    y: float,
    h: float,
    turn: float = 0.0,
    marks: bool = True,
    tone: str = CARD,
    top: str = CARD_TOP,
) -> None:
    """A closed cardboard box: flaps that meet in the middle under a strip of tape, a label or arrows on its front."""
    a = math.radians(turn)

    def at(u: float, v: float) -> tuple[float, float]:
        return x + u * math.cos(a) - v * math.sin(a), z + u * math.sin(a) + v * math.cos(a)

    def on(u: float, v: float, pw: float, pd: float, py: float, ph: float, col: str) -> None:
        it.box(*at(u, v), pw, pd, py, ph, col, **({"rot": turn} if turn else {}))

    it.box(x, z, w, d, y, h - 0.002, tone, top=top, finish="body", edges="faint", **({"rot": turn} if turn else {}))
    on(0, 0, w + 0.002, 0.05, y + h - 0.003, 0.004, TAPE)
    for s in (-1, 1):  # the tape runs down both ends
        on(s * (w / 2 + 0.001), 0, 0.003, 0.05, y + h - 0.09, 0.09, TAPE)
        on(s * (w / 2 + 0.0008), 0, 0.003, 0.085, y + h * 0.56, 0.026, "#6e5133")  # the hand hole
    if marks:
        on(
            -w * 0.2, d / 2 + 0.0012, w * 0.34, 0.003, y + h * 0.3, h * 0.34, "#f3efe4"
        )  # a label with two lines of writing
        on(-w * 0.22, d / 2 + 0.003, w * 0.24, 0.002, y + h * 0.51, h * 0.03, "#4a4a4a")
        on(-w * 0.25, d / 2 + 0.003, w * 0.18, 0.002, y + h * 0.42, h * 0.03, "#4a4a4a")


def arrows(it: G, x: float, zf: float, y: float, s: float) -> None:
    """ "This way up": two arrows over a line."""
    for dx in (-0.5, 0.5):
        cx = x + dx * s
        it.poly(
            [
                (cx - 0.12 * s, y),
                (cx + 0.12 * s, y),
                (cx + 0.12 * s, y + 0.6 * s),
                (cx + 0.36 * s, y + 0.6 * s),
                (cx, y + 1.15 * s),
                (cx - 0.36 * s, y + 0.6 * s),
                (cx - 0.12 * s, y + 0.6 * s),
            ],
            zf,
            0.003,
            "#5b4128",
        )
    it.box(x, zf, 1.6 * s, 0.003, y - 0.28 * s, 0.12 * s, "#5b4128")


BOX_ROOMS = ["hall", "loft", "garage", "living", "bedroom", "cellar"]
BOX_TAGS = [
    "cardboard box",
    "moving box",
    "packing box",
    "removal box",
    "carton",
    "moving house",
    "parcel",
    "storage box",
]


def cardboard_box() -> G:
    it = G("cardboard_box", "Cardboard box", (0.506, 0.408, 0.4), "household")
    carton(it, 0, 0, 0.5, 0.4, 0, 0.4)
    arrows(it, 0.13, 0.2012, 0.15, 0.075)
    it.symbol = [
        {"shape": "rect", "x": 0, "z": 0, "w": 1, "d": 1, "fill": True},
        {"shape": "line", "x1": -0.5, "z1": 0, "x2": 0.5, "z2": 0},
    ]
    return it.done(BOX_ROOMS, BOX_TAGS, surface=True, role_names={"body": "main"})


def box_stack() -> G:
    it = G("moving_boxes_stack", "Stack of moving boxes", (1.08, 0.5, 1.22), "household")
    carton(it, -0.265, 0, 0.5, 0.42, 0, 0.42)
    arrows(it, -0.13, 0.2112, 0.16, 0.075)
    carton(it, 0.268, 0.01, 0.5, 0.4, 0, 0.36, tone="#bb9163", top="#c79f71")
    carton(it, -0.27, 0.005, 0.46, 0.38, 0.42, 0.36, turn=-5, tone="#bf9567")
    carton(it, 0.25, 0, 0.44, 0.36, 0.36, 0.34, turn=6)
    carton(it, -0.25, 0, 0.36, 0.3, 0.78, 0.26, turn=9, tone="#caa175", top="#d6b187")
    # an open box on the right: four flaps folded out, paper inside
    x, z, y, w, d, h, t = 0.25, 0.0, 0.7, 0.38, 0.3, 0.24, 0.008
    for s in (-1, 1):
        it.box(x, z + s * (d / 2 - t / 2), w, t, y, h, CARD, finish="body")
        it.box(x + s * (w / 2 - t / 2), z, t, d - 2 * t, y, h, CARD, finish="body")
        it.p(
            "loft",
            x,
            z + s * (d / 2 - t / 2),
            w,
            t,
            y + h - 0.003,
            0.06,
            CARD_TOP,
            tz=z + s * (d / 2 + 0.085),
            tw=w,
            td=t,
            finish="body",
        )
        it.p(
            "loft",
            x + s * (w / 2 - t / 2),
            z,
            t,
            d,
            y + h - 0.003,
            0.05,
            CARD_TOP,
            tx=x + s * (w / 2 + 0.085),
            tw=t,
            td=d,
            finish="body",
        )
    it.box(x, z, w - 2 * t, d - 2 * t, y, 0.17, "#8a6a47")
    for dx, dz, s in ((-0.09, 0.04, 0.15), (0.05, -0.04, 0.17), (0.1, 0.06, 0.13)):
        it.p("sphere", x + dx, z + dz, s, s * 0.9, y + 0.12, 0.11, "#eef0ee")
    it.rect_symbol()
    return it.done(BOX_ROOMS, BOX_TAGS[:6] + ["pile of boxes", "boxes", "unpacking"], role_names={"body": "main"})


def coat_stand() -> G:
    it = G("coat_stand_coats", "Coat stand with coats", (0.72, 0.72, 1.82), "storage")
    wood = {"color": WOOD_MID, "finish": "wood"}
    # a turned pole on four curved feet
    it.lathe(
        0,
        0,
        0.06,
        0.06,
        0.1,
        1.64,
        wood["color"],
        [[0.8, 0], [0.8, 0.08], [1, 0.1], [0.7, 0.13], [0.62, 0.9], [0.95, 0.93], [0.6, 0.96], [0.5, 1]],
        finish="wood",
    )
    it.p("sphere", 0, 0, 0.06, 0.06, 1.73, 0.06, WOOD_MID, finish="wood")
    for k in range(4):
        a = TAU * k / 4 + math.pi / 4
        c, s = math.cos(a), math.sin(a)
        it.slat((0.29 * c, 0, 0.29 * s), (0.16 * c, 0.075, 0.16 * s), 0.034, WOOD_MID, finish="wood")
        it.slat((0.16 * c, 0.07, 0.16 * s), (0.015 * c, 0.2, 0.015 * s), 0.034, WOOD_MID, finish="wood")
    for k in range(6):  # the bent arms
        a = TAU * k / 6 + math.pi / 6
        c, s = math.cos(a), math.sin(a)
        it.slat((0.02 * c, 1.6, 0.02 * s), (0.13 * c, 1.66, 0.13 * s), 0.02, WOOD_MID, finish="wood")
        it.slat((0.13 * c, 1.655, 0.13 * s), (0.15 * c, 1.745, 0.15 * s), 0.02, WOOD_MID, 0.024, finish="wood")

    def coat(deg: float, w: float, ln: float, col: str, dark: str, role: str, buttons: bool) -> None:
        a = math.radians(deg)
        r, top = 0.155, 1.66
        fin = {"finish": role}
        x, z = r * math.cos(a), r * math.sin(a)
        # shoulders that slope from the loop, the body widening to the hem, and the sleeves hanging from the shoulders
        it.turned("loft", a, r, 0, w * 0.86, 0.12, top - 0.13, 0.11, col, tx=x, tz=z, tw=0.11, td=0.06, **fin)
        it.turned("loft", a, r, 0, w * 1.08, 0.18, top - ln, ln - 0.13, col, tx=x, tz=z, tw=w * 0.86, td=0.12, **fin)
        for s in (-1, 1):
            low = s * w * 0.62
            cx, cz = r * math.cos(a) - low * math.sin(a), r * math.sin(a) + low * math.cos(a)
            # (the top's place is given before the turn: across is x)
            it.turned(
                "loft",
                a,
                r,
                low,
                0.095,
                0.1,
                top - 0.74,
                0.6,
                col,
                tx=cx + s * w * 0.225,
                tz=cz,
                tw=0.09,
                td=0.09,
                **fin,
            )
            # the lapels meet over the first button
            lx, lz = (
                (r + 0.074) * math.cos(a) - s * 0.012 * math.sin(a),
                (r + 0.074) * math.sin(a) + s * 0.012 * math.cos(a),
            )
            it.turned(
                "loft",
                a,
                r + 0.074,
                s * 0.012,
                0.03,
                0.02,
                top - 0.36,
                0.33,
                dark,
                tx=lx - s * 0.045,
                tz=lz - 0.034,
                tw=0.05,
                td=0.02,
            )
        it.turned(
            "loft",
            a,
            r + 0.0905,
            0,
            0.007,
            0.004,
            top - ln + 0.01,
            ln - 0.37,
            dark,
            tx=(r + 0.0905) * math.cos(a),
            tz=(r + 0.0905) * math.sin(a) - 0.021,
            tw=0.007,
            td=0.004,
        )
        if buttons:
            for k in range(3):
                it.turned(
                    "sphere", a, r + 0.079 + k * 0.004, 0.028, 0.022, 0.016, top - 0.42 - k * 0.14, 0.022, "#d8c9a0"
                )

    coat(90, 0.36, 0.98, "#34506e", "#26394f", "fabric", True)
    coat(218, 0.35, 0.86, "#b98d5b", "#94703f", "cushion", False)
    coat(330, 0.34, 0.92, "#7a3b3b", "#5c2a2a", "accent", True)
    # a scarf over a free arm, and a hat on the top
    it.turned("rbox", math.radians(150), 0.15, 0, 0.1, 0.05, 0.98, 0.72, "#d9a441", round=0.4)
    it.turned("rbox", math.radians(150), 0.19, 0.02, 0.09, 0.035, 1.12, 0.57, "#c8923a", round=0.4)
    it.p("cyl", 0, 0, 0.3, 0.3, 1.755, 0.012, "#4b4f57")
    it.lathe(
        0, 0, 0.18, 0.18, 1.765, 0.105, "#4b4f57", [[0, 0], [1, 0], [0.92, 0.7], [0.75, 1], [0.35, 0.92], [0, 0.9]]
    )
    it.p("cyl", 0, 0, 0.184, 0.184, 1.767, 0.022, INK)
    it.circle_symbol(0.42)
    return it.done(
        ["hall", "porch", "cloakroom", "bootroom", "bedroom"],
        [
            "coat stand",
            "coat rack",
            "hat stand",
            "coat tree",
            "coats",
            "jackets",
            "hallway",
            "cloak stand",
            "clothes stand",
        ],
        role_names={"wood": "wood", "fabric": "main", "cushion": "second", "accent": "third"},
    )


# ------------------------------------------------------------------------------------------------ kitchen
def inset_sink() -> G:
    W, D = 1.0, 0.5
    it = G("inset_sink_drainer_100", "Inset sink with drainer", (W, D, 0.3), "kitchen")
    rim, t = 0.014, 0.018
    # bowl on the left: 40 x 34 cm; what lies in it is drawn dark to light, so it reads as deep on a worktop without a cut-out
    bx, bz, bw, bd = -0.245, 0.03, 0.4, 0.35
    x0, x1, z0, z1 = bx - bw / 2, bx + bw / 2, bz - bd / 2, bz + bd / 2
    steel = {"finish": "metal"}
    it.box((-W / 2 + x0) / 2, 0, x0 + W / 2, D, 0, rim, STEEL, **steel)
    it.box((x1 + 0.02) / 2 + 0.0, 0, 0.02 - x1, D, 0, rim, STEEL, **steel)
    it.box(bx, (-D / 2 + z0) / 2, bw, z0 + D / 2, 0, rim, STEEL, **steel)
    it.box(bx, (D / 2 + z1) / 2, bw, D / 2 - z1, 0, rim, STEEL, **steel)
    it.box(bx, bz, bw, bd, 0, 0.0015, "#4b5157")
    it.p("loft", bx, z0 + 0.03, bw - 0.02, 0.06, 0.001, 0.002, "#3a3f45", td=0.06)
    it.p("rbox", bx, bz + 0.018, bw - 0.09, bd - 0.115, 0.0012, 0.0028, "#7c848b", round=0.45)
    it.p("rbox", bx, bz + 0.024, bw - 0.17, bd - 0.185, 0.002, 0.0034, "#949ca3", round=0.45)
    it.cyl(bx, bz + 0.02, 0.085, 0.085, 0.003, 0.0045, STEEL, fix="wdh")
    it.cyl(bx, bz + 0.02, 0.05, 0.05, 0.004, 0.0046, "#2b2e32", fix="wdh")
    # the drainer: a shallow tray with ridges that run to the bowl
    dx0, dx1 = 0.02, W / 2
    it.box((dx0 + dx1) / 2, 0, dx1 - dx0, D, 0, 0.007, "#838b92", **steel)
    for z in (-1, 1):
        it.box((dx0 + dx1) / 2, z * (D / 2 - 0.0275), dx1 - dx0, 0.055, 0, rim, STEEL, **steel)
    it.box(dx1 - 0.0175, 0, 0.035, D - 0.11, 0, rim, STEEL, **steel)
    for k in range(8):
        it.cyl(
            (dx0 + dx1 - 0.035) / 2 + 0.004,
            -0.158 + k * 0.045,
            dx1 - dx0 - 0.075,
            0.013,
            0.003,
            0.011,
            "#d6dade",
            axis="x",
        )
    # the tap behind the bowl: a swan neck and one lever
    tx, tz = bx + 0.13, -D / 2 + 0.035
    chrome = "#d3d7db"
    it.cyl(tx, tz, 0.05, 0.05, rim, 0.012, chrome, fix="wdh")
    it.cyl(tx, tz, 0.028, 0.028, rim, 0.2, chrome, fix="wdh")
    # the neck bends over towards the front
    r = 0.065
    neck = [
        (tz + r - (r + 0.011) * math.cos(math.radians(a)), rim + 0.195 + (r + 0.011) * math.sin(math.radians(a)))
        for a in range(0, 181, 20)
    ]
    neck += [
        (tz + r - (r - 0.011) * math.cos(math.radians(a)), rim + 0.195 + (r - 0.011) * math.sin(math.radians(a)))
        for a in range(180, -1, -20)
    ]
    it.poly(neck, tx, 0.022, chrome, axis="x")
    it.cyl(tx, tz + 2 * r, 0.022, 0.022, rim + 0.145, 0.052, chrome, fix="wdh")
    it.slat((tx + 0.012, rim + 0.05, tz), (tx + 0.075, rim + 0.085, tz), 0.014, chrome)
    _ = t
    it.symbol = [
        {"shape": "rect", "x": 0, "z": 0, "w": 1, "d": 1},
        {"shape": "rect", "x": bx, "z": bz / D, "w": bw, "d": bd / D},
        {"shape": "circle", "x": bx, "z": 0.1, "r": 0.08},
        *({"shape": "line", "x1": 0.06, "z1": -0.3 + k * 0.12, "x2": 0.44, "z2": -0.3 + k * 0.12} for k in range(6)),
    ]
    return it.done(
        ["kitchen", "utility", "laundry"],
        [
            "sink",
            "inset sink",
            "kitchen sink",
            "drainer",
            "draining board",
            "stainless steel",
            "washing up",
            "tap",
            "utility sink",
        ],
        mount="surface",
        role_names={"metal": "main"},
    )


# ------------------------------------------------------------------------------------------------ living
def oval_table(
    item_id: str,
    name: str,
    W: float,
    D: float,
    H: float,
    rooms: list[str],
    tags: list[str],
    family: str,
    variant: str,
    coffee: bool = False,
) -> G:
    it = G(item_id, name, (W, D, H), "table")
    th = 0.03 if coffee else 0.034
    it.plate(oval(W / 2, D / 2), H - th * 0.62, th * 0.62, "wood", fix="h")
    it.plate(oval(W / 2 - 0.014, D / 2 - 0.014), H - th, th * 0.42, "wood", fix="h")  # the bevel under the edge
    ax, az = W * 0.31, D * 0.27
    ap = 0.05 if coffee else 0.075
    it.plate(oval(ax + 0.045, az + 0.045), H - th - ap, ap + 0.002, "wood", fix="h")
    t0, t1 = (0.026, 0.042) if coffee else (0.034, 0.062)
    out = 0.05 if coffee else 0.045
    for sx in (-1, 1):
        for sz in (-1, 1):
            a = (sx * (ax * 0.86 + out), 0.0, sz * (az * 0.86 + out * 0.7))
            b = (sx * ax * 0.86, H - th - 0.01, sz * az * 0.86)
            it.slat(a, b, t0, "wood", t1, fix="wd")
    return it.done(rooms, tags, family, variant, surface=True)


def saddle_stool() -> G:
    W, D, H = 0.46, 0.34, 0.68
    it = G("saddle_stool_65", "Saddle stool", (W, D, H), "seating")

    # the seat: a thick board, hollow in the middle, its ends up; rounded towards the front and the back
    def seat(w: float, y_mid: float, y_end: float, under: float) -> list[tuple[float, float]]:
        n = 10
        up = [(-w / 2 + w * i / n, y_mid + (y_end - y_mid) * abs(2 * i / n - 1) ** 2) for i in range(n + 1)]
        return up + [(x * 0.96, y - under) for x, y in reversed(up)]

    it.poly(seat(0.44, 0.648, 0.68, 0.034), 0, 0.2, "wood")
    for s in (-1, 1):
        it.poly(seat(0.425, 0.643, 0.674, 0.024), s * 0.112, 0.026, "wood")
    feet = (0.2, 0.15)
    head = (0.135, 0.07)
    for sx in (-1, 1):
        for sz in (-1, 1):
            it.slat((sx * feet[0], 0, sz * feet[1]), (sx * head[0], 0.63, sz * head[1]), 0.03, "wood", 0.036, fix="wd")
    at = lambda y: tuple(f + (h - f) * y / 0.63 for f, h in zip(feet, head))  # noqa: E731
    for sz in (-1, 1):
        x, z = at(0.2)
        it.cyl(0, sz * z, 2 * x, 0.02, 0.19, 0.02, "wood", axis="x")
    for sx in (-1, 1):
        x, z = at(0.3)
        it.cyl(sx * x, 0, 0.02, 2 * z, 0.29, 0.02, "wood", axis="z")
    it.rect_symbol()
    return it.done(
        ["kitchen", "dining", "living"],
        ["saddle stool", "bar stool", "counter stool", "breakfast bar", "wooden stool", "kitchen stool", "saddle seat"],
    )


# ------------------------------------------------------------------------------------------------ office
def saddle_stool_castors() -> G:
    it = G("saddle_stool_castors", "Saddle stool on castors", (0.56, 0.56, 0.64), "seating")
    for k in range(5):
        a = TAU * k / 5 + math.pi / 2
        c, s = math.cos(a), math.sin(a)
        it.slat((0.235 * c, 0.062, 0.235 * s), (0.02 * c, 0.1, 0.02 * s), 0.036, STEEL, 0.05, finish="metal")
        it.cyl(0.24 * c, 0.24 * s, 0.05, 0.055, 0, 0.055, "#2b2d31", axis="x" if abs(s) > 0.6 else "z", fix="wdh")
        it.cyl(0.24 * c, 0.24 * s, 0.016, 0.016, 0.045, 0.03, "#2b2d31")
    it.cyl(0, 0, 0.07, 0.07, 0.07, 0.05, STEEL, finish="metal")
    it.cyl(0, 0, 0.05, 0.05, 0.1, 0.2, "#2b2d31")
    it.cyl(0, 0, 0.028, 0.028, 0.29, 0.2, STEEL)
    it.box(0, 0, 0.15, 0.2, 0.47, 0.022, "#2b2d31")
    it.cyl(0.14, 0.02, 0.16, 0.012, 0.476, 0.012, "#2b2d31", axis="x")  # the lever
    # the saddle: high at the back, low in the middle, a narrower nose at the front, its flaps down at the sides
    it.p(
        "shell",
        0,
        0,
        0.42,
        0.42,
        0.475,
        0.165,
        "fabric",
        round=0.42,
        taper=0.5,
        side=[
            [0, 0.3, 0.8],
            [0.07, 0.12, 1],
            [0.25, 0, 0.88],
            [0.55, 0, 0.7],
            [0.82, 0.05, 0.74],
            [0.95, 0.12, 0.72],
            [1, 0.25, 0.55],
        ],
        plan=[[0, 0.6], [0.12, 0.94], [0.35, 1], [0.6, 0.76], [0.85, 0.5], [1, 0.34]],
    )
    it.circle_symbol(0.42)
    return it.done(
        ["office", "study", "hobby", "workshop"],
        [
            "saddle stool",
            "saddle chair",
            "work stool",
            "salon stool",
            "swivel stool",
            "ergonomic stool",
            "desk stool",
            "castors",
            "wheels",
        ],
        colors={"fabric": "#3a3f46"},
        role_names={"fabric": "seat", "metal": "base"},
    )


def cash_register() -> G:
    W, D, H = 0.4, 0.42, 0.36
    it = G("cash_register", "Cash register", (W, D, H), "office")
    CASE, DARK = "#d9d5ca", "#4a4e55"
    # the cash drawer
    it.box(0, 0, W, D - 0.012, 0, 0.102, DARK, finish="accent")
    it.box(0, D / 2 - 0.006, W - 0.012, 0.01, 0.012, 0.084, "#5b6068", finish="accent")
    it.p("rbox", 0, D / 2 - 0.001, 0.12, 0.012, 0.062, 0.016, "#2b2d31", round=0.4, fix="wdh")
    it.cyl(0.14, D / 2 - 0.001, 0.02, 0.008, 0.045, 0.02, STEEL, axis="z", fix="wdh")
    # the body, seen from the side: a low front, the sloped key panel, a high back
    zf, zk0, zk1, zb = 0.185, 0.17, -0.035, -0.19
    y0, yk0, yk1 = 0.102, 0.135, 0.205
    it.poly(
        [(zf, y0), (zf, yk0 - 0.006), (zk0, yk0), (zk1, yk1), (zk1 - 0.02, yk1 + 0.045), (zb, yk1 + 0.045), (zb, y0)],
        0,
        W - 0.03,
        CASE,
        axis="x",
        finish="body",
    )
    slope = (yk1 - yk0) / (zk0 - zk1)

    def key(x: float, k: float, w: float, col: str, d: float = 0.028) -> None:
        z = zk0 - 0.026 - k * 0.037
        y = yk0 + (zk0 - z) * slope
        it.p("loft", x, z, w, d, y - 0.008, 0.018, col, tw=w * 0.82, td=d * 0.8)

    for r in range(4):  # the number pad, then the departments and the large total key
        for c in range(3):
            key(-0.045 + c * 0.04, r + 0.2, 0.032, "#f7f6f1")
    for r in range(4):
        key(0.09, r + 0.2, 0.036, "#6f97b8")
        if r:
            key(0.142, r + 0.2, 0.05, "#d8a24a" if r < 3 else "#c14b40")
    key(0.142, 0.2, 0.05, "#5d9a62", 0.032)
    # the receipt printer on the left, its paper curling out
    it.p("rbox", -0.125, -0.03, 0.09, 0.13, 0.17, 0.075, DARK, round=0.2, finish="accent")
    it.p("loft", -0.125, -0.035, 0.062, 0.003, 0.235, 0.085, "#ffffff", tz=-0.075, tw=0.062, td=0.003)
    for k in range(3):
        it.box(-0.13 + 0.004 * k, -0.045 - k * 0.0085, 0.04 - 0.008 * k, 0.005, 0.262 + k * 0.018, 0.004, "#7b7f86")
    # the display for the shopkeeper on the back, and the small one on a post for the customer
    it.poly(
        [(-0.07, 0.248), (-0.095, 0.325), (-0.15, 0.325), (-0.15, 0.248)], 0.055, 0.23, CASE, axis="x", finish="body"
    )
    it.poly([(-0.0695, 0.262), (-0.0885, 0.316), (-0.0925, 0.316), (-0.0735, 0.262)], 0.055, 0.195, "#1f2b26", axis="x")
    for k, w in enumerate((0.03, 0.012, 0.03, 0.03)):
        it.poly(
            [(-0.0715, 0.274), (-0.0835, 0.306), (-0.0865, 0.306), (-0.0745, 0.274)],
            0.055 + 0.012 + [-0.02, 0.008, 0.034, 0.069][k],
            w * 0.7,
            "#7df0a8",
            axis="x",
        )
    it.rect_symbol()
    return it.done(
        ["office", "kitchen", "hobby", "games", "kids"],
        [
            "cash register",
            "till",
            "shop till",
            "cash till",
            "cash desk",
            "checkout",
            "pos",
            "shop",
            "cash drawer",
            "bar till",
        ],
        electric=True,
        mount="surface",
        role_names={"body": "main", "accent": "second"},
    )


# ------------------------------------------------------------------------------------------------ outdoor
def rose_arch() -> G:
    W, D, H = 1.3, 0.5, 2.3
    it = G("garden_arch_roses", "Garden arch with climbing roses", (W, D, H), "outdoor")
    metal = {"finish": "metal"}
    col = "#2f3a35"
    R, spring = 0.6, 1.68
    t = 0.026
    for sz in (-1, 1):
        z = sz * 0.2
        for sx in (-1, 1):
            it.cyl(sx * R, z, t, t, 0, spring + 0.01, col, fix="wd", **metal)
        it.poly(arc_band(0, spring, R + t / 2, R - t / 2, 0, 180, 11), z, t, col, **metal)
    for sx in (-1, 1):  # the ladder sides
        for y in (0.2, 0.7, 1.2):
            it.cyl(sx * R, 0, 0.016, 0.4, y, 0.016, col, axis="z", **metal)
    for a in (30, 90, 150):
        it.cyl(
            R * math.cos(math.radians(a)),
            0,
            0.016,
            0.4,
            spring + R * math.sin(math.radians(a)) - 0.008,
            0.016,
            col,
            axis="z",
            **metal,
        )
    # the climber: thin at the foot, thick over the arch; the leaves in three greens
    greens = ["#548a4b", "#669a58", "#4c8148"]
    path = [(R, y) for y in (0.14, 0.38, 0.62, 0.86, 1.1, 1.34, 1.56)]
    path += [
        (R * math.cos(math.radians(a)), spring + R * math.sin(math.radians(a)))
        for a in (8, 30, 52, 74, 96, 118, 140, 162)
    ]
    path += [(-R, y) for y in (1.6, 1.36, 1.1, 0.84, 0.56, 0.28)]
    for k, (x, y) in enumerate(path):
        thin = y < 0.45
        s = (0.13 if thin else 0.19) + 0.03 * ((k * 7) % 3 - 1)
        up = max(0.0, (y - spring) / R)
        # tufts that run along the bow and into each other, so they read as one climber
        w, h = s * (1 + 0.75 * up), s * (1.95 - 0.8 * up)
        cx = x + 0.03 * ((k * 5) % 3 - 1) * (1 - up)
        it.p(
            "sphere", cx, 0.05 * ((k * 5) % 3 - 1), w, 0.3 if thin else 0.4, y - h / 2, h, greens[k % 3], finish="plant"
        )
        if thin:
            continue
        # the roses, two at the front for one at the back
        out = 1 if x > 0 else -1
        for dx, dy, r, c in ((0.16, 0.16, 0.099, "#d9607e"), (-0.2, -0.24, 0.09, "#eaa0b1")):
            if (dx < 0 and k % 2) or (dx > 0 and k % 5 == 4):
                continue
            face = 1 if (k + (dx > 0)) % 3 else -1
            it.p(
                "sphere",
                cx + out * dx * w,
                0.05 * ((k * 5) % 3 - 1) + face * 0.165,
                r,
                0.085,
                y + dy * h - r / 2,
                r,
                c,
                finish="accent",
            )
    it.symbol = [
        {"shape": "rect", "x": 0, "z": 0, "w": 1, "d": 0.8},
        {"shape": "circle", "x": -0.44, "z": 0, "r": 0.3},
        {"shape": "circle", "x": 0.44, "z": 0, "r": 0.3},
    ]
    return it.done(
        ["garden", "terrace"],
        [
            "garden arch",
            "rose arch",
            "flower arch",
            "arbour",
            "trellis arch",
            "climbing roses",
            "metal arch",
            "archway",
            "pergola",
        ],
        role_names={"metal": "frame", "plant": "plant", "accent": "second"},
    )


def cold_frame() -> G:
    W, D = 1.2, 0.62
    back, front, t = 0.42, 0.26, 0.022
    it = G("cold_frame", "Cold frame", (W, D, 0.8), "outdoor")
    wood = {"finish": "wood"}
    c0, c1 = "#a9794a", "#b98755"
    zb, zf = -D / 2 + 0.01, D / 2 - 0.03
    for sx in (-1, 1):  # the sloped sides, of two boards
        x = sx * (W / 2 - t / 2 - 0.008)
        mid = 0.15
        it.poly([(zb, 0), (zf, 0), (zf, mid - 0.004), (zb, mid - 0.004)], x, t, c0, axis="x", **wood)
        it.poly([(zb, mid), (zf, mid), (zf, front), (zb, back)], x, t, c1, axis="x", **wood)
        for z, h in ((zf - 0.02, front - 0.012), (zb + 0.02, back - 0.012)):
            it.box(sx * (W / 2 - 0.05), z, 0.04, 0.036, 0, h - 0.006, c0, **wood)
    it.box(0, zf - t / 2 + 0.012, W - 0.016, t, 0, 0.15, c0, **wood)
    it.box(0, zf - t / 2 + 0.012, W - 0.016, t, 0.153, front - 0.16, c1, **wood)
    it.box(0, zb + t / 2, W - 0.016, t, 0, back - 0.008, c0, **wood)
    # earth and rows of young plants
    it.box(0, 0, W - 0.07, D - 0.09, 0, 0.12, "#4a3626")
    for k in range(5):
        x = -0.44 + k * 0.22
        for j, z in enumerate((-0.17, 0.0, 0.16)):
            s = 0.1 + 0.025 * ((k + j) % 2)
            if (k + j) % 2:
                it.p(
                    "lathe",
                    x,
                    z,
                    s,
                    s,
                    0.115,
                    s * 0.85,
                    "#6fae4e",
                    profile=[[0.15, 0], [1, 0.55], [0.8, 0.9], [0.45, 0.75], [0, 0.95]],
                )
            else:
                it.p("sphere", x, z, s * 0.8, s * 0.8, 0.112, s * 0.75, "#4f8f45")
    # two glazed lids, hinged at the back: the left one lies on, the right one is propped open
    ang = math.atan2(back - front, zf - zb)
    ln = math.hypot(back - front, zf - zb) + 0.03

    def lid(cx: float, w: float, tilt: float) -> None:
        # u along the slope from the hinge, v off it
        at = lambda u, v: (
            zb + u * math.cos(tilt) + v * math.sin(tilt),
            back + 0.001 - u * math.sin(tilt) + v * math.cos(tilt),
        )  # noqa: E731
        band = lambda u0, u1, v0, v1: [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]  # noqa: E731
        for s in (-1, 1):
            it.poly(band(0, ln, 0, 0.024), cx + s * (w / 2 - 0.0175), 0.035, c1, axis="x", **wood)
        for u in (0, ln - 0.04):
            it.poly(band(u, u + 0.04, 0, 0.024), cx, w - 0.07, c1, axis="x", **wood)
        it.poly(band(ln / 2 - 0.009, ln / 2 + 0.009, 0.002, 0.02), cx, w - 0.07, c1, axis="x", **wood)
        it.poly(band(0.04, ln - 0.04, 0.009, 0.014), cx, w - 0.07, "glass", axis="x")

    lid(-W / 4, W / 2 - 0.006, ang)
    lid(W / 4, W / 2 - 0.006, ang - math.radians(58))
    # the prop under the open lid
    top = back + ln * 0.93 * math.sin(math.radians(58) - ang)
    it.slat(
        (W / 2 - 0.03, 0.2, zf - 0.06),
        (W / 2 - 0.024, top + 0.01, zb + ln * 0.93 * math.cos(math.radians(58) - ang)),
        0.016,
        c0,
        **wood,
    )
    it.symbol = [
        {"shape": "rect", "x": 0, "z": 0, "w": 1, "d": 1},
        {"shape": "line", "x1": 0, "z1": -0.5, "x2": 0, "z2": 0.5},
    ]
    return it.done(
        ["garden", "greenhouse"],
        [
            "cold frame",
            "coldframe",
            "greenhouse frame",
            "mini greenhouse",
            "seedlings",
            "growing",
            "vegetable bed",
            "glass lid",
            "planting",
        ],
        role_names={"wood": "frame"},
    )


def rattan_table() -> G:
    """The set's small table (gen_garden26 wrote it first): its top is a pane in a slim frame, so the shelf shows through."""
    W, D, H = 0.6, 0.4, 0.4
    it = G("rattan_glass_coffee_table_small", "Small rattan coffee table, glass top, black legs", (W, D, H), "outdoor")
    for sx in (-1, 1):
        for sz in (-1, 1):
            it.box(sx * 0.285, sz * 0.185, 0.025, 0.025, 0, 0.385, "dark", fix="wd")
    for s in (-1, 1):
        # woven sides under the top, open in the middle
        it.box(0, s * 0.186, W - 0.055, 0.02, 0.285, 0.1, "wood", fix="dh")
        it.box(s * 0.286, 0, 0.02, D - 0.055, 0.285, 0.1, "wood", fix="wh")
        # the frame round the pane
        it.box(0, s * (D / 2 - 0.0125), W, 0.025, 0.383, 0.017, "dark", fix="dh")
        it.box(s * (W / 2 - 0.0125), 0, 0.025, D - 0.05, 0.383, 0.017, "dark", fix="wh")
    it.box(0, 0, W - 0.05, D - 0.05, 0.388, 0.008, "glass", fix="h")
    # the woven shelf, with its rim
    it.box(0, 0, W - 0.045, D - 0.045, 0.1, 0.022, "wood", top="wood", fix="h")
    return it.done(
        ["garden", "conservatory", "living"],
        ["rattan", "wicker", "coffee table", "glass top", "small table", "patio", "black legs", "garden set"],
        "rattan_set_black_legs",
        "Coffee table",
        surface=True,
        colors={"wood": "#c8a46e"},
    )


DINING = ["dining table", "oval table", "oval dining table", "kitchen table", "wooden table"]
LIVING = [
    oval_table(
        "oval_dining_table_160",
        "Oval dining table",
        1.6,
        0.9,
        0.75,
        ["dining", "kitchen"],
        [*DINING, "4 people", "6 people"],
        "oval_dining_table",
        "160 × 90, seats 4 to 6",
    ),
    oval_table(
        "oval_dining_table_200",
        "Oval dining table",
        2.0,
        1.05,
        0.75,
        ["dining", "kitchen"],
        [*DINING, "8 people"],
        "oval_dining_table",
        "200 × 105, seats 6 to 8",
    ),
    oval_table(
        "oval_coffee_table_plain_110",
        "Oval coffee table 110",
        1.1,
        0.6,
        0.42,
        ["living"],
        ["coffee table", "oval table", "oval", "lounge table", "wooden table"],
        "oval_coffee_table",
        "110 × 60, single top",
        coffee=True,
    ),
    saddle_stool(),
]

PACKS: dict[str, tuple[list[Item], int, str]] = {
    "amluto.decor": (
        [mirror_oval(), mirror_arched(), mirror_chain(), mantel_clock(), door_wreath(), cloth_round(), cloth_rect()],
        12,
        "Release 12: oval, arched and chain-hung mirrors, a mantel clock, a door wreath for the whole year and tablecloths that hang down; the flat tablecloths and the runner take a colour.",
    ),
    "amluto.household": (
        [
            suitcase("suitcase_cabin", 0.36, 0.22, 0.55, "#3f7f86", "Cabin size, 55 cm"),
            suitcase("suitcase_large", 0.48, 0.29, 0.74, "#a4483f", "Large, 74 cm"),
            cardboard_box(),
            box_stack(),
            coat_stand(),
        ],
        14,
        "Release 14: suitcases, cardboard boxes, one or a whole stack, and a coat stand with coats.",
    ),
    "amluto.kitchen-bath": (
        [inset_sink()],
        12,
        "Release 12: an inset sink with a drainer and a tap, to lay on a worktop.",
    ),
    "amluto.living": (
        LIVING,
        14,
        "Release 14: oval dining tables, a plain oval coffee table and a wooden saddle stool; the rattan pendants take a colour.",
    ),
    "amluto.office": (
        [saddle_stool_castors(), cash_register()],
        10,
        "Release 10: a saddle stool on castors and a cash register.",
    ),
    "amluto.outdoor": (
        [rose_arch(), cold_frame(), rattan_table()],
        19,
        "Release 19: a garden arch with climbing roses, a cold frame, and a top of real glass on the small rattan table.",
    ),
}

if __name__ == "__main__":
    for pack_id, (items, release, note) in PACKS.items():
        add_items(pack_id, items, release, note)
