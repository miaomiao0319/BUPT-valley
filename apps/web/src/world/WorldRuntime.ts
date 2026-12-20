import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { createCampusScene, halfDepth, halfWidth } from './CampusScene';
import { createCampusWalker } from './TeachingLot';
import { validateCampusSnapshot, type WorldSnapshot } from './WorldSnapshot';
import { firstPersonMovement, preventSidewaysSlide } from './FirstPersonMovement';

type Direction = { x: number; z: number };
let rapierReady: Promise<void> | undefined;

export async function createWorld(container: HTMLElement, direction: () => Direction) {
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

  function dispose() {
    listeners.abort();
    sizeObserver?.disconnect();
    cancelAnimationFrame(frame);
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
    walker.group.traverse((object) => object.layers.enable(1));
    scene.traverse((object) => {
      if (object instanceof THREE.Light) object.layers.enable(1);
    });
    let location = campus.location.get('teaching')!;
    const spawn = { x: location.walk[0], y: 0.73, z: location.walk[1] };
    walker.group.position.set(spawn.x, 0.016, spawn.z);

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
    controller.enableSnapToGround(0.18);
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
    focus.set(spawn.x, 1.13, spawn.z);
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
    let pointer: number | undefined;
    let enabled = true;
    let renderRequested = true;
    const options = { signal: listeners.signal };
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
    const step = 1 / 60;
    const loop = (now: number) => {
      if (previous && enabled && !overview) accumulator += Math.min((now - previous) / 1000, 0.1);
      previous = now;
      while (enabled && !overview && accumulator >= step) {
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
          y: -0.024,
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
      const wide = overview ? 1 : 0;
      if (overview) target.set(0, 2.6, 0);
      else
        target.set(
          walker.group.position.x + wide * (location.eye[0] - location.walk[0]),
          1.13 + wide * 3.18,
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
      for (const [mesh, original] of faded) {
        const current = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        current.forEach((material) => material.dispose());
        mesh.material = original;
      }
      faded.clear();
      walker.group.visible = !firstPerson;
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
        raycaster.set(focus, camera.position.clone().sub(focus).normalize());
        raycaster.far = camera.position.distanceTo(focus);
        for (const hit of raycaster.intersectObject(campus.group, true)) {
          if (!(hit.object instanceof THREE.Mesh)) continue;
          let parent: THREE.Object3D | null = hit.object;
          while (parent && !parent.userData.building) parent = parent.parent;
          if (!parent) continue;
          parent.traverse((object) => {
            if (!(object instanceof THREE.Mesh) || faded.has(object)) return;
            faded.set(object, object.material);
            const fade = (material: THREE.Material) => {
              const clone = material.clone();
              clone.transparent = true;
              clone.opacity = 0.18;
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
      const near = 0.05;
      if (camera.near !== near) {
        camera.near = near;
        camera.updateProjectionMatrix();
      }
      adjustLight();
      renderer.render(scene, camera);
      if (!firstPerson && faded.size > 0) {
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
    return {
      setFirstPerson(value: boolean) {
        firstPerson = value;
        pitch = value ? Math.PI / 2 : 1.05;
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
        focus.set(x, 1.13, z);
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
        angle = Math.atan2(location.walk[0] - location.eye[0], location.walk[1] - location.eye[1]);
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
        focus.set(position.x, 1.13, position.z);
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
