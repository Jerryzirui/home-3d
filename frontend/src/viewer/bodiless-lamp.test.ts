// A light on its own whose icon never shows (#921): no lamp is drawn for it, the lamps beside it stay.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Mesh, MeshBasicMaterial } from "three";
import { newFloor } from "../model.ts";
import { bodiless } from "./hangs.ts";
import { FloorplanViewer, type DeviceMarker } from "./viewer3d.ts";

const light = (id: string, more: Partial<DeviceMarker> = {}) => ({ id, floorId: "f", roomId: "a", x: 1, z: 1, y: 2.4, lamp: "ceiling", glow: { level: 1, color: [1, 1, 1] }, ...more }) as unknown as DeviceMarker;

function drawn(devices: DeviceMarker[]): { lamps: string[]; triangles: number; glows: number } {
  const mesh = () => new Mesh(undefined, new MeshBasicMaterial());
  const fv = { floor: newFloor("f", "", 0), geo: { walls2d: [], wallBuckets: [], buckets: [], openings: [] }, lampMesh: mesh(), haloMesh: mesh(), coneMesh: mesh(), lampShapeSig: "", lampColorSig: "" } as any;
  const v = Object.assign(Object.create(FloorplanViewer.prototype), { usePalette() {}, paintCameraLooks() {}, glowOf: (d: DeviceMarker) => d.glow, flashes: new Map(), devices, wallMode: "auto", theme: "realistic" });
  Object.defineProperty(v, "palette", { value: { natural: false } });
  v.buildLamps(fv);
  return { lamps: fv.lampTris.map((t: { id: string }) => t.id), triangles: (fv.lampMesh.geometry.getAttribute("position")?.count ?? 0) / 3, glows: fv.haloMesh.geometry.getAttribute("position")?.count ?? 0 };
}

test("a light group set to never show draws no lamp body, a lamp beside it does", () => {
  const shown = drawn([light("light.group"), light("light.spot", { x: 2 })]);
  assert.deepEqual(shown.lamps, ["light.group", "light.spot"]);
  const hidden = drawn([light("light.group", { show: "never" }), light("light.spot", { x: 2 })]);
  assert.deepEqual(hidden.lamps, ["light.spot"]);
  assert.equal(hidden.triangles, shown.triangles / 2);
  assert.equal(hidden.glows, 1, "no glow in the air either");
});

test("a lamp that is furniture is drawn whatever its icon does, and so is a camera", () => {
  assert.equal(bodiless(light("light.a", { show: "never", furnitureId: "lamp" })), false);
  assert.equal(bodiless(light("camera.a", { show: "never", lamp: null, model: "camera_wall" })), false);
  assert.equal(bodiless(light("light.a", { show: "always" })), false);
  assert.equal(bodiless(light("light.a")), false);
});
