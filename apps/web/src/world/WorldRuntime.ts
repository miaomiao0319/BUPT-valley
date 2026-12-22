import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { createCampusScene, halfDepth, halfWidth, type CampusSolid } from './CampusScene';
import { createCampusWalker } from './TeachingLot';
import { validateCampusSnapshot, type WorldSnapshot } from './WorldSnapshot';
import { firstPersonMovement, preventSidewaysSlide } from './FirstPersonMovement';
import {
  BUILDING_COLLIDER_GROUPS,
  BUILDING_FADE_OPACITY,
  CAMERA_ALTERNATE_TRIGGER,
  CAMERA_LOOK_THROUGH_GROUPS,
  CAMERA_MANUAL_RESUME_MS,
  CAMERA_OBSTACLE_RADIUS,
  CAMERA_OCCLUSION_HOLD_MS,
  CAMERA_ONLY_COLLIDER_GROUPS,
  CAMERA_QUERY_GROUPS,
  CAMERA_YAW_OFFSETS,
  CHARACTER_FADE_START_DISTANCE,
  PLAYER_QUERY_GROUPS,
  WORLD_COLLIDER_GROUPS,
  alignAngleToRoad,
  cameraAngleFromRotationY,
  characterVisibility,
  chooseCameraYawOffset,
  easeCameraDistance,
  easeCameraFollow,
  easeCameraYaw,
  normalizeAngle,
  resolveCameraDistance,
  segmentIntersectsBox,
} from './CameraAssist';

type Direction = { x: number; z: number };
const CHARACTER_FOCUS_HEIGHT = 1.35;
let rapierReady: Promise<void> | undefined;

