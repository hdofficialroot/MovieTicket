import type { Seat } from "./seat-geometry";
import type { FilmScene, ScreenLayout, SeatTier } from "./types";

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { drawFilm } from "./film-scenes";
import { AISLE, eyeOf, layoutSeats, SEAT_PITCH } from "./seat-geometry";

/**
 * The auditorium, built to scale from a screen's layout, with a camera that can sit in any
 * seat. Plain three.js behind a small handle, so React only says which seat to sit in and
 * never re-renders at 60 fps.
 */
export type AuditoriumOptions = {
  imageUrl?: null | string;
  layout: ScreenLayout;
  onHover?: (seatId: null | string) => void;
  onPick?: (seatId: string) => void;
  scene: FilmScene;
  taken: ReadonlySet<string>;
};

export type Auditorium = {
  dispose: () => void;
  highlight: (seatId: null | string) => void;
  /** Whether the camera has left its opening position. */
  moved: () => boolean;
  select: (seatIds: readonly string[]) => void;
  /** Sits in a seat, or floats back above the room for `null`. */
  sitIn: (seatId: null | string) => void;
  setTaken: (taken: ReadonlySet<string>) => void;
};

type Pose = { fov: number; house: number; look: THREE.Vector3; position: THREE.Vector3 };

const TIER_COLOR: Record<SeatTier, string> = {
  standard: "#2f9aa8",
  premium: "#c02f3c",
  recliner: "#c4923a",
};

const FLIGHT_MS = 1500;
const FILM_WIDTH = 1024;
/** What a person takes in without turning their head, roughly. */
const SEATED_HORIZONTAL_FOV = 78;

const ease = (u: number) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);

/** Backrest, cushion and arms in one geometry, so the whole room is one draw call. */
function seatGeometry() {
  const cushion = new RoundedBoxGeometry(0.46, 0.15, 0.48, 2, 0.05).translate(0, 0.42, -0.02);
  const back = new RoundedBoxGeometry(0.46, 0.66, 0.11, 2, 0.05)
    .rotateX(0.14)
    .translate(0, 0.76, 0.25);
  const base = new RoundedBoxGeometry(0.34, 0.34, 0.34, 1, 0.02).translate(0, 0.18, 0.02);
  const arms = [-1, 1].map(side =>
    new RoundedBoxGeometry(0.055, 0.07, 0.42, 1, 0.02).translate(side * 0.25, 0.6, 0));
  return mergeGeometries([cushion, back, base, ...arms])!;
}

function personGeometry() {
  const head = new THREE.SphereGeometry(0.105, 14, 12).scale(0.9, 1.15, 1).translate(0, 1.2, 0.08);
  const body = new THREE.CapsuleGeometry(0.17, 0.3, 4, 12)
    .scale(1.2, 1, 0.7)
    .translate(0, 0.78, 0.1);
  return mergeGeometries([head.toNonIndexed(), body.toNonIndexed()])!;
}

