// The joints between the tiles of a wall (#923), drawn by the shader on the triangles wall-tiles.ts laid.

import { MeshBasicMaterial } from "three";
import { pulled } from "./depth.ts";
import { makeFoldable, type FoldMasks } from "./fold.ts";
import { JOINT_GLSL } from "./joint-glsl.ts";
import { themed, type ThemeUniform } from "./theme.ts";

/** The joints' material: the walls' own (it folds, takes the look and lights like them), see-through but on the grid. */
export function jointMaterial(mask: FoldMasks, theme: ThemeUniform): MeshBasicMaterial {
  const m = makeFoldable(new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, ...pulled(1, -3) }), mask, "solid");
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    before.call(m, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 tile;\nvarying vec4 vFp3dTile;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvFp3dTile = vec4(uv, tile);");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec4 vFp3dTile;\n${JOINT_GLSL}`)
      .replace("#include <alphamap_fragment>", `#include <alphamap_fragment>
{
  vec2 fp3dT = vFp3dTile.zw;
  vec2 fp3dFw = fwidth(vFp3dTile.xy);
  float fp3dW = clamp(min(fp3dT.x, fp3dT.y) * 0.03, 0.002, 0.006);
  diffuseColor.a *= max(fp3dJoint(vFp3dTile.x, fp3dT.x, fp3dW, fp3dFw.x), fp3dJoint(vFp3dTile.y, fp3dT.y, fp3dW, fp3dFw.y));
}`);
  };
  m.customProgramCacheKey = () => `${key}-joints`;
  return Object.assign(themed(m, theme, false, 1), { defines: { FP3D_WALL: "" } });
}
