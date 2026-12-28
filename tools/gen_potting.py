"""The potting bench with a stone top and the portable pizza oven that stands on it (amluto.outdoor, #924).

    python tools/gen_potting.py

Our own designs, no maker's look. The bench's worktop is its top (0.90 m), so what stands on it stands on the stone.
The oven's flame is a live part on its "fire" slot, like a sprinkler's water: as drawn without an entity or while it
is on, flat to nothing while it is off.
"""

from __future__ import annotations

from pack_builder import Item, add_items

PACK = "amluto.outdoor"
RELEASE = 18
NOTE = "Release 18: a potting bench with a stone top and shelves, and a new look for the portable pizza oven (#924)."

PAINT = "#8b9a86"  # muted grey-green
STONE, POLISH = "#222529", "#34393f"
STEEL, SHEEN = "#3b3f45", "#4b5058"
BLACK, SOOT = "#1c1d20", "#0b0b0c"


def bench() -> Item:
    it = Item("potting_bench", "Potting bench", (1.3, 0.5, 0.9), "outdoor")

    def wood(x: float, z: float, w: float, d: float, y: float, h: float, **kw) -> None:
        it.box(x, z, w, d, y, h, PAINT, finish="body", **kw)

    leg, under = 0.055, 0.865  # under: the underside of the stone
    left, right = -0.5975, 0.5975
    front, back = 0.2025, -0.2225
    for x in (left, right):
        wood(x, front, leg, leg, 0, under, fix="wd")
        wood(x, back, leg, leg, 0, under, fix="wd")
        wood(x, -0.01, 0.022, 0.37, 0.785, under - 0.785, fix="w")  # top side rail
        wood(x, -0.01, 0.03, 0.37, 0.14, 0.04, fix="wh")  # shelf bearer
    wood(0, 0.215, 1.14, 0.022, 0.785, under - 0.785, fix="d")  # front apron
    wood(0, -0.225, 1.14, 0.022, 0.785, under - 0.785, fix="d")
    for z in (front, back):
        wood(0, z, 1.14, 0.03, 0.14, 0.04, fix="dh")  # long shelf rails
    for i in range(5):  # the slatted shelf, open gaps of 2.5 cm
        it.box(0, -0.184 + i * 0.0871, 1.165, 0.062, 0.18, 0.018, PAINT, finish="body", top="#98a793", fix="h")
    # the middle shelf under the right half: two posts, two bearers and a board
    for z in (front, back):
        wood(0.07, z, 0.045, 0.045, 0.18, under - 0.18, fix="wd")
    for x in (0.07, right):
        wood(x, -0.01, 0.03, 0.39, 0.48, 0.035, fix="wh")
    wood(0.334, -0.01, 0.56, 0.41, 0.515, 0.022, top="#98a793", fix="h")
    # polished dark stone, over the frame at the front and the ends
    it.box(0, 0, 1.3, 0.5, under, 0.035, STONE, top=POLISH, finish="accent", fix="h")
    it.meta = {
        "room": ["garden", "conservatory", "garage"],
        "tags": ["potting bench", "potting table", "garden work bench", "pizza oven table", "stone top", "granite", "shelf", "outdoor kitchen", "shed", "planting"],
        "family": "potting_bench",
        "variant": {"en": "Stone top, 130 cm"},
        "surface": True,
        "role_names": {"body": "frame", "accent": "top"},
    }
    it.symbol = [
        {"shape": "rect", "x": 0, "z": 0, "w": 1, "d": 1},
        {"shape": "line", "x1": -0.5, "z1": -0.45, "x2": 0.5, "z2": -0.45},
    ]
    return it


def oven() -> Item:
    it = Item("pizza_oven_portable", "Pizza oven", (0.6, 0.65, 0.35), "outdoor")
    # the low rounded shell: z from its back (0) to the mouth (1)
    it.p(
        "shell", 0, 0, 0.6, 0.6, 0.06, 0.22, STEEL, top=SHEEN, finish="body", round=0.4,
        side=[[0, 0.02, 0.58], [0.12, 0, 0.82], [0.35, 0, 0.96], [0.6, 0, 1], [0.85, 0, 0.93], [1, 0, 0.8]],
        plan=[[0, 0.62], [0.25, 0.9], [0.6, 1], [1, 0.95]],
    )
    # the wide low mouth: a steel frame, the dark inside, the flame and the stone that sticks out
    it.box(0, 0.301, 0.49, 0.006, 0.082, 0.125, "#80858d")
    it.box(0, 0.305, 0.45, 0.004, 0.092, 0.1, SOOT)
    # the flame: a low bed of embers and pointed tongues of fire
    fire = {"bind": {"slot": "fire", "kind": "level"}}
    it.box(0, 0.308, 0.38, 0.002, 0.098, 0.012, "#ff6a1f", **fire)
    for x, w, h, c in (
        (-0.15, 0.06, 0.038, "#ff7a2a"), (-0.09, 0.075, 0.062, "#ffa23a"), (-0.025, 0.065, 0.044, "#ff7a2a"),
        (0.04, 0.08, 0.07, "#ffa23a"), (0.11, 0.065, 0.048, "#ff7a2a"), (0.16, 0.05, 0.03, "#ffa23a"),
    ):
        it.p("loft", x, 0.3085, w, 0.002, 0.108, h, c, tx=x + 0.008, tz=0.3085, tw=0.004, td=0.002, **fire)
    it.box(0, 0.31, 0.44, 0.03, 0.08, 0.018, "#cdbb9b")
    it.box(0, 0.309, 0.5, 0.018, 0.2, 0.014, BLACK)  # heat lip over the mouth
    # short folding legs, splayed, on their hinges
    for sx in (-1, 1):
        for z, tz in ((0.25, 0.21), (-0.2, -0.16)):
            it.p("loft", sx * 0.265, z, 0.03, 0.03, 0, 0.068, BLACK, tx=sx * 0.215, tz=tz, tw=0.03, td=0.03, fix="wdh")
            it.box(sx * 0.215, tz, 0.05, 0.05, 0.052, 0.018, BLACK, fix="wdh")
    # the small chimney at the back with its cap, and the gas inlet
    it.cyl(0, -0.19, 0.085, 0.085, 0.2, 0.132, BLACK)
    it.cyl(0, -0.19, 0.098, 0.098, 0.29, 0.012, "#80858d")
    it.cyl(0, -0.19, 0.12, 0.12, 0.332, 0.018, BLACK)
    it.cyl(0.08, -0.3125, 0.035, 0.025, 0.1, 0.035, "#b9bdc2", axis="z")
    it.meta = {
        "room": ["garden"],
        "tags": ["pizza oven", "outdoor kitchen", "pizza", "oven", "garden", "bbq", "alfresco", "portable", "gas", "tabletop"],
        "family": "pizza_oven",
        "variant": {"en": "Portable, gas"},
        "mount": "surface",
        "slots": [{"id": "fire", "kind": "level", "name": {"en": "Fire lit"}, "domains": ["switch", "input_boolean", "binary_sensor", "light"]}],
        "role_names": {"body": "main"},
    }
    it.rect_symbol()
    return it


if __name__ == "__main__":
    add_items(PACK, [bench(), oven()], RELEASE, NOTE)