export async function createWorld(container: HTMLElement, direction: () => Direction) {
  rapierReady ??= RAPIER.init();
  await rapierReady;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  const canvas = renderer.domElement;
  const scene = new THREE.Scene();
  let physics: RAPIER.World | undefined;
  let frame = 0;
  const listeners = new AbortController();
  let sizeObserver: ResizeObserver | undefined;
  const fadedMaterialCache = new Map<
    THREE.Mesh,
    { original: THREE.Material | THREE.Material[]; faded: THREE.Material | THREE.Material[] }
  >();

  function dispose() {
    listeners.abort();
    sizeObserver?.disconnect();
    cancelAnimationFrame(frame);
    physics?.free();
    physics = undefined;
    const materials = new Set<THREE.Material>();
    for (const entry of fadedMaterialCache.values()) {
      for (const material of Array.isArray(entry.original) ? entry.original : [entry.original])
        materials.add(material);
      for (const material of Array.isArray(entry.faded) ? entry.faded : [entry.faded])
        materials.add(material);
    }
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
    scene.background = new THREE.Color(0xbdd8e0);
    const fog = new THREE.Fog(0xbdd8e0, 100, 204);
    scene.fog = fog;
    scene.add(new THREE.HemisphereLight(0xd8eaff, 0xc0ad98, 1.76));
    const sunlight = new THREE.DirectionalLight(0xffecd4, 2.5);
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
    scene.add(campus.group, walker.group);
    const walkerMaterials = new Set<THREE.MeshStandardMaterial>();
    const walkerMeshes: THREE.Mesh[] = [];
    walker.group.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      walkerMeshes.push(object);
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials)
        if (material instanceof THREE.MeshStandardMaterial) walkerMaterials.add(material);
    });
    let walkerOpacity = 1;
    let walkerCastsShadow = true;
    function setWalkerVisibility(opacity: number) {
      const visible = opacity > 0.01;
      if (walker.group.visible !== visible) {
        walker.group.visible = visible;
        renderer.shadowMap.needsUpdate = true;
      }
      if (Math.abs(opacity - walkerOpacity) > 0.004) {
        walkerOpacity = opacity;
        for (const material of walkerMaterials) {
          material.opacity = opacity;
          const fade = opacity < 0.999;
          if (material.transparent !== fade) {
            material.transparent = fade;
            material.needsUpdate = true;
          }
          material.depthWrite = !fade;
        }
      }
      const castsShadow = opacity > 0.35;
      if (castsShadow !== walkerCastsShadow) {
        walkerCastsShadow = castsShadow;
        walkerMeshes.forEach((mesh) => (mesh.castShadow = castsShadow));
        renderer.shadowMap.needsUpdate = true;
      }
    }
    function fadeMaterial(material: THREE.Material) {
      const clone = material.clone();
      clone.transparent = true;
      clone.opacity = Math.min(material.opacity, BUILDING_FADE_OPACITY);
      clone.depthWrite = false;
      clone.side = THREE.DoubleSide;
      clone.needsUpdate = true;
      return clone;
    }
    function setBuildingFaded(building: THREE.Object3D, faded: boolean) {
      building.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        const cached = fadedMaterialCache.get(object);
        if (!faded) {
          if (cached) object.material = cached.original;
          return;
        }
        if (!cached) {
          const original = object.material;
          const fadedMaterials = Array.isArray(original)
            ? original.map(fadeMaterial)
            : fadeMaterial(original);
          fadedMaterialCache.set(object, { original, faded: fadedMaterials });
          object.material = fadedMaterials;
        } else {
          object.material = cached.faded;
        }
      });
    }
    const buildingSolids = campus.solids.filter(
      (solid): solid is CampusSolid & { building: THREE.Object3D } => solid.building !== undefined,
    );
    const fadedBuildings = new Set<THREE.Object3D>();
    let location = campus.location.get('teaching')!;
    const spawn = { x: location.walk[0], y: 0.73, z: location.walk[1] };
    walker.group.position.set(spawn.x, 0.016, spawn.z);

    physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const world = physics;
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(halfWidth, 0.1, halfDepth)
        .setTranslation(0, -0.1, 0)
        .setCollisionGroups(WORLD_COLLIDER_GROUPS),
    );
    for (const solid of campus.solids) {
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(solid.width / 2, solid.height / 2, solid.depth / 2)
          .setTranslation(solid.x, solid.height / 2, solid.z)
          .setCollisionGroups(solid.building ? BUILDING_COLLIDER_GROUPS : WORLD_COLLIDER_GROUPS),
      );
    }
    for (const obstacle of campus.cameraObstacles) {
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(obstacle.width / 2, obstacle.height / 2, obstacle.depth / 2)
          .setTranslation(obstacle.x, obstacle.y, obstacle.z)
          .setCollisionGroups(CAMERA_ONLY_COLLIDER_GROUPS),
      );
    }
    for (const side of [-1, 1]) {
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(halfWidth, 0.9, 0.15)
          .setTranslation(0, 0.9, side * (halfDepth - 0.45))
          .setCollisionGroups(WORLD_COLLIDER_GROUPS),
      );
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.15, 0.9, halfDepth)
          .setTranslation(side * (halfWidth - 0.45), 0.9, 0)
          .setCollisionGroups(WORLD_COLLIDER_GROUPS),
      );
    }
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y, spawn.z),
    );
    const collider = world.createCollider(
      RAPIER.ColliderDesc.capsule(0.36, 0.28).setCollisionGroups(PLAYER_QUERY_GROUPS),
      body,
    );
    const controller = world.createCharacterController(0.019);
    controller.enableAutostep(0.235, 0.22, false);
    controller.enableSnapToGround(0.18);
    world.step();

    const camera = new THREE.PerspectiveCamera(39, 1, 0.15, 900);
    const focus = new THREE.Vector3(0, 2.6, 0);
    const target = new THREE.Vector3();
    const offset = new THREE.Vector3();
    const spherical = new THREE.Spherical();
    const cameraProbe = new RAPIER.Ball(CAMERA_OBSTACLE_RADIUS);
    const cameraProbeRotation = { x: 0, y: 0, z: 0, w: 1 };
    const cameraSweep = { x: 0, y: 0, z: 0 };
    const cameraDirection = new THREE.Vector3();
    const cameraAlternateOffset = new THREE.Vector3();
    let alternateYaw = 0;
    let alternateTarget = 0;
    let cameraHoldUntil = 0;
    let followSuppressedUntil = 0;
    let wasManualCamera = false;
    let lastInputX = 0;
    let lastInputZ = 0;
    let firstPerson = false;
    // Align the initial view to the campus street grid so a single movement key
    // follows a straight road rather than inheriting the offset of the entrance.
    let angle = alignAngleToRoad(
      Math.atan2(location.walk[0] - location.eye[0], location.walk[1] - location.eye[1]),
    );
    // Movement is camera-relative, but the control basis is frozen while keys are held.
    // Automatic follow/orbit can then rotate the view without making the character circle.
    let controlAngle = angle;
    let pitch = 1.05;
    let distance = 12;
    let cameraLength = 0;
    let overview = false;
    focus.set(spawn.x, CHARACTER_FOCUS_HEIGHT, spawn.z);
    const lightAnchor = new THREE.Vector3(Number.POSITIVE_INFINITY, 0, 0);
    function adjustLight() {
      const radius = overview ? 219 : 43;
      const x = overview ? 0 : walker.group.position.x;
      const z = overview ? 0 : walker.group.position.z;
      if (
        overview
          ? lightAnchor.y === radius
          : lightAnchor.y === radius && Math.hypot(lightAnchor.x - x, lightAnchor.z - z) < 8
      )
        return;
      const step = overview ? 1 : 2;
      lightAnchor.set(Math.round(x / step) * step, radius, Math.round(z / step) * step);
      sunlight.target.position.set(lightAnchor.x, 0, lightAnchor.z);
      sunlight.position.set(lightAnchor.x - 42, overview ? 180 : 58, lightAnchor.z + 36);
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
    }
    function cameraClearance(
      desiredLength: number,
      yaw: number,
      filterGroups = CAMERA_QUERY_GROUPS,
    ) {
      spherical.set(desiredLength, pitch, yaw);
      cameraAlternateOffset.setFromSpherical(spherical);
      cameraDirection.copy(cameraAlternateOffset).normalize();
      cameraSweep.x = cameraDirection.x * desiredLength;
      cameraSweep.y = cameraDirection.y * desiredLength;
      cameraSweep.z = cameraDirection.z * desiredLength;
      const hit = world.castShape(
        focus,
        cameraProbeRotation,
        cameraSweep,
        cameraProbe,
        0,
        1,
        true,
        RAPIER.QueryFilterFlags.ONLY_FIXED,
        filterGroups,
      );
      return resolveCameraDistance(desiredLength, hit ? hit.time_of_impact * desiredLength : null);
    }
    let pointer: number | undefined;
    let enabled = true;
    let renderRequested = true;
    const options = { signal: listeners.signal };
    window.addEventListener(
      'keydown',
      (event) => {
        if (
          !enabled ||
          overview ||
          event.repeat ||
          event.key.toLowerCase() !== 'r' ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.target instanceof HTMLInputElement ||
          event.target instanceof HTMLTextAreaElement ||
          (event.target instanceof HTMLElement && event.target.isContentEditable)
        )
          return;
        angle = alignAngleToRoad(angle);
        alternateYaw = 0;
        alternateTarget = 0;
        controlAngle = angle;
        followSuppressedUntil = performance.now() + CAMERA_MANUAL_RESUME_MS;
        renderRequested = true;
        event.preventDefault();
      },
      options,
    );
    canvas.addEventListener(
      'pointerdown',
      (event) => {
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
        followSuppressedUntil = performance.now() + CAMERA_MANUAL_RESUME_MS;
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
        if (enabled) {
          distance = THREE.MathUtils.clamp(
            distance * Math.exp(event.deltaY * 0.0017),
            overview ? 205 : 5.4,
            overview ? 517 : 69,
          );
          cameraLength = 0;
        }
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
    const step = 1 / 60;
    const loop = (now: number) => {
      const frameDelta = previous ? Math.min((now - previous) / 1000, 0.05) : 1 / 60;
      if (previous && enabled && !overview) accumulator += Math.min((now - previous) / 1000, 0.1);
      previous = now;
      const move = direction();
      const rawMoving = move.x !== 0 || move.z !== 0;
      let thirdPersonHeading: number | undefined;
      if (enabled && !overview) {
        const manualCamera = now < followSuppressedUntil;
        const inputChanged = move.x !== lastInputX || move.z !== lastInputZ;
        if (inputChanged) {
          // Adopt the visible angle as the new base and control heading whenever input changes.
          angle = normalizeAngle(angle + alternateYaw);
          alternateYaw = 0;
          alternateTarget = 0;
          controlAngle = angle;
          lastInputX = move.x;
          lastInputZ = move.z;
          renderRequested = true;
        }
        if (wasManualCamera && !manualCamera) {
          angle = normalizeAngle(angle + alternateYaw);
          alternateYaw = 0;
          alternateTarget = 0;
          controlAngle = angle;
          renderRequested = true;
        }
        wasManualCamera = manualCamera;
        if (!rawMoving || manualCamera) controlAngle = normalizeAngle(angle + alternateYaw);
      }
      while (enabled && !overview && accumulator >= step) {
        const length = Math.hypot(move.x, move.z) || 1;
        const movement = firstPerson
          ? firstPersonMovement(move.x, move.z, angle, step)
          : {
              x: (move.x * Math.cos(controlAngle) + move.z * Math.sin(controlAngle)) / length,
              z: (move.z * Math.cos(controlAngle) - move.x * Math.sin(controlAngle)) / length,
            };
        const { x: dx, z: dz } = movement;
        if (!firstPerson && rawMoving) thirdPersonHeading = Math.atan2(dx, dz);
        if (firstPerson && 'angle' in movement) {
          angle = movement.angle;
          if (move.x !== 0) {
            walker.group.rotation.y = angle + Math.PI;
            renderRequested = true;
          }
        }
        controller.computeColliderMovement(
          collider,
          {
            x: dx * 6.3 * step,
            y: -0.024,
            z: dz * 6.3 * step,
          },
          undefined,
          PLAYER_QUERY_GROUPS,
        );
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
          walkingPhase += 0.31;
          if (!firstPerson) walker.group.rotation.y = Math.atan2(dx, dz);
        }
        walker.stride(walkingPhase, isMoving);
        if (isMoving || wasMoving || Math.abs(corrected.y) > 0.001)
          renderer.shadowMap.needsUpdate = true;
        renderRequested ||= isMoving || wasMoving || Math.abs(corrected.y) > 0.001;
        wasMoving = isMoving;
        accumulator -= step;
      }
      const followsHeading = rawMoving && (move.z < 0 || (move.z === 0 && move.x !== 0));
      if (
        !firstPerson &&
        !overview &&
        enabled &&
        followsHeading &&
        thirdPersonHeading !== undefined &&
        now >= followSuppressedUntil
      ) {
        const nextAngle = easeCameraFollow(angle, thirdPersonHeading + Math.PI, frameDelta);
        if (nextAngle !== angle) {
          angle = nextAngle;
          renderRequested = true;
        }
      }
      const wide = overview ? 1 : 0;
      if (overview) target.set(0, 2.6, 0);
      else
        target.set(
          walker.group.position.x + wide * (location.eye[0] - location.walk[0]),
          (wide === 0 ? CHARACTER_FOCUS_HEIGHT : 1.13) + wide * 3.18,
          walker.group.position.z + wide * (location.eye[1] - location.walk[1]),
        );
      const easing = focus.distanceToSquared(target) > 0.00004;
      if (!renderRequested && !easing) {
        frame = requestAnimationFrame(loop);
        return;
      }
      renderRequested = false;
      if (wide === 0) focus.copy(target);
      else focus.lerp(target, 0.14);
      offset.setFromSpherical(
        spherical.set(
          distance * Math.max(1, (overview ? 1.52 : 1.26) / camera.aspect),
          pitch,
          angle,
        ),
      );
      const desiredLength = offset.length();
      let targetLength = desiredLength;
      let lookThrough = false;
      if (!firstPerson && !overview) {
        const primary = cameraClearance(desiredLength, angle, CAMERA_QUERY_GROUPS);
        let nextAlternate = 0;
        if (primary < desiredLength * CAMERA_ALTERNATE_TRIGGER || alternateTarget !== 0) {
          const candidates = CAMERA_YAW_OFFSETS.map((offsetYaw) => ({
            offset: offsetYaw,
            clearance: cameraClearance(desiredLength, angle + offsetYaw, CAMERA_QUERY_GROUPS),
          }));
          nextAlternate = chooseCameraYawOffset(
            desiredLength,
            primary,
            candidates,
            alternateTarget,
          );
        }
        alternateTarget = nextAlternate;
        if (alternateYaw !== alternateTarget) {
          alternateYaw = easeCameraYaw(alternateYaw, alternateTarget, frameDelta);
          if (Math.abs(normalizeAngle(alternateYaw - alternateTarget)) < 0.001)
            alternateYaw = alternateTarget;
          renderRequested = true;
        }
        let yaw = angle;
        if (alternateYaw === 0) targetLength = primary;
        else {
          yaw = angle + alternateYaw;
          offset.setFromSpherical(spherical.set(desiredLength, pitch, yaw));
          targetLength = cameraClearance(desiredLength, yaw, CAMERA_QUERY_GROUPS);
        }
        // In a tight corner every angle may collapse into the character. Let the boom pass
        // through building walls instead and fade those buildings, keeping the character readable.
        if (alternateYaw === alternateTarget && targetLength < CHARACTER_FADE_START_DISTANCE) {
          const unobstructed = cameraClearance(desiredLength, yaw, CAMERA_LOOK_THROUGH_GROUPS);
          if (unobstructed >= CHARACTER_FADE_START_DISTANCE + 0.6) {
            targetLength = unobstructed;
            lookThrough = true;
            cameraLength = targetLength;
            cameraHoldUntil = 0;
            renderRequested = true;
          }
        }
      } else {
        alternateTarget = 0;
        alternateYaw = 0;
      }
      if (cameraLength === 0 || targetLength < cameraLength) {
        cameraLength = targetLength;
        cameraHoldUntil = now + CAMERA_OCCLUSION_HOLD_MS;
        renderRequested = true;
      } else if (targetLength > cameraLength) {
        if (now >= cameraHoldUntil) {
          cameraLength = easeCameraDistance(cameraLength, targetLength, frameDelta);
          if (targetLength - cameraLength > 0.001) renderRequested = true;
          else cameraLength = targetLength;
        } else {
          renderRequested = true;
        }
      }
      if (!firstPerson) offset.setLength(cameraLength);
      setWalkerVisibility(firstPerson ? 0 : overview ? 1 : characterVisibility(cameraLength));
      if (firstPerson) {
        camera.position.set(
          walker.group.position.x,
          walker.group.position.y + 1.5,
          walker.group.position.z,
        );
        camera.lookAt(camera.position.clone().sub(offset));
      } else {
        camera.position.copy(focus).add(offset);
        camera.lookAt(focus);
      }
      const nextFaded = new Set<THREE.Object3D>();
      if (lookThrough && !firstPerson && !overview) {
        for (const solid of buildingSolids) {
          if (
            segmentIntersectsBox(focus, camera.position, {
              x: solid.x,
              y: solid.height / 2,
              z: solid.z,
              width: solid.width,
              height: solid.height,
              depth: solid.depth,
            })
          )
            nextFaded.add(solid.building);
        }
      }
      for (const building of fadedBuildings)
        if (!nextFaded.has(building)) setBuildingFaded(building, false);
      for (const building of nextFaded)
        if (!fadedBuildings.has(building)) {
          setBuildingFaded(building, true);
          renderRequested = true;
        }
      fadedBuildings.clear();
      for (const building of nextFaded) fadedBuildings.add(building);
      const near = 0.05;
      if (camera.near !== near) {
        camera.near = near;
        camera.updateProjectionMatrix();
      }
      adjustLight();
      renderer.render(scene, camera);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return {
      setFirstPerson(value: boolean) {
        firstPerson = value;
        pitch = value ? Math.PI / 2 : 1.05;
        cameraLength = 0;
        alternateYaw = 0;
        alternateTarget = 0;
        cameraHoldUntil = 0;
        followSuppressedUntil = 0;
        wasManualCamera = false;
        lastInputX = 0;
        lastInputZ = 0;
        controlAngle = angle;
        renderRequested = true;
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
        if (!validateCampusSnapshot(snapshot, campus.solids, halfWidth, halfDepth)) return false;
        const [x, y, z] = snapshot.position;
        body.setTranslation({ x, y, z }, true);
        body.setNextKinematicTranslation({ x, y, z });
        world.step();
        walker.group.position.set(x, y - 0.658, z);
        walker.group.rotation.y = snapshot.rotationY;
        walker.stride(0, false);
        overview = false;
        distance = 12;
        angle = normalizeAngle(cameraAngleFromRotationY(snapshot.rotationY));
        cameraLength = 0;
        alternateYaw = 0;
        alternateTarget = 0;
        cameraHoldUntil = 0;
        followSuppressedUntil = 0;
        wasManualCamera = false;
        lastInputX = 0;
        lastInputZ = 0;
        controlAngle = angle;
        focus.set(x, CHARACTER_FOCUS_HEIGHT, z);
        previous = 0;
        accumulator = 0;
        renderRequested = true;
        renderer.shadowMap.needsUpdate = true;
        return true;
      },
      visit(id: string) {
        renderRequested = true;
        const next = campus.location.get(id);
        if (!next) return;
        location = next;
        overview = false;
        angle = normalizeAngle(
          Math.atan2(location.walk[0] - location.eye[0], location.walk[1] - location.eye[1]),
        );
        controlAngle = angle;
        pitch = 1.12;
        distance = 16;
        cameraLength = 0;
        alternateYaw = 0;
        alternateTarget = 0;
        cameraHoldUntil = 0;
        followSuppressedUntil = 0;
        wasManualCamera = false;
        lastInputX = 0;
        lastInputZ = 0;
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
        focus.set(position.x, CHARACTER_FOCUS_HEIGHT, position.z);
        renderer.shadowMap.needsUpdate = true;
        accumulator = 0;
      },
      showOverview() {
        renderRequested = true;
        overview = true;
        focus.set(0, 2.6, 0);
        angle = 0.045;
        pitch = 0.49;
        distance = 352;
        cameraLength = 0;
        alternateYaw = 0;
        alternateTarget = 0;
        cameraHoldUntil = 0;
        followSuppressedUntil = 0;
        wasManualCamera = false;
        lastInputX = 0;
        lastInputZ = 0;
        accumulator = 0;
      },
      setEnabled(value: boolean) {
        enabled = value;
        accumulator = 0;
        previous = 0;
        if (!value && pointer !== undefined) canvas.releasePointerCapture(pointer);
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
