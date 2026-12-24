import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { createCampusScene, halfDepth, halfWidth } from './CampusScene';
import { computeDayNightState } from './DayNightLighting';
import { createCampusWalker } from './TeachingLot';
import { resolveSafeCampusPosition, type WorldSnapshot } from './WorldSnapshot';
import { firstPersonMovement, preventSidewaysSlide } from './FirstPersonMovement';
import { resolveBuildingOcclusion, type BuildingOcclusionHit } from './CameraAvoidance';
import {
  computePhotoFraming,
  PET_SLOT_IDS,
  PET_WORLD_CONFIG,
  PetWorldController,
  petSpeciesOf,
  pickRandomPetVariants,
  type NearbyPet,
  type PetRuntimeState,
  type PetSlotId,
} from './PetSystem';
import { createCatalogPetVisual, type PetVariantId } from './PetCatalog';
import {
  createPetFoodBowl,
  createPetReactionFX,
  type PetFoodBowl,
  type PetReactionFX,
} from './PetProps';
import { type PetId, type PetVisual, type PetVisualFactory } from './PetVisual';
import {
  createDormInteriorScene,
  type DormInteriorScene,
  type DormScenePhase,
} from './DormInterior';
import { createCanteenInteriorScene, type CanteenInteriorScene } from './CanteenInterior';

type Direction = { x: number; z: number };
let rapierReady: Promise<void> | undefined;

export type CreateWorldOptions = {
  petVisualFactory?: PetVisualFactory;
  petVariants?: Partial<Record<PetSlotId, PetVariantId>>;
  onDormExitDoor?: (dormId: string) => void;
  onDormBedClick?: (dormId: string) => void;
  onDormNearBedChange?: (near: boolean) => void;
  onCanteenEnterDoor?: (canteenId: string) => void;
  onCanteenExitDoor?: (canteenId: string) => void;
};

