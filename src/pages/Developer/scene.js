// A metal payment card, drawn once and then only when it moves, so it costs nothing while it stands still.
import gsap from "gsap";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import * as THREE from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";

/** A picture drawn in code, for print and engraving. */
function picture(width, height, paint, color = true) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d"), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;
  return texture;
}

/** A flat sheet with round corners, for a label or a printed face. */
function sheet(width, height, radius, material) {
  const [x, y, r] = [width / 2, height / 2, radius];
  const shape = new THREE.Shape();
  shape.moveTo(-x + r, -y);
  shape.lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  shape.lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  shape
    .lineTo(-x, -y + r)
    .absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  const geometry = new THREE.ShapeGeometry(shape, 12);
  const at = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < at.count; i++)
    uv.setXY(i, at.getX(i) / width + 0.5, at.getY(i) / height + 0.5);
  return new THREE.Mesh(geometry, material);
}

/** Fine lines in one direction, as on brushed metal. */
const brushed = (along) =>
  picture(
    1024,
    1024,
    (c, w, h) => {
      c.fillStyle = "#808080";
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 5000; i++) {
        const light = Math.random() > 0.5 ? 255 : 0;
        c.fillStyle = `rgba(${light},${light},${light},${Math.random() * 0.07})`;
        const [length, place, start] = [
          200 + Math.random() * 800,
          Math.random() * w,
          Math.random() * w - 300,
        ];
        if (along === "x") c.fillRect(start, place, length, 1);
        else c.fillRect(place, start, 1, length);
      }
    },
    false,
  );

const REST = { x: -0.12, y: 0.42, z: 0.07 };
const LIGHT = { lamp: 0.8, room: 0.6 };
/** The part that has to fit in the picture. Without one, all of it. */
const SPAN = null;

/** A metal payment card in the colours of the chosen theme. It has a name on it, and no number. */
function build() {
  const theme = getComputedStyle(document.body);
  const [from, to] = [
    theme.getPropertyValue("--primary-dark").trim() || "#6D28D9",
    theme.getPropertyValue("--secondary").trim() || "#EC4899",
  ];
  const [width, height, radius] = [3.37, 2.125, 0.125];
  const card = new THREE.Group();
  const lines = brushed("x");

  const edge = new THREE.MeshPhysicalMaterial({
    color: "#c9ccd4",
    metalness: 1,
    roughness: 0.28,
  });
  const outline = sheet(width, height, radius, edge);
  const shape = outline.geometry.parameters.shapes;
  const plate = new THREE.ExtrudeGeometry(shape, {
    depth: 0.045,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 3,
    curveSegments: 16,
  });
  plate.translate(0, 0, -0.053);
  outline.geometry.dispose();
  card.add(new THREE.Mesh(plate, edge));

  const print = picture(2048, 1291, (c, w, h) => {
    const color = c.createLinearGradient(0, h, w, 0);
    color.addColorStop(0, "#14121f");
    color.addColorStop(0.55, from);
    color.addColorStop(1, to);
    c.fillStyle = color;
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#ffffff";
    c.font = "700 118px Poppins, sans-serif";
    c.fillText("Spendly", 130, 215);
    c.font = "600 104px Poppins, sans-serif";
    c.fillText("Pranay Kumar Vonamala", 130, h - 220);
    c.font = "500 62px Poppins, sans-serif";
    c.fillText("Developer, Hyderabad", 130, h - 120);
  });
  const face = sheet(
    width - 0.012,
    height - 0.012,
    radius,
    new THREE.MeshPhysicalMaterial({
      map: print,
      metalness: 0.55,
      roughness: 0.42,
      roughnessMap: lines,
      bumpMap: lines,
      bumpScale: 0.4,
      clearcoat: 0.6,
      clearcoatRoughness: 0.18,
    }),
  );
  face.position.z = 0.002;
  card.add(face);

  const contacts = picture(512, 400, (c, w, h) => {
    c.fillStyle = "#e3bd6a";
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "#6d4f16";
    c.lineWidth = 7;
    c.strokeRect(170, 110, 172, 180);
    c.beginPath();
    for (const y of [110, 200, 290]) {
      c.moveTo(0, y);
      c.lineTo(170, y);
      c.moveTo(342, y);
      c.lineTo(w, y);
    }
    c.moveTo(256, 0);
    c.lineTo(256, 110);
    c.moveTo(256, 290);
    c.lineTo(256, h);
    c.stroke();
  });
  const chip = sheet(
    0.46,
    0.36,
    0.06,
    new THREE.MeshStandardMaterial({
      map: contacts,
      metalness: 1,
      roughness: 0.26,
    }),
  );
  chip.position.set(-1.24, 0.16, 0.006);
  card.add(chip);
  return card;
}

