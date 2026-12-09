import { ShaderMount, getShaderColorFromString } from "@paper-design/shaders";

/** Slow, broad color fields with soft shadow pockets and a fine, static grain.
 * Original artwork inspired by the user's ShaderGradient reference. Paper supplies
 * the canvas lifecycle; there are no metallic ridges, sharp bands, or logo masks.
 */
const softGradient = `#version 300 es
precision highp float;

uniform mediump vec2 u_resolution;
uniform float u_time;
uniform vec4 u_blue;
uniform vec4 u_mint;
uniform vec4 u_mango;
uniform float u_blueEnd;
uniform float u_mintEnd;
uniform float u_span;
out vec4 fragColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 s = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), s.x),
             mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), s.x), s.y);
}
float colorPool(vec2 uv, vec2 center, float sectionHeight) {
  vec2 distanceFromCan = (uv - center) * vec2(2.35, 1.65 / sectionHeight);
  return exp(-dot(distanceFromCan, distanceFromCan) * 1.4);
}
float flowingPool(vec2 uv, vec2 center, float sectionHeight, float phase, float narrow) {
  float t = u_time;
  // Move the color itself, with different paths for each flavor.
  center += vec2(
    mix(.16, .11, narrow) * sin(t * .48 + phase),
    sectionHeight * .11 * cos(t * .37 + phase)
  );
  vec2 local = (uv - center) / vec2(1., sectionHeight);
  vec2 flow = vec2(
    .075 * sin(local.y * 3.4 + t * .44 + phase),
    .065 * cos(local.x * 4.2 - t * .39 + phase)
  );
  return colorPool(uv + flow * vec2(1., sectionHeight), center, sectionHeight);
}
void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution;
  uv.y = 1. - uv.y;
  vec3 tint = mix(u_blue.rgb, u_mint.rgb, smoothstep(u_blueEnd - .10, u_blueEnd + .10, uv.y));
  tint = mix(tint, u_mango.rgb, smoothstep(u_mintEnd - .10, u_mintEnd + .10, uv.y));

  vec2 p = uv * vec2(1.55, u_span * 1.3);
  float t = u_time;
  float warp = noise(p * .85 + vec2(t * .12, -t * .09));
  p += .42 * vec2(sin(p.y * 1.8 + t * .24), cos(p.x * 1.9 - t * .21));
  float field = .55 * sin(p.x * 2.5 + p.y * 1.7 + warp * 1.5 + t * .28)
              + .45 * cos(p.y * 2.1 - p.x * 1.5 + warp - t * .23);
  float glow = smoothstep(-.36, .85, field);
  // Keep rich flavor color close to the product, with a soft black perimeter.
  // The three homepage pools overlap, so the joins never become hard cuts.
  float narrow = 1. - smoothstep(.95, 1.25, u_resolution.x * u_span / u_resolution.y);
  float focus;
  if (u_span > 1.5) {
    float right = mix(.69, .5, narrow);
    float left = mix(.31, .5, narrow);
    float vertical = mix(.5, .65, narrow);
    float bluePool = flowingPool(uv, vec2(right, u_blueEnd * vertical), u_blueEnd, 0., narrow);
    float mintPool = flowingPool(uv, vec2(left, u_blueEnd + (u_mintEnd - u_blueEnd) * vertical), u_mintEnd - u_blueEnd, 2.1, narrow);
    float mangoPool = flowingPool(uv, vec2(right, u_mintEnd + (1. - u_mintEnd) * vertical), 1. - u_mintEnd, 4.2, narrow);
    focus = min(1., bluePool + mintPool + mangoPool);
  } else {
    focus = colorPool(uv, vec2(mix(.38, .5, narrow), .53), 1.);
  }
  float intensity = (.38 + glow * .62) * focus;
  vec3 color = mix(vec3(.012, .018, .025), tint, pow(intensity, 1.12));
  float softLight = smoothstep(.68, 1., field) * .07 * focus;
  color = mix(color, mix(tint, vec3(1.), .12), softLight);
  // Grain is anchored to the surface, never flickering with animation time.
  color += (hash(gl_FragCoord.xy) - .5) * .026;
  fragColor = vec4(max(color, vec3(0.)), 1.);
}`;

export const FLAVOR_GRADIENT_SPEED = 0.16;
// Broad, visible movement across the collection, with roughly 19-second sweeps.
export const HOME_FLAVOR_GRADIENT_SPEED = 0.7;

export function createFlavorLiquid(
  host: HTMLElement,
  reduced: boolean,
  color?: string,
  speed = FLAVOR_GRADIENT_SPEED,
) {
  return new ShaderMount(
    host,
    softGradient,
    {
      u_blue: getShaderColorFromString(color ?? "#00beff"),
      u_mint: getShaderColorFromString(color ?? "#38f5a1"),
      u_mango: getShaderColorFromString(color ?? "#ff942f"),
      u_blueEnd: 1 / 3,
      u_mintEnd: 2 / 3,
      u_span: color ? 1 : 3,
    },
    { alpha: false, antialias: false, powerPreference: "low-power" },
    reduced ? 0 : speed,
    22000,
    1,
    700000,
  );
}