export async function createWorld(
  container: HTMLElement,
  direction: () => Direction,
  worldOptions: CreateWorldOptions = {},
) {
  rapierReady ??= RAPIER.init();
  await rapierReady;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  const canvas = renderer.domElement;
  const scene = new THREE.Scene();
  let physics: RAPIER.World | undefined;
  let frame = 0;
  const faded = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  const listeners = new AbortController();
  let sizeObserver: ResizeObserver | undefined;
  let dormInterior: DormInteriorScene | null = null;
  let activeDorm: { dormId: string; phase: DormScenePhase } | null = null;
  let canteenInterior: CanteenInteriorScene | null = null;
  let activeCanteen: { canteenId: string } | null = null;
  let canteenDoorCooldown = 0;
  let currentBaseModelId: string | undefined;
  let currentOutfit: { jacketHex: string; trimHex?: string } | undefined;

  function dispose() {
    listeners.abort();
    sizeObserver?.disconnect();
    cancelAnimationFrame(frame);
    dormInterior?.dispose();
    dormInterior = null;
    activeDorm = null;
    canteenInterior?.dispose();
    canteenInterior = null;
    activeCanteen = null;
    physics?.free();
    physics = undefined;
    for (const [mesh, original] of faded) {
      const temporary = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      temporary.forEach((material) => material.dispose());
      mesh.material = original;
    }
    faded.clear();
    const materials = new Set<THREE.Material>();
    scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const shares = Array.isArray(object.material) ? object.material : [object.material];
        shares.forEach((material) => materials.add(material));
      }
      if (object instanceof THREE.DirectionalLight) object.shadow.dispose();
    });
    const textures = new Set<THREE.Texture>();
    materials.forEach((material) => {
      if (material instanceof THREE.MeshStandardMaterial && material.map)
        textures.add(material.map);
      material.dispose();
    });
    textures.forEach((texture) => texture.dispose());
    renderer.dispose();
    canvas.remove();
  }

  try {
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    canvas.style.cursor = 'grab';
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    container.appendChild(canvas);
    const skyColor = new THREE.Color(0xbdd8e0);
    scene.background = skyColor;
    const fog = new THREE.Fog(0xbdd8e0, 100, 204);
    scene.fog = fog;
    const hemiLight = new THREE.HemisphereLight(0xd8eaff, 0xc0ad98, 1.76);
    scene.add(hemiLight);
    const sunlight = new THREE.DirectionalLight(0xffecd4, 2.5);
    const streetLampLights = Array.from({ length: 3 }, () => {
      const point = new THREE.PointLight(0xffbe66, 0, 19, 1.6);
      point.castShadow = false;
      scene.add(point);
      return point;
    });
    sunlight.position.set(-23, 38, 28);
    sunlight.castShadow = true;
    sunlight.shadow.mapSize.set(2048, 2048);
    Object.assign(sunlight.shadow.camera, {
      left: -45,
      right: 45,
      top: 42,
      bottom: -42,
      near: 0.5,
      far: 102,
    });
    sunlight.shadow.camera.updateProjectionMatrix();
    sunlight.shadow.bias = -0.00018;
    sunlight.shadow.normalBias = 0.035;
    scene.add(sunlight, sunlight.target);

    const campus = createCampusScene();
    const walker = createCampusWalker();
    const randomVariants = pickRandomPetVariants();
    const petVariants: Record<PetSlotId, PetVariantId> = {
      cat: worldOptions.petVariants?.cat ?? randomVariants.cat,
      'cat-2': worldOptions.petVariants?.['cat-2'] ?? randomVariants['cat-2'],
      dog: worldOptions.petVariants?.dog ?? randomVariants.dog,
      'dog-2': worldOptions.petVariants?.['dog-2'] ?? randomVariants['dog-2'],
    };
    const createVisualForSlot = (slotId: PetSlotId): PetVisual =>
      worldOptions.petVisualFactory
        ? worldOptions.petVisualFactory(petSpeciesOf(slotId))
        : createCatalogPetVisual(petVariants[slotId]);
    const petVisuals: Record<PetSlotId, PetVisual> = {
      cat: createVisualForSlot('cat'),
      'cat-2': createVisualForSlot('cat-2'),
      dog: createVisualForSlot('dog'),
      'dog-2': createVisualForSlot('dog-2'),
    };
    const petBowls: Record<PetSlotId, PetFoodBowl> = {
      cat: createPetFoodBowl('cat'),
      'cat-2': createPetFoodBowl('cat'),
      dog: createPetFoodBowl('dog'),
      'dog-2': createPetFoodBowl('dog'),
    };
    const petFX: Record<PetSlotId, PetReactionFX> = {
      cat: createPetReactionFX('classic-big'),
      'cat-2': createPetReactionFX('classic-big'),
      dog: createPetReactionFX('classic-big'),
      'dog-2': createPetReactionFX('classic-big'),
    };
    const petController = new PetWorldController(campus.solids, halfWidth, halfDepth, {
      randomize: true,
      roam: true,
    });
    scene.add(
      campus.group,
      walker.group,
      ...PET_SLOT_IDS.map((slotId) => petVisuals[slotId].group),
      ...PET_SLOT_IDS.map((slotId) => petBowls[slotId].group),
      ...PET_SLOT_IDS.map((slotId) => petFX[slotId].group),
    );
    walker.group.traverse((object) => object.layers.enable(1));
    for (const slotId of PET_SLOT_IDS) {
      petVisuals[slotId].group.traverse((object) => object.layers.enable(1));
    }
    scene.traverse((object) => {
      if (object instanceof THREE.Light) object.layers.enable(1);
    });
    let location = campus.location.get('teaching')!;
    const spawn = { x: location.walk[0], y: 0.73, z: location.walk[1] };
    walker.group.position.set(spawn.x, 0.016, spawn.z);

    function syncPetVisuals() {
      const states = petController.getAllStates();
      for (const slotId of PET_SLOT_IDS) {
        const st = states[slotId];
        const species = petSpeciesOf(slotId);
        const visual = petVisuals[slotId];
        visual.group.position.set(st.position[0], st.position[1], st.position[2]);
        visual.group.rotation.y = st.rotationY;
        visual.setVisible(st.visible);
        visual.setPose(st.pose, st.phase);

        const eating = st.visible && st.pose === 'eat';
        const bowlDist = species === 'cat' ? 0.34 : 0.44;
        petBowls[slotId].setPlaced(
          eating,
          st.position[0] + Math.sin(st.rotationY) * bowlDist,
          st.position[2] + Math.cos(st.rotationY) * bowlDist,
          st.rotationY,
        );

        const showFX =
          st.visible &&
          (st.pose === 'eat' ||
            st.pose === 'stroke' ||
            st.pose === 'head-bump' ||
            st.pose === 'high-five' ||
            st.pose === 'photo');
        petFX[slotId].update(
          showFX,
          st.position[0],
          st.position[1] + (species === 'cat' ? 0.56 : 0.76),
          st.position[2],
          st.phase,
        );
      }
    }
    syncPetVisuals();

    physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const world = physics;
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(halfWidth, 0.1, halfDepth).setTranslation(0, -0.1, 0),
    );
    for (const { x, z, width, depth, height } of campus.solids) {
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(width / 2, height / 2, depth / 2).setTranslation(
          x,
          height / 2,
          z,
        ),
      );
    }
    for (const side of [-1, 1]) {
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(halfWidth, 0.9, 0.15).setTranslation(
          0,
          0.9,
          side * (halfDepth - 0.45),
        ),
      );
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.15, 0.9, halfDepth).setTranslation(
          side * (halfWidth - 0.45),
          0.9,
          0,
        ),
      );
    }
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y, spawn.z),
    );
    const collider = world.createCollider(RAPIER.ColliderDesc.capsule(0.36, 0.28), body);
    const controller = world.createCharacterController(0.019);
    controller.enableAutostep(0.235, 0.22, false);
    controller.enableSnapToGround(0.32);
    world.step();

    const camera = new THREE.PerspectiveCamera(39, 1, 0.15, 900);
    const focus = new THREE.Vector3(0, 2.6, 0);
    const target = new THREE.Vector3();
    const offset = new THREE.Vector3();
    const spherical = new THREE.Spherical();
    const raycaster = new THREE.Raycaster();
    let firstPerson = false;
    // Align the initial view to the campus street grid so a single movement key
    // follows a straight road rather than inheriting the offset of the entrance.
    let angle =
      Math.round(
        Math.atan2(location.walk[0] - location.eye[0], location.walk[1] - location.eye[1]) /
          (Math.PI / 2),
      ) *
      (Math.PI / 2);
    let pitch = 1.05;
    let distance = 12;
    let overview = false;
    let photoSession: {
      petId: PetId;
      focus: THREE.Vector3;
      cameraPosition: THREE.Vector3;
      saved: {
        firstPerson: boolean;
        angle: number;
        pitch: number;
        distance: number;
        overview: boolean;
        focus: THREE.Vector3;
        walkerRotationY: number;
        petPosition: [number, number, number];
        petRotationY: number;
      };
    } | null = null;
    focus.set(spawn.x, 1.13, spawn.z);
    let currentMinuteOfDay = 480;
    let dayNight = computeDayNightState(currentMinuteOfDay);
    const lightAnchor = new THREE.Vector3(Number.POSITIVE_INFINITY, 0, 0);
    function updateNearbyStreetLamps() {
      const active = !overview && dayNight.lampIntensity > 0.04;
      if (!active) {
        for (const light of streetLampLights) light.intensity = 0;
        return;
      }
      const px = walker.group.position.x;
      const pz = walker.group.position.z;
      const nearest = [...campus.lampPositions]
        .sort((a, b) => Math.hypot(a[0] - px, a[2] - pz) - Math.hypot(b[0] - px, b[2] - pz))
        .slice(0, streetLampLights.length);
      const power = dayNight.lampIntensity * 6.5;
      for (let i = 0; i < streetLampLights.length; i++) {
        const light = streetLampLights[i]!;
        const pos = nearest[i];
        if (pos) {
          light.position.set(pos[0], pos[1] - 0.15, pos[2]);
          light.intensity = power;
        } else {
          light.intensity = 0;
        }
      }
    }
    function adjustLight(force = false) {
      const radius = overview ? 219 : 43;
      const x = overview ? 0 : walker.group.position.x;
      const z = overview ? 0 : walker.group.position.z;
      if (
        !force &&
        (overview
          ? lightAnchor.y === radius
          : lightAnchor.y === radius && Math.hypot(lightAnchor.x - x, lightAnchor.z - z) < 8)
      )
        return;
      const step = overview ? 1 : 2;
      lightAnchor.set(Math.round(x / step) * step, radius, Math.round(z / step) * step);
      const [sx, sy, sz] = dayNight.sunOffset;
      sunlight.target.position.set(lightAnchor.x, 0, lightAnchor.z);
      sunlight.position.set(
        lightAnchor.x + (overview ? sx * 1.4 : sx),
        overview ? Math.max(120, sy * 2.8) : sy,
        lightAnchor.z + (overview ? sz * 1.4 : sz),
      );
      Object.assign(sunlight.shadow.camera, {
        left: -radius,
        right: radius,
        top: radius,
        bottom: -radius,
        far: overview ? 375 : 155,
      });
      sunlight.shadow.camera.updateProjectionMatrix();
      renderer.shadowMap.needsUpdate = true;
      fog.near = overview ? 500 : 100;
      fog.far = overview ? 820 : 204;
      updateNearbyStreetLamps();
    }
    let pointer: number | undefined;
    let enabled = true;
    let renderRequested = true;
    function applyDayNight(minuteOfDay: number, force = false) {
      const next = computeDayNightState(minuteOfDay);
      if (!force && Math.abs(next.minuteOfDay - currentMinuteOfDay) < 1) return;
      currentMinuteOfDay = next.minuteOfDay;
      dayNight = next;
      skyColor.setHex(next.skyHex);
      fog.color.setHex(next.fogHex);
      hemiLight.color.setHex(next.hemiSkyHex);
      hemiLight.groundColor.setHex(next.hemiGroundHex);
      hemiLight.intensity = next.hemiIntensity;
      sunlight.color.setHex(next.sunHex);
      sunlight.intensity = next.sunIntensity;
      renderer.toneMappingExposure = next.exposure;
      campus.setLampGlow(next.lampIntensity);
      adjustLight(true);
      renderRequested = true;
    }
    applyDayNight(currentMinuteOfDay, true);
    const options = { signal: listeners.signal };
    let lastNearDormBed = false;
    canvas.addEventListener(
      'pointerdown',
      (event) => {
        if (
          activeDorm &&
          dormInterior &&
          (activeDorm.phase === 'enter-roam' || activeDorm.phase === 'morning-roam') &&
          event.button === 0
        ) {
          const rect = canvas.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            const ndcX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            const ndcY = -((event.clientY - rect.top) / rect.height) * 2 + 1;
            if (dormInterior.hitTestPlayerBed(ndcX, ndcY)) {
              worldOptions.onDormBedClick?.(activeDorm.dormId);
              return;
            }
          }
        }
        if (!enabled || (event.button !== 0 && event.button !== 2)) return;
        pointer = event.pointerId;
        canvas.setPointerCapture(pointer);
        canvas.style.cursor = 'grabbing';
      },
      options,
    );
    canvas.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerId !== pointer) return;
        renderRequested = true;
        angle -= event.movementX * 0.007;
        pitch = THREE.MathUtils.clamp(
          pitch - event.movementY * 0.006,
          firstPerson ? 0.35 : 0.3,
          firstPerson ? 2.75 : 1.48,
        );
      },
      options,
    );
    canvas.addEventListener(
      'lostpointercapture',
      () => {
        pointer = undefined;
        canvas.style.cursor = 'grab';
      },
      options,
    );
    canvas.addEventListener('contextmenu', (event) => event.preventDefault(), options);
    canvas.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        renderRequested = true;
        if (enabled)
          distance = THREE.MathUtils.clamp(
            distance * Math.exp(event.deltaY * 0.0017),
            overview ? 205 : 5.4,
            overview ? 517 : 69,
          );
      },
      { ...options, passive: false },
    );

    const resize = () => {
      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      renderRequested = true;
    };
    sizeObserver = new ResizeObserver(resize);
    sizeObserver.observe(container);
    resize();

    let previous = 0;
    let accumulator = 0;
    let walkingPhase = 0;
    let wasMoving = false;
    let photoPhase = 0;
    let activePlayerReaction: {
      action: 'eat' | 'stroke' | 'head-bump' | 'high-five';
      remaining: number;
      phase: number;
    } | null = null;
    const step = 1 / 60;
    const loop = (now: number) => {
      const rawDelta = previous ? Math.min((now - previous) / 1000, 0.1) : 0;
      if (activeDorm && dormInterior) {
        previous = now;
        const canRoam = activeDorm.phase === 'enter-roam' || activeDorm.phase === 'morning-roam';
        const moveInput = canRoam ? direction() : { x: 0, z: 0 };
        const dormEvent = dormInterior.update(rawDelta, moveInput);
        const nearBed = canRoam && dormInterior.isNearPlayerBed();
        if (nearBed !== lastNearDormBed) {
          lastNearDormBed = nearBed;
          worldOptions.onDormNearBedChange?.(nearBed);
        }
        dormInterior.render(renderer, camera.aspect);
        if (dormEvent === 'exit-door') {
          const dormId = activeDorm.dormId;
          worldOptions.onDormExitDoor?.(dormId);
        }
        frame = requestAnimationFrame(loop);
        return;
      }
      if (activeCanteen && canteenInterior) {
        previous = now;
        const moveInput = enabled ? direction() : { x: 0, z: 0 };
        const canteenEvent = canteenInterior.update(rawDelta, moveInput);
        canteenInterior.render(renderer, camera.aspect);
        if (canteenEvent === 'exit-door') {
          const canteenId = activeCanteen.canteenId;
          worldOptions.onCanteenExitDoor?.(canteenId);
        }
        frame = requestAnimationFrame(loop);
        return;
      }
      if (previous && enabled && !overview && !photoSession) accumulator += rawDelta;
      previous = now;
      let petsActive = false;
      while (enabled && !overview && !photoSession && accumulator >= step) {
        const move = direction();
        const length = Math.hypot(move.x, move.z) || 1;
        const movement = firstPerson
          ? firstPersonMovement(move.x, move.z, angle, step)
          : {
              x: (move.x * Math.cos(angle) + move.z * Math.sin(angle)) / length,
              z: (move.z * Math.cos(angle) - move.x * Math.sin(angle)) / length,
            };
        const { x: dx, z: dz } = movement;
        if (firstPerson && 'angle' in movement) {
          angle = movement.angle;
          if (move.x !== 0) {
            walker.group.rotation.y = angle + Math.PI;
            renderRequested = true;
          }
        }
        controller.computeColliderMovement(collider, {
          x: dx * 6.3 * step,
          y: -0.06,
          z: dz * 6.3 * step,
        });
        const p = body.translation();
        const computed = controller.computedMovement();
        const corrected =
          firstPerson && move.z !== 0 ? preventSidewaysSlide(movement, computed) : computed;
        body.setNextKinematicTranslation({
          x: p.x + corrected.x,
          y: p.y + corrected.y,
          z: p.z + corrected.z,
        });
        world.step();
        const next = body.translation();
        walker.group.position.set(next.x, next.y - 0.658, next.z);
        const isMoving = Math.hypot(corrected.x, corrected.z) > 0.002;
        if (isMoving) {
          if (activePlayerReaction) {
            activePlayerReaction = null;
            walker.setInteraction('none', 0);
          }
          walkingPhase += 0.31;
          if (!firstPerson) walker.group.rotation.y = Math.atan2(dx, dz);
        }
        if (activePlayerReaction) {
          activePlayerReaction.remaining -= step;
          activePlayerReaction.phase += step * 4.5;
          if (activePlayerReaction.remaining <= 0) {
            activePlayerReaction = null;
            walker.setInteraction('none', 0);
            walker.stride(walkingPhase, false);
          } else {
            walker.setInteraction(activePlayerReaction.action, activePlayerReaction.phase);
            petsActive = true;
          }
        } else {
          walker.stride(walkingPhase, isMoving);
        }
        petController.step(step, [next.x, next.y, next.z], walker.group.rotation.y);
        const allPetStates = petController.getAllStates();
        if (
          PET_SLOT_IDS.some(
            (slotId) => allPetStates[slotId].pose !== 'idle' || allPetStates[slotId].following,
          )
        ) {
          petsActive = true;
        }
        if (canteenDoorCooldown > 0) canteenDoorCooldown = Math.max(0, canteenDoorCooldown - step);
        if (
          campus.canteenDoor &&
          canteenDoorCooldown <= 0 &&
          Math.hypot(next.x - campus.canteenDoor.x, next.z - campus.canteenDoor.z) <=
            campus.canteenDoor.radius
        ) {
          canteenDoorCooldown = 1.8;
          worldOptions.onCanteenEnterDoor?.('student');
          accumulator = 0;
          break;
        }
        if (isMoving || wasMoving || petsActive || Math.abs(corrected.y) > 0.001)
          renderer.shadowMap.needsUpdate = true;
        renderRequested ||= isMoving || wasMoving || petsActive || Math.abs(corrected.y) > 0.001;
        wasMoving = isMoving;
        accumulator -= step;
      }
      if (photoSession && rawDelta > 0) {
        const p = body.translation();
        photoPhase += rawDelta * 3.5;
        walker.setInteraction('photo', photoPhase);
        petController.step(rawDelta, [p.x, p.y, p.z], walker.group.rotation.y);
        renderRequested = true;
      }
      syncPetVisuals();
      const wide = overview ? 1 : 0;
      if (photoSession) target.copy(photoSession.focus);
      else if (overview) target.set(0, 2.6, 0);
      else
        target.set(
          walker.group.position.x + wide * (location.eye[0] - location.walk[0]),
          walker.group.position.y + 1.13 + wide * 3.18,
          walker.group.position.z + wide * (location.eye[1] - location.walk[1]),
        );
      const easing = focus.distanceToSquared(target) > 0.00004;
      if (!renderRequested && !easing) {
        frame = requestAnimationFrame(loop);
        return;
      }
      renderRequested = false;
      if (wide === 0 || photoSession) focus.copy(target);
      else focus.lerp(target, 0.14);
      offset.setFromSpherical(
        spherical.set(
          distance * Math.max(1, (overview ? 1.52 : 1.26) / camera.aspect),
          pitch,
          angle,
        ),
      );
      for (const [mesh, original] of faded) {
        const current = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        current.forEach((material) => material.dispose());
        mesh.material = original;
      }
      faded.clear();
      const activeFirstPerson = firstPerson && !photoSession;
      walker.group.visible = !activeFirstPerson;
      if (activeFirstPerson) {
        camera.position.set(
          walker.group.position.x,
          walker.group.position.y + 1.5,
          walker.group.position.z,
        );
        camera.lookAt(camera.position.clone().sub(offset));
      } else {
        if (photoSession) {
          camera.position.copy(photoSession.cameraPosition);
          camera.lookAt(photoSession.focus);
        } else {
          camera.position.copy(focus).add(offset);
          camera.lookAt(focus);
          if (!overview) {
            const desiredDistance = camera.position.distanceTo(focus);
            raycaster.set(focus, camera.position.clone().sub(focus).normalize());
            raycaster.far = desiredDistance;
            const buildingHits: BuildingOcclusionHit[] = [];
            for (const hit of raycaster.intersectObject(campus.group, true)) {
              if (!(hit.object instanceof THREE.Mesh)) continue;
              let parent: THREE.Object3D | null = hit.object;
              while (parent && !parent.userData.building) parent = parent.parent;
              if (!parent) continue;
              buildingHits.push({ distance: hit.distance, mesh: hit.object, building: parent });
            }
            const resolved = resolveBuildingOcclusion(desiredDistance, buildingHits);
            for (const building of resolved.occludingBuildings) {
              building.traverse((object) => {
                if (!(object instanceof THREE.Mesh) || faded.has(object)) return;
                faded.set(object, object.material);
                const fade = (material: THREE.Material) => {
                  const clone = material.clone();
                  clone.transparent = true;
                  clone.opacity = 0.32;
                  clone.depthWrite = false;
                  clone.side = THREE.DoubleSide;
                  return clone;
                };
                object.material = Array.isArray(object.material)
                  ? object.material.map(fade)
                  : fade(object.material);
              });
            }
          }
        }
      }
      const near = 0.05;
      if (camera.near !== near) {
        camera.near = near;
        camera.updateProjectionMatrix();
      }
      adjustLight();
      renderer.render(scene, camera);
      if (!activeFirstPerson && faded.size > 0) {
        renderer.autoClear = false;
        renderer.clearDepth();
        camera.layers.set(1);
        const background = scene.background;
        scene.background = null;
        renderer.render(scene, camera);
        scene.background = background;
        camera.layers.set(0);
        renderer.autoClear = true;
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    function exitPhotoSession() {
      if (!photoSession) return;
      const { petId, saved } = photoSession;
      photoSession = null;
      photoPhase = 0;
      firstPerson = saved.firstPerson;
      angle = saved.angle;
      pitch = saved.pitch;
      distance = saved.distance;
      overview = saved.overview;
      focus.copy(saved.focus);
      walker.group.rotation.y = saved.walkerRotationY;
      walker.setInteraction('none', 0);
      petController.setPhotoTarget(null);
      petController.setFollowing(petController.getFollowingPetId());
      const currentPet = petController.getStates()[petId];
      if (
        currentPet.position[0] !== saved.petPosition[0] ||
        currentPet.position[2] !== saved.petPosition[2]
      ) {
        petController.setPhotoTarget(petId, saved.petPosition, saved.petRotationY);
        petController.setPhotoTarget(null);
      }
      syncPetVisuals();
      renderRequested = true;
      renderer.shadowMap.needsUpdate = true;
    }

    return {
      setFirstPerson(value: boolean) {
        if (photoSession) return;
        firstPerson = value;
        pitch = value ? Math.PI / 2 : 1.05;
        canteenInterior?.setFirstPerson(value);
        renderRequested = true;
      },
      getCameraYaw() {
        return angle;
      },
      getSnapshot(): WorldSnapshot {
        const position = body.translation();
        return {
          sceneId: 'shahe-campus',
          position: [position.x, position.y, position.z],
          rotationY: walker.group.rotation.y,
        };
      },
      restoreSnapshot(snapshot: WorldSnapshot): boolean {
        const safePosition = resolveSafeCampusPosition(
          snapshot,
          campus.solids,
          halfWidth,
          halfDepth,
        );
        if (!safePosition) return false;
        if (photoSession) exitPhotoSession();
        const [x, y, z] = safePosition;
        body.setTranslation({ x, y, z }, true);
        body.setNextKinematicTranslation({ x, y, z });
        world.step();
        walker.group.position.set(x, y - 0.658, z);
        walker.group.rotation.y = snapshot.rotationY;
        walker.stride(0, false);
        petController.onSceneRestored(snapshot.sceneId, [x, y, z], snapshot.rotationY);
        syncPetVisuals();
        overview = false;
        distance = 12;
        focus.set(x, 1.13, z);
        previous = 0;
        accumulator = 0;
        renderRequested = true;
        renderer.shadowMap.needsUpdate = true;
        return true;
      },
      visit(id: string) {
        if (photoSession) exitPhotoSession();
        renderRequested = true;
        const next = campus.location.get(id);
        if (!next) return;
        location = next;
        overview = false;
        const rawVisitYaw = Math.atan2(
          location.walk[0] - location.eye[0],
          location.walk[1] - location.eye[1],
        );
        angle = Math.round(rawVisitYaw / (Math.PI / 2)) * (Math.PI / 2);
        pitch = 1.12;
        distance = 16;
        const position = { x: location.walk[0], y: 0.73, z: location.walk[1] };
        body.setTranslation(position, true);
        body.setNextKinematicTranslation(position);
        world.step();
        walker.group.position.set(position.x, 0.02, position.z);
        walker.group.rotation.y = Math.atan2(
          location.eye[0] - position.x,
          location.eye[1] - position.z,
        );
        walker.stride(0, false);
        petController.onSceneRestored(
          'shahe-campus',
          [position.x, position.y, position.z],
          walker.group.rotation.y,
        );
        syncPetVisuals();
        focus.set(position.x, 1.13, position.z);
        renderer.shadowMap.needsUpdate = true;
        accumulator = 0;
      },
      showOverview() {
        if (photoSession) exitPhotoSession();
        renderRequested = true;
        overview = true;
        focus.set(0, 2.6, 0);
        angle = 0.045;
        pitch = 0.49;
        distance = 352;
        accumulator = 0;
      },
      setEnabled(value: boolean) {
        enabled = value;
        accumulator = 0;
        previous = 0;
        if (value) renderRequested = true;
        if (!value && pointer !== undefined && canvas.hasPointerCapture?.(pointer))
          canvas.releasePointerCapture(pointer);
      },
      getNearbyPet(): NearbyPet | null {
        const position = body.translation();
        return petController.getNearbyPet([position.x, position.y, position.z]);
      },
      getPetStates(): Record<PetId, PetRuntimeState> {
        return petController.getStates();
      },
      getAllPetStates(): Record<PetSlotId, PetRuntimeState> {
        return petController.getAllStates();
      },
      getPetVariants(): Record<PetId, PetVariantId> {
        return { cat: petVariants.cat, dog: petVariants.dog };
      },
      getAllPetVariants(): Record<PetSlotId, PetVariantId> {
        return { ...petVariants };
      },
      setFollowingPet(
        petId: PetId | null,
        options: { reposition?: boolean; resetHome?: boolean } = {},
      ) {
        const position = body.translation();
        petController.setFollowing(petId, {
          ...options,
          playerPos: [position.x, position.y, position.z],
          playerYaw: walker.group.rotation.y,
        });
        syncPetVisuals();
        renderRequested = true;
        renderer.shadowMap.needsUpdate = true;
      },
      playPetReaction(petId: PetId, pose: 'eat' | 'stroke' | 'head-bump' | 'high-five') {
        petController.triggerReaction(petId, pose);
        if (!firstPerson && !overview) {
          const petState = petController.getStates()[petId];
          const playerPos = body.translation();
          walker.group.rotation.y = Math.atan2(
            petState.position[0] - playerPos.x,
            petState.position[2] - playerPos.z,
          );
        }
        activePlayerReaction = { action: pose, remaining: 2.0, phase: 0 };
        walker.setInteraction(pose, 0);
        syncPetVisuals();
        renderRequested = true;
        renderer.shadowMap.needsUpdate = true;
      },
      enterPhotoMode(petId: PetId): boolean {
        const position = body.translation();
        const nearby = petController.getNearbyPet([position.x, position.y, position.z]);
        if (!nearby || nearby.id !== petId) return false;
        if (photoSession) exitPhotoSession();
        const petState = petController.getStates()[petId];
        const framing = computePhotoFraming(
          [position.x, position.y, position.z],
          walker.group.rotation.y,
          petState.position,
          PET_WORLD_CONFIG[petId].radius,
          campus.solids,
          halfWidth,
          halfDepth,
        );
        const focusVec = new THREE.Vector3(...framing.focus);
        const camVec = new THREE.Vector3(...framing.cameraPosition);
        // Verify against rendered building geometry and pull camera in if a facade sits closer.
        raycaster.set(focusVec, camVec.clone().sub(focusVec).normalize());
        raycaster.far = camVec.distanceTo(focusVec);
        for (const hit of raycaster.intersectObject(campus.group, true)) {
          if (!(hit.object instanceof THREE.Mesh)) continue;
          let parent: THREE.Object3D | null = hit.object;
          while (parent && !parent.userData.building) parent = parent.parent;
          if (!parent) continue;
          if (hit.distance > 1.65) {
            const dir = camVec.clone().sub(focusVec).normalize();
            camVec.copy(focusVec).addScaledVector(dir, Math.max(1.6, hit.distance - 0.35));
          }
          break;
        }
        photoSession = {
          petId,
          focus: focusVec,
          cameraPosition: camVec,
          saved: {
            firstPerson,
            angle,
            pitch,
            distance,
            overview,
            focus: focus.clone(),
            walkerRotationY: walker.group.rotation.y,
            petPosition: [...petState.position] as [number, number, number],
            petRotationY: petState.rotationY,
          },
        };
        activePlayerReaction = null;
        photoPhase = 0;
        walker.group.rotation.y = framing.playerRotationY;
        walker.setInteraction('photo', 0);
        petController.setPhotoTarget(petId, framing.petPosition, framing.petRotationY);
        syncPetVisuals();
        overview = false;
        renderRequested = true;
        renderer.shadowMap.needsUpdate = true;
        return true;
      },
      exitPhotoMode() {
        exitPhotoSession();
      },
      enterDormRoom(dormId: string, phase: DormScenePhase = 'night-bed'): boolean {
        if (photoSession) exitPhotoSession();
        dormInterior?.dispose();
        dormInterior = createDormInteriorScene({
          ...(currentBaseModelId ? { baseModelId: currentBaseModelId } : {}),
          ...(currentOutfit ?? {}),
        });
        dormInterior.setPhase(phase);
        activeDorm = { dormId, phase };
        previous = 0;
        accumulator = 0;
        renderRequested = true;
        return true;
      },
      setDormPhase(phase: DormScenePhase) {
        if (!activeDorm || !dormInterior) return;
        activeDorm = { ...activeDorm, phase };
        dormInterior.setPhase(phase);
        renderRequested = true;
      },
      exitDormRoom(dormId?: string) {
        const targetDormId = dormId ?? activeDorm?.dormId;
        activeDorm = null;
        const next = targetDormId ? campus.location.get(targetDormId) : undefined;
        if (next) {
          location = next;
          overview = false;
          const outwardYaw = Math.atan2(next.walk[0] - next.eye[0], next.walk[1] - next.eye[1]);
          const dirX = Math.sin(outwardYaw);
          const dirZ = Math.cos(outwardYaw);
          // Step out onto the bright open campus walkway in front of the dorm, away from building overhangs
          let spawnX = next.walk[0];
          let spawnZ = next.walk[1];
          for (const push of [3.2, 2.2, 1.2]) {
            const cx = next.walk[0] + dirX * push;
            const cz = next.walk[1] + dirZ * push;
            const blocked =
              Math.abs(cx) > halfWidth - 1.5 ||
              Math.abs(cz) > halfDepth - 1.5 ||
              campus.solids.some(
                (s) =>
                  Math.abs(cx - s.x) < s.width / 2 + 0.75 &&
                  Math.abs(cz - s.z) < s.depth / 2 + 0.75,
              );
            if (!blocked) {
              spawnX = cx;
              spawnZ = cz;
              break;
            }
          }
          const position = { x: spawnX, y: 0.73, z: spawnZ };
          body.setTranslation(position, true);
          body.setNextKinematicTranslation(position);
          world.step();
          walker.group.position.set(position.x, 0.02, position.z);
          walker.group.rotation.y = outwardYaw;
          walker.stride(0, false);
          pitch = 1.02;
          distance = 12;
          focus.set(position.x, 1.13, position.z);
          // Keep camera snapped to the cardinal campus street grid so W/A/S/D always walks straight
          const cardinalOutward = Math.round(outwardYaw / (Math.PI / 2)) * (Math.PI / 2);
          let bestAngle = cardinalOutward;
          const candidates = [
            cardinalOutward,
            cardinalOutward + Math.PI / 2,
            cardinalOutward - Math.PI / 2,
            cardinalOutward + Math.PI,
          ];
          const testOffset = new THREE.Vector3();
          const testCam = new THREE.Vector3();
          for (const cand of candidates) {
            testOffset.setFromSpherical(
              spherical.set(
                distance * Math.max(1, 1.26 / Math.max(0.5, camera.aspect)),
                pitch,
                cand,
              ),
            );
            testCam.copy(focus).add(testOffset);
            raycaster.set(focus, testCam.clone().sub(focus).normalize());
            raycaster.far = testCam.distanceTo(focus);
            const occluded = raycaster.intersectObject(campus.group, true).some((hit) => {
              let p: THREE.Object3D | null = hit.object;
              while (p && !p.userData.building) p = p.parent;
              return Boolean(p);
            });
            if (!occluded) {
              bestAngle = cand;
              break;
            }
          }
          angle = bestAngle;
          lastNearDormBed = false;
          worldOptions.onDormNearBedChange?.(false);
          applyDayNight(currentMinuteOfDay, true);
          petController.onSceneRestored(
            'shahe-campus',
            [position.x, position.y, position.z],
            outwardYaw,
          );
          syncPetVisuals();
        }
        previous = 0;
        accumulator = 0;
        renderRequested = true;
        renderer.shadowMap.needsUpdate = true;
      },
      enterCanteen(canteenId = 'student'): boolean {
        if (photoSession) exitPhotoSession();
        if (activeDorm) activeDorm = null;
        canteenInterior?.dispose();
        canteenInterior = createCanteenInteriorScene({
          ...(currentBaseModelId ? { baseModelId: currentBaseModelId } : {}),
          ...(currentOutfit ?? {}),
        });
        canteenInterior.setFirstPerson(firstPerson);
        activeCanteen = { canteenId };
        previous = 0;
        accumulator = 0;
        renderRequested = true;
        return true;
      },
      exitCanteen(canteenId?: string) {
        const targetId = canteenId ?? activeCanteen?.canteenId ?? 'student';
        activeCanteen = null;
        canteenInterior?.dispose();
        canteenInterior = null;
        canteenDoorCooldown = 1.8;
        const next = campus.location.get(targetId);
        const spawnX = campus.canteenDoor?.exitX ?? next?.walk[0] ?? 0;
        const spawnZ = campus.canteenDoor?.exitZ ?? next?.walk[1] ?? 0;
        const position = { x: spawnX, y: 0.73, z: spawnZ };
        body.setTranslation(position, true);
        body.setNextKinematicTranslation(position);
        world.step();
        walker.group.position.set(position.x, 0.02, position.z);
        walker.group.rotation.y = Math.PI;
        walker.stride(0, false);
        overview = false;
        angle = 0;
        pitch = firstPerson ? Math.PI / 2 : 1.05;
        distance = 12;
        focus.set(position.x, 1.13, position.z);
        applyDayNight(currentMinuteOfDay, true);
        petController.onSceneRestored(
          'shahe-campus',
          [position.x, position.y, position.z],
          Math.PI,
        );
        syncPetVisuals();
        previous = 0;
        accumulator = 0;
        renderRequested = true;
        renderer.shadowMap.needsUpdate = true;
      },
      setPlayerOutfit(jacketHex: string, trimHex?: string) {
        currentOutfit = { jacketHex, ...(trimHex ? { trimHex } : {}) };
        walker.setOutfitColors(jacketHex, trimHex);
        dormInterior?.setOutfitColors(jacketHex, trimHex);
        renderRequested = true;
      },
      setPlayerBaseModel(modelId: string) {
        currentBaseModelId = modelId;
        walker.setBaseModel(modelId);
        dormInterior?.setBaseModel(modelId);
        renderRequested = true;
      },
      setTimeOfDay(minuteOfDay: number) {
        applyDayNight(minuteOfDay);
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