/** Follows the scroll of the page and turns the object towards the pointer. Returns the way to stop. */
export function startScene(page, canvas, hdr) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stops = [];

  if (!still) {
    // The page scrolls in the window or in a pane around it, depending on the screen
    let pane = page.parentElement;
    while (
      pane &&
      !(
        /auto|scroll/.test(getComputedStyle(pane).overflowY) &&
        pane.scrollHeight > pane.clientHeight + 1
      )
    )
      pane = pane.parentElement;
    const lenis = new Lenis({
      autoRaf: false,
      lerp: 0.11,
      ...(pane && pane !== document.body && pane !== document.documentElement
        ? { wrapper: pane, content: page }
        : {}),
    });
    const step = (time) => lenis.raf(time * 1000);
    gsap.ticker.lagSmoothing(0);
    gsap.ticker.add(step);
    stops.push(() => {
      gsap.ticker.remove(step);
      lenis.destroy();
    });
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
    });
  } catch {
    return () => stops.forEach((stop) => stop()); // the page says everything in words too
  }
  renderer.setPixelRatio(2); // the lettering has to be sharp on every screen
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 100);
  const lamp = new THREE.DirectionalLight("#ffffff", LIGHT.lamp);
  lamp.position.set(-3, 5, 6);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.radius = 4;
  lamp.shadow.bias = -0.0005;
  scene.add(lamp);

  let gone = false;
  let shown = true;
  let changed = false;
  const change = () => {
    changed = true;
  };
  const draw = () => {
    if (!changed || !shown || !scene.environment) return;
    changed = false;
    renderer.render(scene, camera);
  };
  gsap.ticker.add(draw);

  const turn = new THREE.Group();
  const lean = new THREE.Group();
  turn.add(lean);
  scene.add(turn);
  const size = { width: 1, height: 1 };

  const fit = () => {
    const { clientWidth: w, clientHeight: h } = canvas.parentElement;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const half = Math.tan((camera.fov * Math.PI) / 360);
    camera.position.z =
      Math.max(size.height / half, size.width / half / camera.aspect) * 0.58 +
      0.6;
    camera.updateProjectionMatrix();
    change();
  };
  const resize = new ResizeObserver(fit);
  resize.observe(canvas.parentElement);
  const watch = new IntersectionObserver(([entry]) => {
    shown = entry.isIntersecting;
  });
  watch.observe(canvas);

  const motion = gsap.context(() => {});
  const environment = new HDRLoader().loadAsync(hdr);
  Promise.all([environment, document.fonts.ready])
    .then(([light]) => {
      if (gone) {
        light.dispose();
        return;
      }
      light.mapping = THREE.EquirectangularReflectionMapping;
      scene.environment = light;
      scene.environmentIntensity = LIGHT.room;
      const object = build();
      object.traverse((part) => {
        if (part instanceof THREE.Mesh) {
          part.castShadow = true;
          part.receiveShadow = true;
        }
      });
      lean.add(object);
      const box =
        SPAN ??
        new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
      size.width = box.x;
      size.height = box.y;
      turn.rotation.set(REST.x, REST.y, REST.z);
      fit();
      canvas.classList.add("is-ready");
      if (still) return;
      motion.add(() => {
        gsap.from(turn.rotation, {
          y: REST.y - 1.5,
          x: REST.x + 0.25,
          duration: 1.8,
          ease: "power3.out",
          onUpdate: change,
        });
      });
    })
    .catch((error) => console.warn("The 3D view is not available", error));

  const toX = gsap.quickTo(lean.rotation, "x", {
    duration: 0.7,
    ease: "power3.out",
    onUpdate: change,
  });
  const toY = gsap.quickTo(lean.rotation, "y", {
    duration: 0.7,
    ease: "power3.out",
    onUpdate: change,
  });
  const point = (event) => {
    if (still || event.pointerType !== "mouse") return;
    toY((event.clientX / window.innerWidth - 0.5) * 0.5);
    toX((event.clientY / window.innerHeight - 0.5) * 0.3);
  };
  window.addEventListener("pointermove", point, { passive: true });

  stops.push(() => {
    gone = true;
    window.removeEventListener("pointermove", point);
    gsap.ticker.remove(draw);
    gsap.killTweensOf(lean.rotation);
    motion.revert();
    resize.disconnect();
    watch.disconnect();
    scene.environment?.dispose();
    scene.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      part.geometry.dispose();
      for (const material of [part.material].flat()) {
        for (const map of [
          material.map,
          material.roughnessMap,
          material.metalnessMap,
          material.bumpMap,
        ])
          map?.dispose();
        material.dispose();
      }
    });
    renderer.dispose();
  });
  return () => stops.forEach((stop) => stop());
}
