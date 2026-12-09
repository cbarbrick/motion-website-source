import {
  ACESFilmicToneMapping, CanvasTexture, CircleGeometry,
  DirectionalLight, Group, HemisphereLight,
  LatheGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial,
  PerspectiveCamera, PMREMGenerator, RepeatWrapping, RingGeometry, Scene, SRGBColorSpace, Texture, Vector2,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { CAN_BACK_ARTWORK, MOTION_LOGO } from "./brand";

export interface ProductSpinViewer {
  turnTo: (degrees: number) => void;
  reset: () => void;
  dispose: () => void;
}

const colors: Record<string, string> = {
  blue: "#00bfea", mint: "#64cbb0", mango: "#ff920a",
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

// Rectify the reference lid using its printed rectangle and circular rim.
// The homogeneous denominator removes the photo's existing perspective before
// the scene camera applies the current viewing angle. Radial subdivisions keep
// the projective texture mapping smooth across the whole face, not just its edge.
function photographicLidGeometry(radius: number) {
  const geometry = new RingGeometry(0, radius, 160, 48);
  const positions = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < positions.count; i++) {
    // Calibration is to the inner printed circle. Extending the mesh beyond
    // it also retains the supplied photograph's molded rim and opening slot.
    const x = positions.getX(i) / 0.88, y = positions.getY(i) / 0.88;
    const denominator = 0.0296918986 * x + 0.0265413324 * y + 1;
    const sourceX = (425.10805120 * x - 80.72173453 * y + 723.34644546) / denominator;
    const sourceY = (-20.86611492 * x - 421.92574622 * y + 506.27925378) / denominator;
    uv.setXY(i, sourceX / 1363, 1 - sourceY / 1154);
  }
  return geometry;
}

// Keep the edge smooth; the supplied front photograph already contains the
// real opening detail, without a second modeled cut interrupting the band.
function withFlushLidSeam(geometry: LatheGeometry) {
  const positions = geometry.getAttribute("position");
  geometry.computeVertexNormals();
  // Hidden end caps must not bend the visible wall normals at the lid seam.
  const normals = geometry.getAttribute("normal");
  for (let i = 0; i < positions.count; i++) {
    if (Math.abs(positions.getY(i) - 0.228) > 0.00001) continue;
    const nx = normals.getX(i), nz = normals.getZ(i), length = Math.hypot(nx, nz);
    if (length > 0) normals.setXYZ(i, nx / length, 0, nz / length);
  }
  return geometry;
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
function makeSideTexture(accent: string, font: string, logo: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = 4096;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.scale(2, 2);
  ctx.fillStyle = "#101112";
  ctx.fillRect(0, 0, 2048, 256);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 12, 2048, 56);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const text = (value: string, x: number, y: number, size: number, color = "#f4f5f6") => {
    ctx.font = `700 ${size}px ${font}`;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  };
  const { x, y, width, height } = MOTION_LOGO.bounds;
  // The supplied can wrap uses a white wordmark and white slashes.
  ctx.filter = "brightness(0) invert(1)";
  ctx.drawImage(logo, x, y, width, height, 55, 114, 445, 445 * height / width);
  ctx.filter = "none";
  text("ZERO NICOTINE. ZERO TOBACCO.", 780, 136, 24, "#46c4ee");
  text("NOOTROPIC PERFORMANCE POUCHES", 780, 180, 23);
  text("ALWAYS", 1208, 164, 51);
  text("FORWARD", 1460, 164, 51, "#46c4ee");
  ctx.filter = "brightness(0) invert(1)";
  ctx.drawImage(logo, x, y, width, height, 1655, 123, 333, 333 * height / width);
  ctx.filter = "none";
  // The label's actual join, kept narrow enough to read as a manufacturing seam.
  ctx.fillStyle = "#090b0d";
  ctx.fillRect(2044, 0, 4, 256);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.offset.x = 0.5;
  return texture;
}

export async function createProductSpin(
  host: HTMLDivElement,
  _label: string,
  theme: string,
  signal: AbortSignal,
  onFailure: () => void,
  view: "can" | "label" = "can",
  frontFacing = false,
): Promise<ProductSpinViewer | null> {
  const flavor = theme in colors ? theme : "blue";
  const font = getComputedStyle(host).fontFamily;
  const [logo, backLabel, photograph] = await Promise.all([
    loadArtwork(MOTION_LOGO.src),
    loadArtwork(CAN_BACK_ARTWORK),
    loadArtwork(`/black-friday/campaign/shop-cans/${flavor}-transparent-2026-11-06.png`),
    document.fonts.load(`700 24px ${font}`),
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
  // A longer lens matches the supplied product renders without exaggerating
  // the size difference between the near and far edges of the printed lid.
  const cameraScale = Math.tan(16 * Math.PI / 180) / Math.tan(6 * Math.PI / 180);
  const camera = new PerspectiveCamera(12, 1, 0.1, 50);
  camera.position.z = 4.7 * cameraScale;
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
  // Match the supplied renders: the left sidewall and lower edge are visible.
  tilt.rotation.set(straightOn ? 0 : -0.253347, 0, straightOn ? 0 : 0.218633);
  tilt.add(can); scene.add(tilt);
  const accent = colors[flavor];
  const backTexture = new Texture(backLabel);
  backTexture.colorSpace = SRGBColorSpace;
  backTexture.anisotropy = 4;
  backTexture.needsUpdate = true;
  const frontTexture = new Texture(photograph);
  frontTexture.colorSpace = SRGBColorSpace;
  frontTexture.needsUpdate = true;
  const grain = makeSurfaceGrain();
  const sideTexture = makeSideTexture(accent, font, logo);
  const textures = [frontTexture, sideTexture, backTexture, grain];
  const anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  for (const texture of textures) {
    texture.anisotropy = anisotropy;
    texture.needsUpdate = true;
  }
  const front = new MeshBasicMaterial({ map: frontTexture, toneMapped: false });
  const plastic = new MeshPhysicalMaterial({
    color: "#101112", roughness: 0.55, metalness: 0,
    clearcoat: 0.12, clearcoatRoughness: 0.5,
    bumpMap: grain, bumpScale: 0.0002, envMapIntensity: 0.6,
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
  const materials = [front, band, back, plastic];

  // Carry the wall up to a thin lid edge, rather than adding a raised collar.
  // The small bevel stays inside the body's diameter and has matching finish.
  const bodyProfile = [
    new Vector2(0, -0.3), new Vector2(0.94, -0.3),
    new Vector2(0.974, -0.292), new Vector2(0.99, -0.272),
    new Vector2(0.994, -0.242), new Vector2(0.994, 0.166),
    new Vector2(0.994, 0.186), new Vector2(0.994, 0.206),
    new Vector2(0.994, 0.22), new Vector2(0.994, 0.228),
    new Vector2(0, 0.228),
  ];
  const bodyGeometry = withFlushLidSeam(new LatheGeometry(bodyProfile, 320));
  const positions = bodyGeometry.getAttribute("position");
  const uv = bodyGeometry.getAttribute("uv");
  for (let i = 0; i < positions.count; i++) {
    uv.setY(i, (positions.getY(i) + 0.3) / 0.528);
  }
  const shell = new Mesh(bodyGeometry, band);
  shell.rotation.x = Math.PI / 2;
  can.add(shell);
  const lidProfile = [
    new Vector2(0, 0.228), new Vector2(0.994, 0.228),
    new Vector2(0.994, 0.234), new Vector2(0.994, 0.24),
    new Vector2(0.992, 0.247), new Vector2(0.989, 0.252),
    new Vector2(0, 0.252),
  ];
  const lid = new Mesh(withFlushLidSeam(new LatheGeometry(lidProfile, 320)), plastic);
  lid.rotation.x = Math.PI / 2;
  can.add(lid);
  const face = new Mesh(photographicLidGeometry(0.989), front);
  face.position.z = 0.2524;
  can.add(face);
  const reverse = new Mesh(new CircleGeometry(0.946, 128), back);
  // The physical back sticker is upside down relative to the front. Use the
  // upright original label here: a vertical-axis half turn keeps its text upright.
  reverse.rotation.y = Math.PI;
  reverse.position.z = -0.301;
  can.add(reverse);

  host.appendChild(renderer.domElement);
  let disposed = false;
  let frame = 0;
  let visible = true;
  const baseYaw = frontFacing ? 0 : 0.456688;
  const startingAngle = view === "label" ? 180 - baseYaw * 180 / Math.PI : 0;
  let current = startingAngle;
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
    camera.position.z = (camera.aspect < 0.9 ? 5.0 : view === "label" ? 4.35 : 4.7) * cameraScale;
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
    reset() { current = target = startingAngle; requestRender(); },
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
