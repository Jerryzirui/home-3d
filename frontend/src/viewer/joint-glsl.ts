/** GLSL: a joint of width w every P along x, filtered by the pixel's footprint and faded to its mean far away (surface-pattern.ts `jointCover`); shared by the patterns and the wall tiles. */
export const JOINT_GLSL = `// a joint of width w every P along x, filtered by the pixel footprint fw, faded to its mean when the period gets small
float fp3dJoint(float x, float P, float w, float fw) {
  float d = abs(fract(x / P + 0.5) - 0.5) * P;
  float f = max(fw, 1e-5);
  float line = clamp((0.5 * (w + f) - d) / f, 0.0, 1.0) * min(1.0, w / f);
  return mix(line, min(1.0, w / P), smoothstep(0.25, 0.75, f / P));
}
`;
