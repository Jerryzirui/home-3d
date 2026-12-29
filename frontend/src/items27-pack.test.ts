// Everyday things that were missing (#708, #920): each is found by a common word, draws inside its size and stays light.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { basicTypes, buildIndex, cardsOf, searchLibrary } from "./library-index.ts";
import type { Furniture } from "./model.ts";
import { PACKS_DIR } from "./pack-source.ts";
import { setPacks, type FurniturePack, type PackItem } from "./packs.ts";
import { pushFurniture } from "./viewer/furniture.ts";
import { GeoBuffer, LineBuffer } from "./viewer/geo.ts";

const load = (id: string): FurniturePack => {
  const files = (readdirSync(join(PACKS_DIR, id), { recursive: true }) as string[]).filter((f) => f.endsWith(".json") && !f.endsWith("pack.json"));
  const items = files.map((f) => JSON.parse(readFileSync(join(PACKS_DIR, id, f), "utf8")) as PackItem);
  return { ...JSON.parse(readFileSync(join(PACKS_DIR, id, "pack.json"), "utf8")), bundled: true, items } as FurniturePack;
};
const packs = ["decor", "household", "kitchen-bath", "living", "office", "outdoor"].map((p) => load(`amluto.${p}`));

/** What people type, and the item it must bring. */
const WORDS: Record<string, string[]> = {
  "decor:mirror_oval_50x75": ["oval mirror", "wall mirror"],
  "decor:mirror_arched_60x90": ["arched mirror", "arch mirror"],
  "decor:mirror_round_chain_56": ["chain mirror", "hanging mirror"],
  "decor:mantel_clock": ["mantel clock", "mantle clock", "mantelpiece clock"],
  "decor:door_wreath_olive": ["wreath", "door wreath"],
  "decor:tablecloth_round_hanging_120": ["tablecloth", "table cloth", "round tablecloth"],
  "decor:tablecloth_rect_hanging_160": ["tablecloth", "hanging tablecloth"],
  "household:suitcase_cabin": ["suitcase", "luggage", "cabin bag"],
  "household:suitcase_large": ["suitcase", "luggage", "baggage"],
  "household:cardboard_box": ["cardboard box", "moving box", "carton"],
  "household:moving_boxes_stack": ["moving boxes", "moving box", "cardboard box"],
  "household:coat_stand_coats": ["coat stand", "coat rack", "coats", "hat stand"],
  "kitchen-bath:inset_sink_drainer_100": ["sink", "inset sink", "drainer", "draining board"],
  "living:oval_dining_table_160": ["oval table", "dining table"],
  "living:oval_dining_table_200": ["oval table", "oval dining table"],
  "living:oval_coffee_table_plain_110": ["oval table", "coffee table"],
  "living:saddle_stool_65": ["saddle stool", "bar stool"],
  "office:saddle_stool_castors": ["saddle stool", "saddle chair"],
  "office:cash_register": ["cash register", "till", "shop till"],
  "outdoor:garden_arch_roses": ["garden arch", "rose arch", "archway"],
  "outdoor:cold_frame": ["cold frame", "greenhouse frame"],
};

test("the new everyday items are found by common words", () => {
  const entries = buildIndex({ packs, basics: basicTypes(), language: "en", basicName: (t) => t, basicNameEn: (t) => t, kindName: (k) => k, size: () => [1, 1, 1] });
  for (const [key, words] of Object.entries(WORDS)) {
    const type = `pack:amluto.${key}`;
    for (const word of words) {
      const hits = searchLibrary(entries, { query: word, room: null, electric: false, light: false, outdoor: false }).hits;
      assert.ok(hits.some((e) => e.type === type), `"${word}" does not find ${key}`);
      // among the first cards, not somewhere below: "sink" and "dining table" have many
      const at = cardsOf(hits).findIndex((c) => JSON.stringify(c).includes(`"${type}"`));
      if (word.includes(" ") && !/^(dining|coffee) table$/.test(word)) assert.ok(at >= 0 && at < 12, `"${word}": ${key} is card ${at + 1}`);
    }
  }
});

test("the new everyday items draw inside their size and stay light", () => {
  setPacks(packs);
  const at = { x: 0, z: 0, rotation: 0, variant: null, entity: null, power: null };
  for (const key of [...Object.keys(WORDS), "outdoor:rattan_glass_coffee_table_small"]) {
    const [pack, id] = key.split(":");
    const [w, d, h] = packs.find((p) => p.id === `amluto.${pack}`)!.items.find((i) => i.id === id)!.size;
    const [solid, glass] = [new GeoBuffer(), new GeoBuffer()];
    pushFurniture(solid, new LineBuffer(), glass, { id: "x", type: `pack:amluto.${key}`, w, d, h, ...at } as unknown as Furniture, 0, true);
    assert.ok(solid.count > 12 && solid.count < 6000, `${key}: ${solid.count} triangles`);
    for (let i = 0; i < solid.p.length; i += 3) {
      const [x, y, z] = [solid.p[i], solid.p[i + 1], solid.p[i + 2]];
      assert.ok(Math.abs(x) <= w / 2 + 0.03 && Math.abs(z) <= d / 2 + 0.03 && y >= -0.002 && y <= h + 0.01, `${key}: a corner at ${x.toFixed(3)} ${y.toFixed(3)} ${z.toFixed(3)} is outside ${w} x ${d} x ${h}`);
    }
    if (process.env.COUNT) console.log(key, solid.count, glass.count);
  }
});

test("the small rattan table's top is a pane one looks through (#708)", () => {
  const item = packs.find((p) => p.id === "amluto.outdoor")!.items.find((i) => i.id === "rattan_glass_coffee_table_small")!;
  const pane = item.parts!.find((p) => p.color === "glass")!;
  const covered = item.parts!.filter((p) => p !== pane && p.y > 0.5 && p.w > 0.5 && p.d > 0.5);
  assert.deepEqual(covered, [], "nothing solid lies under the glass near the top");
});
