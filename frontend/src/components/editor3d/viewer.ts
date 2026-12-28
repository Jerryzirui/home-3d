// The parts of the 3D viewer (viewer/viewer3d.ts) the editor works with, reached at run time, as the other lazy layers
// do (person-dots-layer.ts, fun/pets.ts). three.js comes from the 3D bundle (its `funLib`): this chunk has no copy of it.

import type * as THREE from "three";
import type { Floor } from "../../model.ts";
import type { Carry, EditHook } from "../../viewer/edit-hook.ts";
import type { ItemHit } from "../../viewer/item-hit.ts";

export type HouseLib = Pick<typeof THREE, "Group" | "Mesh" | "MeshBasicMaterial" | "Color" | "BufferGeometry" | "Float32BufferAttribute" | "Vector3" | "DoubleSide">;

export interface Tris {
  id: string;
  start: number;
  end: number;
}

/** A floor as it is drawn. */
export interface FloorDrawn {
  floor: Floor;
  group: THREE.Group;
  /** Its height now (it moves while floors stack). */
  y: number;
  /** The height it moves to. */
  ty: number;
  geo: {
    walls: THREE.BufferGeometry;
    lines: THREE.BufferGeometry;
    /** The walls' own triangles come first in `walls`. */
    wallTris?: number;
    furnitureTris: (Tris & { line?: [number, number]; shadow?: [number, number] })[];
  };
  wallMesh: THREE.Mesh;
  shadowMesh: THREE.Mesh;
  lampMesh: THREE.Mesh;
  framesMesh: THREE.Mesh;
  glassMesh: THREE.Mesh;
  blindsMesh: THREE.Mesh;
  screenMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  fridgeMesh: THREE.Mesh;
  rackLedMesh: THREE.Mesh;
  rackLedRanges: Map<string, { start: number; end: number }>;
  racks: { at: { f: { id: string } }; slab: THREE.Object3D[]; detail: THREE.Object3D[] | null }[];
  screenPics: Map<string, { mesh: THREE.Mesh }>;
  lampTris: Tris[];
  lampFurnTris: Tris[];
  frameTris: Tris[];
  glassTris: Tris[];
  blindTris: Tris[];
  mask: { standing: { value: number }; glass: { value: number } };
  roomPins: { pin: HTMLElement; cx: number; cz: number }[];
}

/** Where the camera looks and from where (viewer/controls.ts). */
export interface HouseView {
  target: THREE.Vector3;
  radius: number;
  phi: number;
  theta: number;
}

export interface HouseViewer {
  editHook: EditHook | null;
  camera: THREE.PerspectiveCamera;
  scene: THREE.Scene;
  host: HTMLElement;
  size: { w: number; h: number };
  floorMap: Map<string, FloorDrawn>;
  floorId: string | null;
  /** Where the last fit put the camera. */
  fitted: HouseView | null;
  wallMode: "auto" | "cut" | string;
  controls: { view: { radius: number }; readonly goal: HouseView; cancelGrab(): void; take(e: PointerEvent): void; nudge(act: "turnLeft" | "turnRight" | "up" | "down"): void };
  devices: { id: string; furnitureId?: string | null; x: number; z: number }[];
  labelsDirty: boolean;
  ghostIds: string[];
  live?: { parts?: Map<string, { furnitureId: string; group: THREE.Object3D }> };
  models?: { layer: { pickables(): THREE.Object3D[] } | null };
  getView(): HouseView;
  flyTo(view: HouseView, ms?: number): void;
  rayAt(x: number, y: number): THREE.Raycaster;
  /** The nearest item; or, id null, the solid wall before it (viewer/item-hit.ts). */
  itemAt(x: number, y: number): ItemHit<FloorDrawn> | null;
  /** Whose a point of the lit screens (or of another mesh of a floor) is; `y` above the floor. */
  furnitureNear(fv: FloorDrawn, mesh: THREE.Mesh, x: number, y: number, z: number): string | null;
  pick(x: number, y: number): { entity: string } | { floorId: string; roomId: string | null } | null;
  carry(fv: FloorDrawn, from: { x: number; z: number }, x: number, y: number, at?: number): Carry | null;
  /** The box round the chosen items is drawn anew where they stand (and asks the hook's ghost()). */
  moveGhost(): void;
  invalidate(moving?: boolean): void;
}
