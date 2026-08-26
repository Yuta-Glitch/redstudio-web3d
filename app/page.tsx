'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

type LetterRig = {
  wrapper: THREE.Group;
  body: CANNON.Body;
  initialPosition: CANNON.Vec3;
  initialQuaternion: CANNON.Quaternion;
};

const LETTER_NAMES = new Set(['R', 'E', 'D', 's', 't', 'u', 'd', 'i', 'o']);

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const resetSimulationRef = useRef<() => void>(() => undefined);
  const [loaded, setLoaded] = useState(false);
  const [dropped, setDropped] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf2f2ef);

    const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 100);
    camera.position.set(8.4, 6.4, 8.4);

    scene.add(new THREE.HemisphereLight(0xffffff, 0xb8b8b1, 2.4));
    const key = new THREE.DirectionalLight(0xffffff, 4.2);
    key.position.set(5, 9, 7);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 30;
    scene.add(key);

    const fill = new THREE.DirectionalLight(0xffffff, 1.15);
    fill.position.set(-5, 3, -4);
    scene.add(fill);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.enablePan = false;
    controls.minDistance = 7;
    controls.maxDistance = 18;
    controls.maxPolarAngle = Math.PI * 0.78;

    const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -26, 0) });
    world.broadphase = new CANNON.SAPBroadphase(world);
    world.allowSleep = true;
    const solver = world.solver as CANNON.GSSolver;
    solver.iterations = 20;
    solver.tolerance = 0.0005;

    const physicsMaterial = new CANNON.Material('letter-material');
    world.defaultContactMaterial = new CANNON.ContactMaterial(
      physicsMaterial,
      physicsMaterial,
      {
        friction: 0.28,
        restitution: 0.86,
        contactEquationStiffness: 1e7,
        contactEquationRelaxation: 4,
      },
    );

    const rigs: LetterRig[] = [];
    const clickableMeshes: THREE.Object3D[] = [];
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let simulationStarted = false;
    let simulationElapsed = 0;
    let pointerStart = { x: 0, y: 0 };
    let disposed = false;

    const makeWall = (position: CANNON.Vec3, euler: [number, number, number]) => {
      const body = new CANNON.Body({ mass: 0, material: physicsMaterial, position });
      body.addShape(new CANNON.Plane());
      body.quaternion.setFromEuler(...euler, 'XYZ');
      world.addBody(body);
    };

    const releaseLetters = () => {
      if (simulationStarted || rigs.length === 0) return;
      simulationStarted = true;
      simulationElapsed = 0;
      setDropped(true);
      rigs.forEach(({ body }, index) => {
        body.type = CANNON.Body.DYNAMIC;
        body.mass = 0.62 + Math.random() * 0.28;
        body.updateMassProperties();
        body.velocity.set(
          -7 - Math.random() * 8,
          5 + Math.random() * 13 + index * 0.28,
          (Math.random() - 0.5) * 19,
        );
        body.angularVelocity.set(
          (Math.random() - 0.5) * 28,
          (Math.random() - 0.5) * 28,
          (Math.random() - 0.5) * 28,
        );
        body.linearDamping = 0.035;
        body.angularDamping = 0.055;
        body.wakeUp();
      });
    };

    const resetSimulation = () => {
      if (rigs.length === 0) return;
      simulationStarted = false;
      simulationElapsed = 0;
      setDropped(false);
      rigs.forEach(({ body, wrapper, initialPosition, initialQuaternion }) => {
        body.type = CANNON.Body.STATIC;
        body.mass = 0;
        body.position.copy(initialPosition);
        body.quaternion.copy(initialQuaternion);
        body.velocity.setZero();
        body.angularVelocity.setZero();
        body.force.setZero();
        body.torque.setZero();
        body.updateMassProperties();
        wrapper.position.set(initialPosition.x, initialPosition.y, initialPosition.z);
        wrapper.quaternion.set(
          initialQuaternion.x,
          initialQuaternion.y,
          initialQuaternion.z,
          initialQuaternion.w,
        );
      });
    };
    resetSimulationRef.current = resetSimulation;

    const modelUrl = new URL('models/redstudiobox.glb', window.location.href).href;
    new GLTFLoader().load(modelUrl, (gltf) => {
      if (disposed) return;
      const model = gltf.scene;
      model.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.castShadow = true;
          object.receiveShadow = true;
          if (object.material) {
            const materials = Array.isArray(object.material) ? object.material : [object.material];
            materials.forEach((material) => {
              material.side = THREE.DoubleSide;
              material.needsUpdate = true;
            });
          }
        }
      });
      scene.add(model);
      model.updateMatrixWorld(true);

      const boxObject = model.children.find((child) => child.name === 'box');
      const boxBounds = boxObject
        ? new THREE.Box3().setFromObject(boxObject)
        : new THREE.Box3().setFromObject(model);
      const min = boxBounds.min;
      const max = boxBounds.max;
      const inset = 0.035;

      makeWall(new CANNON.Vec3(0, min.y + inset, 0), [-Math.PI / 2, 0, 0]);
      makeWall(new CANNON.Vec3(0, max.y - inset, 0), [Math.PI / 2, 0, 0]);
      makeWall(new CANNON.Vec3(min.x + inset, 0, 0), [0, Math.PI / 2, 0]);
      makeWall(new CANNON.Vec3(max.x - inset, 0, 0), [0, -Math.PI / 2, 0]);
      makeWall(new CANNON.Vec3(0, 0, min.z + inset), [0, 0, 0]);
      makeWall(new CANNON.Vec3(0, 0, max.z - inset), [0, Math.PI, 0]);

      const letterObjects = model.children.filter((child) => LETTER_NAMES.has(child.name));
      letterObjects.forEach((letterObject) => {
        model.updateMatrixWorld(true);
        const originalWorldMatrix = letterObject.matrixWorld.clone();
        const bounds = new THREE.Box3().setFromObject(letterObject);
        const centerWorld = bounds.getCenter(new THREE.Vector3());
        const size = bounds.getSize(new THREE.Vector3());

        const wrapper = new THREE.Group();
        wrapper.name = `${letterObject.name}-physics-rig`;
        wrapper.position.copy(model.worldToLocal(centerWorld.clone()));
        model.add(wrapper);
        wrapper.updateMatrixWorld(true);

        letterObject.removeFromParent();
        wrapper.add(letterObject);
        const localMatrix = wrapper.matrixWorld.clone().invert().multiply(originalWorldMatrix);
        localMatrix.decompose(letterObject.position, letterObject.quaternion, letterObject.scale);

        const halfExtents = new CANNON.Vec3(
          Math.max(size.x * 0.5, 0.055),
          Math.max(size.y * 0.5, 0.055),
          Math.max(size.z * 0.5, 0.055),
        );
        const initialPosition = new CANNON.Vec3(centerWorld.x, centerWorld.y, centerWorld.z);
        const worldQuaternion = wrapper.getWorldQuaternion(new THREE.Quaternion());
        const initialQuaternion = new CANNON.Quaternion(
          worldQuaternion.x,
          worldQuaternion.y,
          worldQuaternion.z,
          worldQuaternion.w,
        );
        const body = new CANNON.Body({
          mass: 0,
          type: CANNON.Body.STATIC,
          material: physicsMaterial,
          position: initialPosition.clone(),
          quaternion: initialQuaternion.clone(),
          shape: new CANNON.Box(halfExtents),
          allowSleep: true,
          sleepSpeedLimit: 0.32,
          sleepTimeLimit: 0.7,
        });
        world.addBody(body);
        rigs.push({ wrapper, body, initialPosition, initialQuaternion });

        letterObject.traverse((descendant) => {
          if (descendant instanceof THREE.Mesh) {
            descendant.userData.isLetter = true;
            clickableMeshes.push(descendant);
          }
        });
      });

      const center = boxBounds.getCenter(new THREE.Vector3());
      controls.target.copy(center);
      camera.lookAt(center);
      controls.update();
      setLoaded(true);
    });

    const updatePointer = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      return raycaster.intersectObjects(clickableMeshes, false).length > 0;
    };

    const onPointerDown = (event: PointerEvent) => {
      pointerStart = { x: event.clientX, y: event.clientY };
    };
    const onPointerUp = (event: PointerEvent) => {
      const travel = Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y);
      if (travel < 7 && updatePointer(event)) releaseLetters();
    };
    const onPointerMove = (event: PointerEvent) => {
      if (event.buttons !== 0 || simulationStarted) return;
      canvas.classList.toggle('letter-hover', updatePointer(event));
    };
    const onPointerLeave = () => canvas.classList.remove('letter-hover');

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerleave', onPointerLeave);

    const resize = () => {
      const { clientWidth, clientHeight } = canvas;
      renderer.setSize(clientWidth, clientHeight, false);
      camera.aspect = clientWidth / clientHeight;
      camera.updateProjectionMatrix();
    };

    let previousTime = performance.now();
    let frame = 0;
    const render = () => {
      resize();
      const now = performance.now();
      const delta = Math.min((now - previousTime) / 1000, 0.05);
      previousTime = now;
      if (simulationStarted) {
        simulationElapsed += delta;
        world.step(1 / 120, delta, 8);
        rigs.forEach(({ body, wrapper }) => {
          // Preserve the initial impact, then progressively remove residual contact energy.
          const settling = THREE.MathUtils.clamp((simulationElapsed - 1.8) / 4.2, 0, 1);
          body.linearDamping = THREE.MathUtils.lerp(0.035, 0.2, settling);
          body.angularDamping = THREE.MathUtils.lerp(0.055, 0.34, settling);

          if (
            simulationElapsed > 4.5 &&
            body.sleepState === CANNON.Body.AWAKE &&
            body.velocity.lengthSquared() < 0.035 &&
            body.angularVelocity.lengthSquared() < 0.055
          ) {
            body.sleep();
          }

          wrapper.position.set(body.position.x, body.position.y, body.position.z);
          wrapper.quaternion.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
        });
      }
      controls.update();
      renderer.render(scene, camera);
      frame = requestAnimationFrame(render);
    };
    render();

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      controls.dispose();
      renderer.dispose();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
    };
  }, []);

  return (
    <main className="experience-shell">
      <canvas ref={canvasRef} className="stage" aria-label="REDstudio interactive 3D model" />

      <header className="topbar">
        <a className="brand" href="#" aria-label="REDstudio home">REDstudio<span>®</span></a>
        <p>PHYSICS STUDY / 001</p>
        <button
          className="reset-button"
          type="button"
          disabled={!dropped}
          onClick={() => resetSimulationRef.current()}
          aria-label="Reset the letters"
        >
          <span>RESET</span><span aria-hidden="true">↗</span>
        </button>
      </header>

      <section className="intro" aria-labelledby="page-title">
        <p className="eyebrow"><span /> INTERACTIVE OBJECT</p>
        <h1 id="page-title">DROP THE<br />LETTERS.</h1>
        <p className="instruction">Click any letter to release the entire word.<br />Drag to inspect the object.</p>
      </section>

      <div className="status" role="status" aria-live="polite">
        <span className={loaded ? `status-dot ready${dropped ? ' active' : ''}` : 'status-dot'} />
        {!loaded ? 'LOADING OBJECT' : dropped ? 'SIMULATION ACTIVE' : 'READY TO DROP'}
      </div>

      <footer className="footer-line">
        <p>REAL-TIME COLLISION</p>
        <p>08 / 26 / 2026</p>
        <p>WEBGL EXPERIMENT</p>
      </footer>
    </main>
  );
}