/** Throws when the browser has no WebGL. The caller falls back to the flat seat map. */
export function createAuditorium(
  container: HTMLElement,
  options: AuditoriumOptions,
): Auditorium {
  const { imageUrl, layout, onHover, onPick, scene: film } = options;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.domElement.style.cssText = "display:block;width:100%;height:100%;touch-action:none";
  container.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0a0a0a");
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 200);

  // ------------------------------------------------------------------ room

  const seats = layoutSeats(layout);
  const byId = new Map(seats.map((seat, index) => [seat.id, index]));
  const last = layout.rows.length - 1;
  const seatsWidth = Math.max(...seats.map(seat => Math.abs(seat.x))) * 2;
  const roomWidth = Math.max(layout.screenWidth + 2, seatsWidth + 2 * AISLE + 0.6);
  const depth = layout.firstRow + last * layout.rowPitch + 1.6;
  const topStep = last * layout.rowRise;
  const height = Math.max(layout.screenBottom + layout.screenHeight + 1.2, topStep + 3.2);
  const screenCentre = new THREE.Vector3(0, layout.screenBottom + layout.screenHeight / 2, 0);

  const carpet = new THREE.MeshStandardMaterial({ color: "#2a2523", roughness: 1 });
  const wall = new THREE.MeshStandardMaterial({
    color: "#3a2a27",
    roughness: 0.95,
    // Inside faces only: from outside and above you look straight in, like a doll's house.
    side: THREE.BackSide,
  });

  const shell = new THREE.Mesh(new THREE.BoxGeometry(roomWidth, height, depth + 0.8), wall);
  shell.position.set(0, height / 2, depth / 2 - 0.4);
  scene.add(shell);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(roomWidth, depth), carpet);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.002, depth / 2);
  scene.add(floor);

  const stripMaterial = new THREE.MeshBasicMaterial({ color: "#ffb95e" });
  layout.rows.forEach((_, index) => {
    const top = index * layout.rowRise;
    const front = layout.firstRow + (index - 0.5) * layout.rowPitch;
    const back = index === last ? depth : front + layout.rowPitch;
    if (top > 0) {
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(roomWidth, top, back - front),
        carpet,
      );
      step.position.set(0, top / 2, (front + back) / 2);
      scene.add(step);
    }
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.018, 0.02), stripMaterial);
      strip.position.set(side * (roomWidth / 2 - 0.55), top + 0.012, front);
      scene.add(strip);
    }
  });

  const panel = new THREE.MeshStandardMaterial({ color: "#6b2225", roughness: 0.9 });
  for (let z = 2.4; z < depth - 0.6; z += 2.2) {
    for (const side of [-1, 1]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(0.08, height * 0.62, 1.5), panel);
      slab.position.set(side * (roomWidth / 2 - 0.05), height * 0.56, z);
      scene.add(slab);
    }
  }

  // ---------------------------------------------------------------- screen

  const filmCanvas = document.createElement("canvas");
  filmCanvas.width = FILM_WIDTH;
  filmCanvas.height = Math.round((FILM_WIDTH * layout.screenHeight) / layout.screenWidth);
  const film2d = filmCanvas.getContext("2d")!;
  const texture = new THREE.CanvasTexture(filmCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const sheet = new THREE.PlaneGeometry(layout.screenWidth, layout.screenHeight, 40, 1);
  const points = sheet.attributes.position!;
  for (let index = 0; index < points.count; index++) {
    // A shallow curve: the edges come 3% of the width towards the audience.
    const u = points.getX(index) / (layout.screenWidth / 2);
    points.setZ(index, u * u * layout.screenWidth * 0.03);
  }
  const screen = new THREE.Mesh(
    sheet,
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  screen.position.copy(screenCentre);
  scene.add(screen);

  /** The picture shrunk to a few pixels: stretched back over the screen, it is a blur. */
  const haze = document.createElement("canvas");
  haze.width = 24;
  haze.height = 12;

  /**
   * Fills the screen with a wide still, drifting slowly so it does not look frozen. A poster
   * is far too tall to crop, so it stands whole in front of a blur of itself.
   */
  function projectImage(image: ImageBitmap, seconds: number) {
    const { height: h, width: w } = filmCanvas;
    const drift = 1.06 + Math.sin(seconds * 0.12) * 0.05;
    const cover = (source: CanvasImageSource, width: number, height: number) => {
      const zoom = Math.max(w / width, h / height) * drift;
      film2d.drawImage(source, (w - width * zoom) / 2, (h - height * zoom) / 2, width * zoom, height * zoom);
    };

    if (image.width > image.height) {
      cover(image, image.width, image.height);
      return;
    }
    haze.getContext("2d")!.drawImage(image, 0, 0, haze.width, haze.height);
    cover(haze, haze.width, haze.height);
    film2d.fillStyle = "rgb(0 0 0 / 45%)";
    film2d.fillRect(0, 0, w, h);
    const width = (image.width / image.height) * h;
    film2d.drawImage(image, (w - width) / 2, 0, width, h);
  }

  let drawnAt = -1;
  let still: ImageBitmap | null = null;
  if (imageUrl) {
    // WebGL needs the host's CORS approval. The same poster shown in an ordinary <img> is
    // cached without it, and the browser would hand that copy back, so skip the cache.
    // A host that refuses simply leaves the built-in film running.
    fetch(imageUrl, { cache: "reload" })
      .then(response => (response.ok ? response.blob() : Promise.reject(new Error("No picture"))))
      .then(createImageBitmap)
      .then((picture) => {
        still = picture;
        drawnAt = -1;
      })
      .catch(() => {});
  }

  /** The film's average colour, which is what lights the audience's faces. */
  const swatch = document.createElement("canvas");
  swatch.width = swatch.height = 1;
  const swatch2d = swatch.getContext("2d", { willReadFrequently: true })!;

  const spill = new THREE.DirectionalLight("#ffffff", 2.4);
  spill.position.set(0, layout.screenBottom + layout.screenHeight, -2);
  spill.target.position.set(0, topStep / 2, depth * 0.7);
  const bounce = new THREE.PointLight("#ffffff", 90, depth * 2, 1.4);
  bounce.position.set(0, screenCentre.y, 1.6);
  const ambient = new THREE.HemisphereLight("#e8e4df", "#2a2422", 1.1);
  const house = new THREE.DirectionalLight("#ffe2bd", 0);
  house.position.set(roomWidth * 0.3, height + 8, depth + 5);
  house.target.position.set(0, 0, depth * 0.4);
  scene.add(spill, spill.target, bounce, ambient, house, house.target);

  function playFilm(seconds: number) {
    // 30 fps is plenty for the picture and halves the texture uploads.
    if (drawnAt >= 0 && (calm || seconds - drawnAt < 1 / 30))
      return;
    drawnAt = seconds;
    const { height: h, width: w } = filmCanvas;
    if (still) {
      projectImage(still, seconds);
    }
    else {
      drawFilm(film2d, film, w, h, seconds);
    }
    texture.needsUpdate = true;
    swatch2d.drawImage(filmCanvas, 0, 0, 1, 1);
    const [r, g, b] = swatch2d.getImageData(0, 0, 1, 1).data;
    spill.color.setRGB(r! / 255, g! / 255, b! / 255, THREE.SRGBColorSpace);
    bounce.color.copy(spill.color);
  }

  // ----------------------------------------------------------------- seats

  const seatMesh = new THREE.InstancedMesh(
    seatGeometry(),
    new THREE.MeshStandardMaterial({ roughness: 0.78 }),
    seats.length,
  );
  const people = new THREE.InstancedMesh(
    personGeometry(),
    new THREE.MeshStandardMaterial({ color: "#35312f", roughness: 1 }),
    seats.length,
  );
  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  const upright = new THREE.Quaternion();
  const place = (seat: Seat) => new THREE.Vector3(seat.x, seat.floor, seat.z);

  seats.forEach((seat, index) => {
    scale.set(SEAT_PITCH[seat.tier] / 0.56, 1, 1);
    seatMesh.setMatrixAt(index, matrix.compose(place(seat), upright, scale));
  });
  seatMesh.computeBoundingSphere();
  people.frustumCulled = false;
  scene.add(seatMesh, people);

  let taken = options.taken;
  let chosen: ReadonlySet<string> = new Set();
  let hovered: null | string = null;
  let seatedIn: null | string = null;

  const color = new THREE.Color();
  function paintSeats() {
    seats.forEach((seat, index) => {
      if (chosen.has(seat.id))
        color.set("#ffffff").multiplyScalar(2.6);
      else if (taken.has(seat.id))
        color.set("#363433");
      else
        color.set(TIER_COLOR[seat.tier]).multiplyScalar(hovered === seat.id ? 2.4 : 1);
      seatMesh.setColorAt(index, color);
    });
    if (seatMesh.instanceColor)
      seatMesh.instanceColor.needsUpdate = true;
  }

  function seatPeople() {
    let count = 0;
    for (const seat of seats) {
      // Never seat someone in your lap.
      if (!taken.has(seat.id) || seat.id === seatedIn)
        continue;
      // People are not all one height, and a room of clones looks like one.
      const tall = 0.93 + (((seat.number * 7 + seat.z * 13) % 10) / 10) * 0.12;
      scale.set(1, tall, 1);
      people.setMatrixAt(count++, matrix.compose(place(seat), upright, scale));
    }
    people.count = count;
    people.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- camera

  let turn = 0;
  let nod = 0;
  let aspect = 1;

  const verticalFov = (horizontal: number) =>
    THREE.MathUtils.radToDeg(
      2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(horizontal) / 2) / aspect),
    );

  /** What has to be in frame from above: the whole screen, and the ends of the back row. */
  const corners = [-1, 1].flatMap(side => [
    new THREE.Vector3(side * layout.screenWidth / 2, layout.screenBottom + layout.screenHeight, 0),
    new THREE.Vector3(side * (seatsWidth / 2 + 0.4), topStep, depth - 1),
  ]);
  const scout = new THREE.PerspectiveCamera();

  /** Backs away until every corner fits, whatever shape the room and the window are. */
  function overview(): Pose {
    const look = new THREE.Vector3(0, topStep * 0.5 + 0.5, depth * 0.45);
    const position = new THREE.Vector3();
    scout.fov = 46;
    scout.aspect = aspect;
    scout.updateProjectionMatrix();
    for (let reach = 6; reach < 120; reach += 0.5) {
      position.set(0, look.y + reach * 0.56, look.z + reach * 0.83);
      scout.position.copy(position);
      scout.lookAt(look);
      scout.updateMatrixWorld();
      const fits = corners.every((corner) => {
        const { x, y, z } = corner.clone().project(scout);
        return Math.abs(x) < 0.96 && Math.abs(y) < 0.92 && z < 1;
      });
      if (fits)
        break;
    }
    return { fov: 46, house: 1, look, position };
  }

  function poseFor(id: null | string): Pose {
    const seat = id === null ? undefined : seats[byId.get(id)!];
    if (!seat) {
      return overview();
    }
    const eye = eyeOf(seat);
    return {
      fov: THREE.MathUtils.clamp(verticalFov(SEATED_HORIZONTAL_FOV), 40, 72),
      house: 0,
      look: screenCentre.clone(),
      position: new THREE.Vector3(eye.x, eye.y, eye.z),
    };
  }

  const pose = poseFor(null);
  let from = pose;
  let to = pose;
  let flight = 1;
  let flightStart = 0;

  const offset = new THREE.Vector3();
  function moveCamera(now: number) {
    if (flight < 1) {
      flight = Math.min(1, (now - flightStart) / FLIGHT_MS);
      const u = ease(flight);
      pose.position.lerpVectors(from.position, to.position, u);
      // Lift between seats so the camera passes over heads, not through them.
      const hop = Math.min(1.2, from.position.distanceTo(to.position) * 0.2);
      pose.position.y += Math.sin(u * Math.PI) * (to.house === from.house ? hop : 0);
      pose.look.lerpVectors(from.look, to.look, u);
      pose.fov = THREE.MathUtils.lerp(from.fov, to.fov, u);
      pose.house = THREE.MathUtils.lerp(from.house, to.house, u);
      turn *= 0.9;
      nod *= 0.9;
    }

    if (seatedIn === null) {
      // From above, dragging walks around the room.
      offset.subVectors(pose.position, pose.look).applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn);
      camera.position.addVectors(pose.look, offset);
      camera.lookAt(pose.look);
    }
    else {
      // In a seat, dragging turns your head.
      camera.position.copy(pose.position);
      camera.lookAt(pose.look);
      camera.rotateOnWorldAxis(THREE.Object3D.DEFAULT_UP, turn);
      camera.rotateX(nod);
    }

    camera.fov = pose.fov;
    camera.updateProjectionMatrix();
    house.intensity = pose.house * 1.9;
    ambient.intensity = 1.1 + pose.house * 0.5;
  }

  function flyTo(id: null | string) {
    seatedIn = id;
    from = { ...pose, look: pose.look.clone(), position: pose.position.clone() };
    to = poseFor(id);
    flight = 0;
    // Reduced motion: arrive on the next frame instead of flying.
    flightStart = calm ? -FLIGHT_MS : performance.now();
    seatPeople();
  }

  // --------------------------------------------------------------- pointer

  const pointer = new THREE.Vector2();
  const ray = new THREE.Raycaster();
  let drag: null | { moved: number; x: number; y: number } = null;

  function seatUnder(event: PointerEvent) {
    const box = renderer.domElement.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
    ray.setFromCamera(pointer, camera);
    const index = ray.intersectObject(seatMesh)[0]?.instanceId;
    if (index !== undefined) {
      const { id } = seats[index]!;
      return taken.has(id) ? null : id;
    }

    // Seats are small from above and fingers are not, so a near miss takes the closest one.
    let closest: null | string = null;
    let distance = 24;
    for (const seat of seats) {
      if (taken.has(seat.id))
        continue;
      const { x, y, z } = place(seat).setY(seat.floor + 0.6).project(camera);
      const away = Math.hypot((x - pointer.x) * box.width, (y - pointer.y) * box.height) / 2;
      if (z < 1 && away < distance) {
        closest = seat.id;
        distance = away;
      }
    }
    return closest;
  }

  function hover(id: null | string) {
    if (id === hovered)
      return;
    hovered = id;
    paintSeats();
  }

  const onDown = (event: PointerEvent) => {
    drag = { moved: 0, x: event.clientX, y: event.clientY };
    renderer.domElement.setPointerCapture(event.pointerId);
  };
  const onMove = (event: PointerEvent) => {
    if (drag) {
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      drag = { moved: drag.moved + Math.abs(dx) + Math.abs(dy), x: event.clientX, y: event.clientY };
      const seated = seatedIn !== null;
      const reach = seated ? 1.9 : 0.8;
      turn = THREE.MathUtils.clamp(turn + dx * (seated ? 0.0035 : -0.004), -reach, reach);
      nod = THREE.MathUtils.clamp(nod + dy * 0.0035, -0.8, 0.6);
      return;
    }
    if (event.pointerType === "mouse") {
      const id = seatUnder(event);
      renderer.domElement.style.cursor = id ? "pointer" : "grab";
      if (id !== hovered) {
        hover(id);
        onHover?.(id);
      }
    }
  };
  const onUp = (event: PointerEvent) => {
    const clicked = drag !== null && drag.moved < 6;
    drag = null;
    if (!clicked)
      return;
    const id = seatUnder(event);
    if (id)
      onPick?.(id);
  };
  const onCancel = () => {
    drag = null;
  };
  const onLeave = () => {
    hover(null);
    onHover?.(null);
  };
  const canvas = renderer.domElement;
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onCancel);
  canvas.addEventListener("pointerleave", onLeave);

  // ------------------------------------------------------------------ loop

  const resize = new ResizeObserver(() => {
    const { clientHeight, clientWidth } = container;
    if (!clientHeight || !clientWidth)
      return;
    renderer.setSize(clientWidth, clientHeight, false);
    aspect = clientWidth / clientHeight;
    camera.aspect = aspect;
    to = poseFor(seatedIn);
    if (flight === 1)
      Object.assign(pose, { ...to, look: to.look.clone(), position: to.position.clone() });
  });
  resize.observe(container);

  paintSeats();
  seatPeople();
  renderer.setAnimationLoop((now) => {
    // A fixed offset, so the first frame is not every scene's t = 0.
    playFilm(now / 1000 + 20);
    moveCamera(now);
    renderer.render(scene, camera);
  });

  return {
    dispose() {
      renderer.setAnimationLoop(null);
      still?.close();
      resize.disconnect();
      canvas.removeEventListener("pointerleave", onLeave);
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          object.material.dispose();
        }
      });
      seatMesh.dispose();
      people.dispose();
      texture.dispose();
      renderer.dispose();
      canvas.remove();
    },
    highlight: hover,
    moved: () => flightStart !== 0,
    select(ids) {
      chosen = new Set(ids);
      paintSeats();
    },
    sitIn: flyTo,
    setTaken(next) {
      taken = next;
      paintSeats();
      seatPeople();
    },
  };
}
