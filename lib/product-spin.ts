import {
  ACESFilmicToneMapping, CanvasTexture, CircleGeometry,
  DirectionalLight, Group, HemisphereLight,
  LatheGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial,
  PerspectiveCamera, PMREMGenerator, RepeatWrapping, Scene, SRGBColorSpace, Texture, Vector2,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { CAN_BACK_ARTWORK, canFrontArtwork, MOTION_LOGO } from "./brand";

export interface ProductSpinViewer {
  turnTo: (degrees: number) => void;
  dispose: () => void;
}

const colors: Record<string, string> = {
  blue: "#00b5ed", mint: "#64dfb4", mango: "#ff8c0a",
};
const artworkPromises = new Map<string, Promise<HTMLImageElement>>();
function loadArtwork(src: string) {
  const cached = artworkPromises.get(src);
  if (cached) return cached;
  const pending = new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => { artworkPromises.delete(src); reject(new Error("Container artwork unavailable")); };
    image.src = src;
  });
  artworkPromises.set(src, pending);
  return pending;
}

// The video shows spot-gloss black varnish, not metallic silver foil. Give only
// those three printed slashes a smoother finish, preserving the matte wordmark.
function makeLabelRoughness(artwork: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.drawImage(artwork, 0, 0, 1024, 1024);
  const pixels = ctx.getImageData(0, 0, 1024, 1024);
  for (let y = 0; y < 1024; y++) {
    const t = (y / 1024 - 0.19) / 0.45;
    const left = 0.363 - t * 0.134;
    for (let x = 0; x < 1024; x++) {
      const offset = (y * 1024 + x) * 4;
      const stripe = (x / 1024 - left) / 0.16;
      const inSlash = t >= 0 && t <= 1 && stripe >= 0 && stripe < 3 && stripe % 1 <= 0.6;
      const ink = Math.max(pixels.data[offset], pixels.data[offset + 1], pixels.data[offset + 2]);
      const roughness = inSlash && ink < 170 ? 64 : 208;
      pixels.data[offset] = pixels.data[offset + 1] = pixels.data[offset + 2] = roughness;
      pixels.data[offset + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  const texture = new CanvasTexture(canvas);
  return texture;
}

// Fine molded-plastic grain changes the highlights without adding painted dirt.
function makeSurfaceGrain() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  const pixels = ctx.createImageData(128, 128);
  let seed = 2749;
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const value = 105 + (seed >>> 26);
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value;
    pixels.data[i + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(12, 12);
  return texture;
}

// A continuous wrap based on the side panels in IMG_2924/IMG_2925. It is
// rendered as print on the cylinder, so it stays sharp at every viewing angle.
function makeSideTexture(label: string, accent: string, font: string, logo: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = 4096;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.scale(2, 2);
  ctx.fillStyle = "#111315";
  ctx.fillRect(0, 0, 2048, 256);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 20, 2048, 58);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const text = (value: string, x: number, y: number, size: number, color = "#f4f5f6") => {
    ctx.font = `700 ${size}px ${font}`;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  };
  text(label.toUpperCase(), 380, 50, 28);
  text(label.toUpperCase(), 1405, 50, 28);
  const { x, y, width, height } = MOTION_LOGO.bounds;
  ctx.drawImage(logo, x, y, width, height, 55, 114, 445, 445 * height / width);
  text("ZERO NICOTINE. ZERO TOBACCO.", 780, 136, 24, "#46c4ee");
  text("NOOTROPIC PERFORMANCE POUCHES", 780, 180, 23);
  text("ALWAYS", 1208, 164, 51);
  text("FORWARD", 1460, 164, 51, "#46c4ee");
  ctx.drawImage(logo, x, y, width, height, 1655, 123, 333, 333 * height / width);
  // The label's actual join, kept narrow enough to read as a manufacturing seam.
  ctx.fillStyle = "#090b0d";
  ctx.fillRect(2044, 0, 4, 256);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export async function createProductSpin(
  host: HTMLDivElement,
  label: string,
  theme: string,
  signal: AbortSignal,
  onFailure: () => void,
  view: "can" | "label" = "can",
  frontFacing = false,
): Promise<ProductSpinViewer | null> {
  const flavor = theme in colors ? theme : "blue";
  const [logo, backLabel, frontLabel] = await Promise.all([
    loadArtwork(MOTION_LOGO.src),
    loadArtwork(CAN_BACK_ARTWORK),
    loadArtwork(canFrontArtwork(flavor)),
    document.fonts.ready,
  ]);
  if (signal.aborted) return null;
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.setClearColor(0, 0);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;
  renderer.domElement.setAttribute("aria-hidden", "true");

  // A small local studio map supplies real reflections without an HDR download.
  const studio = new RoomEnvironment();
  const pmrem = new PMREMGenerator(renderer);
  let reflections;
  try {
    reflections = pmrem.fromScene(studio, 0.02, 0.1, 100, { size: 128 });
  } catch (error) {
    renderer.dispose(); renderer.forceContextLoss();
    throw error;
  } finally {
    studio.dispose(); pmrem.dispose();
  }

  const scene = new Scene();
  scene.environment = reflections.texture;
  scene.environmentIntensity = 0.45;
  const camera = new PerspectiveCamera(32, 1, 0.1, 30);
  camera.position.z = 4.7;
  scene.add(new HemisphereLight(0xffffff, 0x354253, 0.5));
  const key = new DirectionalLight(0xffffff, 1.35);
  key.position.set(-3, 4, 5); scene.add(key);
  const fill = new DirectionalLight(0xc9e9ff, 0.35);
  fill.position.set(4, 0, 3); scene.add(fill);
  const rim = new DirectionalLight(0xffffff, 1.1);
  rim.position.set(1, 3, -4); scene.add(rim);

  const can = new Group();
  const tilt = new Group();
  const straightOn = frontFacing || view === "label";
  tilt.rotation.set(straightOn ? 0 : -0.12, 0, straightOn ? 0 : theme === "mint" ? 0.13 : -0.13);
  tilt.add(can); scene.add(tilt);
  const accent = colors[flavor];
  const font = getComputedStyle(document.documentElement).getPropertyValue("--font-display").trim() || getComputedStyle(host).fontFamily;
  const backTexture = new Texture(backLabel);
  backTexture.colorSpace = SRGBColorSpace;
  backTexture.anisotropy = 4;
  backTexture.needsUpdate = true;
  const frontTexture = new Texture(frontLabel);
  frontTexture.colorSpace = SRGBColorSpace;
  frontTexture.needsUpdate = true;
  const roughness = makeLabelRoughness(frontLabel);
  const grain = makeSurfaceGrain();
  const sideTexture = makeSideTexture(label, accent, font, logo);
  const textures = [frontTexture, sideTexture, backTexture, roughness, grain];
  const anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  for (const texture of textures) {
    texture.anisotropy = anisotropy;
    texture.needsUpdate = true;
  }
  const front = new MeshPhysicalMaterial({
    map: frontTexture, roughnessMap: roughness, roughness: 1, metalness: 0,
    bumpMap: grain, bumpScale: 0.00008, envMapIntensity: 0.4,
    specularIntensity: 0.45,
  });
  const band = new MeshPhysicalMaterial({
    map: sideTexture, roughness: 0.55, metalness: 0,
    clearcoat: 0.12, clearcoatRoughness: 0.5,
    bumpMap: grain, bumpScale: 0.0002, envMapIntensity: 0.6,
  });
  // The clean artwork is already matte. Preserve its fine print directly,
  // with no contrast shader or extra render pass that can thin the lettering.
  const back = view === "label"
    ? new MeshBasicMaterial({ map: backTexture, toneMapped: false })
    : new MeshStandardMaterial({ map: backTexture, roughness: 0.84, metalness: 0, envMapIntensity: 0.3 });
  const materials = [front, band, back];

  // One continuous shell: the face edges round into the sidewall with the same
  // finish and printing, without a separate lid band, groove or raised rim.
  const halfDepth = 0.25, cornerRadius = 0.035, faceRadius = 1 - cornerRadius;
  const profile = [new Vector2(0, -halfDepth), new Vector2(faceRadius, -halfDepth)];
  for (let step = 1; step <= 8; step++) {
    const angle = step / 8 * Math.PI / 2;
    profile.push(new Vector2(faceRadius + cornerRadius * Math.sin(angle), -halfDepth + cornerRadius * (1 - Math.cos(angle))));
  }
  profile.push(new Vector2(1, halfDepth - cornerRadius));
  for (let step = 1; step <= 8; step++) {
    const angle = step / 8 * Math.PI / 2;
    profile.push(new Vector2(faceRadius + cornerRadius * Math.cos(angle), halfDepth - cornerRadius + cornerRadius * Math.sin(angle)));
  }
  profile.push(new Vector2(0, halfDepth));
  const shellGeometry = new LatheGeometry(profile, 128);
  // Map by physical depth so the side artwork continues across the curved
  // shoulders without being stretched by their extra geometry segments.
  const positions = shellGeometry.getAttribute("position");
  const uv = shellGeometry.getAttribute("uv");
  for (let index = 0; index < positions.count; index++) {
    uv.setY(index, (positions.getY(index) + halfDepth) / (halfDepth * 2));
  }
  const shell = new Mesh(shellGeometry, band);
  shell.rotation.x = Math.PI / 2;
  can.add(shell);
  const face = new Mesh(new CircleGeometry(faceRadius, 128), front);
  face.position.z = 0.2502; can.add(face);
  const reverse = new Mesh(new CircleGeometry(0.946, 128), back);
  // The physical back sticker is upside down relative to the front. Use the
  // upright original label here: a vertical-axis half turn keeps its text upright.
  reverse.rotation.y = Math.PI;
  reverse.position.z = -0.251;
  can.add(reverse);

  host.appendChild(renderer.domElement);
  let disposed = false;
  let frame = 0;
  let visible = true;
  const baseYaw = frontFacing ? 0 : -0.38;
  let current = view === "label" ? 180 - baseYaw * 180 / Math.PI : 0;
  let target = current;
  let previousTime = 0;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const render = (time: number) => {
    frame = 0;
    if (disposed || !visible || document.hidden) return;
    const elapsed = Math.min(64, previousTime ? time - previousTime : 16);
    previousTime = time;
    current = reduced.matches ? target : current + (target - current) * (1 - Math.exp(-elapsed / 70));
    if (Math.abs(target - current) < 0.03) current = target;
    can.rotation.y = (current * Math.PI / 180) + baseYaw;
    try { renderer.render(scene, camera); } catch { onFailure(); return; }
    if (current !== target) frame = requestAnimationFrame(render);
  };
  const requestRender = () => {
    if (!frame && !disposed && visible && !document.hidden) {
      previousTime = 0;
      frame = requestAnimationFrame(render);
    }
  };
  const resize = () => {
    const width = host.clientWidth, height = host.clientHeight;
    if (!width || !height) return;
    // Supersample even 1× previews, retain Retina detail, and bound GPU work.
    // Rendering remains on demand, so an idle can does not run an animation loop.
    const pixelRatio = Math.min(
      Math.max(window.devicePixelRatio || 1, width <= 700 ? 3 : 2),
      3,
      Math.sqrt(3_000_000 / (width * height)),
    );
    renderer.setDrawingBufferSize(width, height, pixelRatio);
    camera.aspect = width / height;
    camera.position.z = camera.aspect < 0.9 ? 5.0 : view === "label" ? 4.35 : 4.7;
    camera.updateProjectionMatrix(); requestRender();
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  window.addEventListener("resize", resize);
  const visibilityObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) requestRender();
    else { cancelAnimationFrame(frame); frame = 0; }
  });
  visibilityObserver.observe(host);
  const onVisibility = () => {
    if (document.hidden) { cancelAnimationFrame(frame); frame = 0; }
    else requestRender();
  };
  const onContextLost = (event: Event) => {
    event.preventDefault(); cancelAnimationFrame(frame); frame = 0; onFailure();
  };
  renderer.domElement.addEventListener("webglcontextlost", onContextLost);
  document.addEventListener("visibilitychange", onVisibility);
  reduced.addEventListener("change", requestRender);
  resize();
  return {
    turnTo(degrees) { if (view === "label") return; target = degrees; requestRender(); },
    dispose() {
      disposed = true; cancelAnimationFrame(frame);
      resizeObserver.disconnect(); visibilityObserver.disconnect();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
      reduced.removeEventListener("change", requestRender);
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      can.traverse((object) => { if (object instanceof Mesh) object.geometry.dispose(); });
      materials.forEach((material) => material.dispose());
      textures.forEach((texture) => texture.dispose());
      reflections.dispose();
      renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
    },
  };
}
