// The material of light cones, window light, the sun's patches and trails (#1114, #1115).

import { AdditiveBlending, CustomBlending, DoubleSide, DstColorFactor, MeshBasicMaterial, OneFactor, OneMinusDstColorFactor } from "three";

/**
 * Light cones, window light, the sun's patches and trails: light added to what lies below. They write premultiplied
 * colour and an alpha as strong as the brightest channel, so where they lie on nothing (the homely styles hide the
 * ground) the canvas shows light in every browser, not a black wedge or, as in desktop Chrome with alpha 0, nothing
 * (#1114). On natural materials they brighten like a screen instead of adding, so a light floor or terrace is not
 * burnt out to white (#1115); in the dark styles too, where a chosen white stands among dark walls (#927). Ported from NeonPlan 3D 3.4.1 (MIT, Mastershort).
 */
export function coneMaterial(screen: boolean): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: CustomBlending, blendSrc: screen ? OneMinusDstColorFactor : OneFactor, blendDst: OneFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneFactor, depthWrite: false, side: DoubleSide, forceSinglePass: true });
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <dithering_fragment>", "#include <dithering_fragment>\n  gl_FragColor = vec4(gl_FragColor.rgb * gl_FragColor.a, max(max(gl_FragColor.r, gl_FragColor.g), gl_FragColor.b) * gl_FragColor.a);");
  };
  m.customProgramCacheKey = () => "fp3d-cone";
  return m;
}

/** The cones' blending follows the style: added on the drawn looks, "screen" on natural materials and in the dark styles. */
export function coneLook(m: MeshBasicMaterial, screen: boolean): void {
  m.blendSrc = screen ? OneMinusDstColorFactor : OneFactor;
}

/**
 * How lamp light lies on floors and walls. The drawn looks add it (light glows on dark surfaces); the dark styles too, but
 * a surface takes the less of it the lighter it is ("screen"), so white tiles keep their joints (#927); real
 * materials are lit by it instead: the surface's own colour times (1 + light), so a coloured wall keeps its colour and
 * gets brighter, a wooden floor warmer, where added light washed them out to white. `lit`: how strongly (0: not so).
 */
export function lightOnSurfaces(m: MeshBasicMaterial, lit: number, dark: boolean): void {
  m.userData.lit = lit || 1;
  const blending = lit || dark ? CustomBlending : AdditiveBlending;
  const src = lit ? DstColorFactor : OneMinusDstColorFactor;
  if (m.blending !== blending || (blending === CustomBlending && m.blendSrc !== src)) {
    m.blending = blending;
    m.blendSrc = src;
    m.blendDst = OneFactor;
    m.needsUpdate = true;
  }
  fadeLight(m, m.opacity);
}

/**
 * The light on a floor that fades. Only added light follows the opacity: blending with the surface below leaves it out, so
 * the lamps of a see-through floor lit at full strength each surface behind the other. There the light itself fades, a
 * little faster than the floor: several surfaces lie over each other.
 */
export function fadeLight(m: MeshBasicMaterial, o: number): void {
  m.opacity = o;
  m.color.setScalar((m.userData.lit ?? 1) * (m.blending === AdditiveBlending ? 1 : o ** 1.5));
}
