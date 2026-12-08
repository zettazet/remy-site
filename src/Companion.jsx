import React, { useEffect, useRef, useState } from "react";
import { createCompanionMotion } from "./companionMotion.js";
import { clipHasMotion } from "./animationValidation.js";
import { createCompanionEyes } from "./companionEyes.js";
import { createCompanionVoice } from "./companionVoice.js";
const safePath = (value) =>
  typeof value === "string" &&
  value.startsWith("/rem/") &&
  !value.includes("..") &&
  !value.includes("\\");
export default function Companion({
  missionMood,
  interaction,
  celebration,
  missionAdded,
  levelTenPending,
  onLevelTenQueued,
  onDialogue,
  onAudioError,
  onSoundReady,
  soundEnabled,
}) {
  const host = useRef(null),
    engine = useRef(null),
    voice = useRef(null),
    lastCelebration = useRef(celebration),
    lastMissionAdded = useRef(missionAdded.serial),
    lastInteraction = useRef(interaction),
    [manifest, setManifest] = useState(null),
    [loaded, setLoaded] = useState(false),
    [failed, setFailed] = useState(false),
    [animationUnavailable, setAnimationUnavailable] = useState(false),
    [reduced, setReduced] = useState(
      () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setReduced(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    fetch("/rem/manifest.json", { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error("No manifest");
        return r.json();
      })
      .then((data) => {
        if (!cancelled) {
          setManifest(data);
          onSoundReady(
            Object.values(data.audio?.catalog || {}).some((line) =>
              safePath(line.src),
            ),
          );
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      controller.abort();
      onSoundReady(false);
    };
  }, []);
  useEffect(() => {
    if (!manifest?.audio?.catalog) return;
    const controller = createCompanionVoice({
      config: manifest.audio,
      volume: manifest.volume,
      onCaption: onDialogue,
      onAutoplayBlocked: () =>
        onAudioError(
          "Click anywhere to enable sound; dialogue is already running.",
        ),
      onError: () =>
        onAudioError("Rem’s voice could not play. Please reload to retry."),
    });
    voice.current = controller;
    const visibility = () =>
      controller.setVisible(document.visibilityState === "visible");
    visibility();
    const unlock = (event) => {
      if (event.isTrusted && !event.target.closest?.("[data-sound-toggle]"))
        controller.unlock();
    };
    window.addEventListener("click", unlock);
    window.addEventListener("keydown", unlock);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      controller.dispose();
      window.removeEventListener("click", unlock);
      window.removeEventListener("keydown", unlock);
      voice.current = null;
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [manifest?.audio, onDialogue, onAudioError]);
  useEffect(() => {
    voice.current?.setEnabled(soundEnabled);
  }, [soundEnabled, manifest?.audio]);
  useEffect(() => {
    if (!safePath(manifest?.model)) return;
    let disposed = false,
      renderer,
      scene,
      mixer,
      frame,
      resize,
      observer,
      clock,
      contextLost;
    async function start() {
      try {
        const [THREE, { GLTFLoader }] = await Promise.all([
          import("three"),
          import("three/addons/loaders/GLTFLoader.js"),
        ]);
        if (disposed) return;
        scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        host.current.append(renderer.domElement);
        contextLost = (e) => {
          e.preventDefault();
          setFailed(true);
          setLoaded(false);
        };
        renderer.domElement.addEventListener("webglcontextlost", contextLost);
        scene.add(new THREE.HemisphereLight(0xe3ecff, 0x273047, 2.6));
        const light = new THREE.DirectionalLight(0xd4ddff, 3);
        light.position.set(3, 5, 4);
        scene.add(light);
        const gltf = await new GLTFLoader().loadAsync(manifest.model);
        if (disposed) {
          disposeScene(gltf.scene);
          return;
        }
        if (gltf.animations.length && !gltf.animations.some(clipHasMotion)) {
          disposeScene(gltf.scene);
          setAnimationUnavailable(true);
          setFailed(true);
          setLoaded(false);
          return;
        }
        setAnimationUnavailable(false);
        const box = new THREE.Box3().setFromObject(gltf.scene),
          size = box.getSize(new THREE.Vector3()),
          center = box.getCenter(new THREE.Vector3());
        const scale = 2 / Math.max(size.x, size.y, size.z, 0.001);
        gltf.scene.scale.setScalar(scale);
        gltf.scene.position.copy(center).multiplyScalar(-scale);
        scene.add(gltf.scene);
        camera.position.set(0, 0.15, 4.0);
        camera.lookAt(0, 0, 0);
        mixer = new THREE.AnimationMixer(gltf.scene);
        const eyes = createCompanionEyes(
          gltf.scene,
          manifest.sleepEyeMorphTargets,
          (state) => {
            if (host.current) host.current.dataset.eyes = state;
          },
        );
        engine.current = {
          mixer,
          clips: gltf.animations,
          motion: createCompanionMotion({
            THREE,
            mixer,
            clips: gltf.animations,
            config: manifest.animations || {},
            reduced,
            onAnimation: (name) => {
              eyes.setSleeping(
                [
                  manifest.animations?.sleepStart,
                  manifest.animations?.sleep,
                ].includes(name),
              );
              if (host.current) host.current.dataset.animation = name;
              if (name === manifest.animations?.angry)
                voice.current?.playEvent("angry");
              if (name === manifest.animations?.sleepStart) {
                voice.current?.setSleeping(true);
                voice.current?.playEvent("sleep");
              }
            },
          }),
        };
        clock = new THREE.Clock();
        resize = () => {
          if (!host.current) return;
          const { width, height } = host.current.getBoundingClientRect();
          renderer.setSize(width, height, false);
          camera.aspect = width / Math.max(height, 1);
          camera.updateProjectionMatrix();
        };
        observer = new ResizeObserver(resize);
        observer.observe(host.current);
        resize();
        setLoaded(true);
        setFailed(false);
        const tick = () => {
          if (disposed) return;
          frame = requestAnimationFrame(tick);
          const delta = Math.min(clock.getDelta(), 0.1);
          if (!reduced && document.visibilityState === "visible")
            mixer.update(delta);
          eyes.update(delta);
          renderer.render(scene, camera);
        };
        tick();
      } catch {
        if (!disposed) {
          setFailed(true);
          setLoaded(false);
        }
      }
    }
    function disposeScene(root) {
      root.traverse((object) => {
        object.geometry?.dispose();
        for (const material of [object.material].flat().filter(Boolean)) {
          for (const value of Object.values(material))
            if (value?.isTexture) value.dispose();
          material.dispose();
        }
      });
    }
    start();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      engine.current?.motion.dispose();
      engine.current = null;
      mixer?.stopAllAction();
      if (scene) disposeScene(scene);
      if (renderer) {
        renderer.domElement.removeEventListener(
          "webglcontextlost",
          contextLost,
        );
        renderer.dispose();
        renderer.domElement.remove();
      }
      setLoaded(false);
    };
  }, [manifest?.model, reduced]);
  useEffect(() => {
    if (missionMood.ready) engine.current?.motion.setMood(missionMood);
  }, [
    missionMood.ready,
    missionMood.sad,
    missionMood.failedIds.join("|"),
    loaded,
  ]);
  useEffect(() => {
    if (interaction > lastInteraction.current)
      engine.current?.motion.interact();
    lastInteraction.current = interaction;
  }, [interaction]);
  useEffect(() => {
    if (!loaded || reduced) return;
    let timer;
    const duration = Math.max(1000, Number(manifest?.sleepAfterMs) || 180000);
    const activity = () => {
      clearTimeout(timer);
      engine.current?.motion.wake();
      voice.current?.setSleeping(false);
      timer = setTimeout(() => engine.current?.motion.sleep(), duration);
    };
    for (const event of [
      "pointerdown",
      "pointermove",
      "keydown",
      "wheel",
      "touchstart",
    ])
      window.addEventListener(event, activity, { passive: true });
    activity();
    return () => {
      clearTimeout(timer);
      for (const event of [
        "pointerdown",
        "pointermove",
        "keydown",
        "wheel",
        "touchstart",
      ])
        window.removeEventListener(event, activity);
    };
  }, [loaded, reduced, manifest?.sleepAfterMs]);
  useEffect(() => {
    if (celebration > lastCelebration.current) {
      engine.current?.motion.celebrate();
      voice.current?.playEvent("complete");
    }
    lastCelebration.current = celebration;
  }, [celebration]);
  useEffect(() => {
    if (missionAdded.serial > lastMissionAdded.current)
      voice.current?.playEvent("missionAdded", missionAdded.category);
    lastMissionAdded.current = missionAdded.serial;
  }, [missionAdded]);
  useEffect(() => {
    if (levelTenPending && voice.current?.playEvent("level10"))
      onLevelTenQueued();
  }, [levelTenPending, manifest?.audio, onLevelTenQueued]);
  return (
    <>
      <div
        ref={host}
        className={"model-canvas " + (!loaded ? "model-hidden" : "")}
        role="img"
        aria-label="Animated Rem companion with a fixed viewing angle."
      />
      {animationUnavailable && (
        <p className="animation-warning" role="status">
          Rem’s animations need a new export.
        </p>
      )}
      <span className="model-label">
        {animationUnavailable
          ? "REM · ANIMATION EXPORT NEEDS REPAIR"
          : failed
            ? "REM · MODEL UNAVAILABLE"
            : loaded
              ? "REM · YOUR LITTLE COMPANION"
              : "REM · LOADING"}
      </span>
    </>
  );
}
