// High-priority sequences are serialized; mood updates never split a two-part reaction.
export function createCompanionMotion({
  THREE,
  mixer,
  clips,
  config,
  reduced,
  onAnimation,
}) {
  const fraction = config.completeStartFraction;
  const byName = new Map(
    clips.map((clip) => {
      if (
        clip.name === config.completeStart &&
        Number.isFinite(fraction) &&
        fraction > 0 &&
        fraction < 1
      ) {
        const shortened = clip.clone();
        shortened.duration = clip.duration * fraction;
        return [clip.name, shortened];
      }
      return [clip.name, clip];
    }),
  );
  let active,
    finished,
    ambientTimer,
    sleeping = false,
    sad = false,
    disposed = false;
  let initialized = false,
    knownFailures = new Set(),
    pendingFailure = false,
    pendingSleep = false;
  let priority = -1,
    generation = 0;
  const queue = [];
  const base = () => (sleeping ? config.sleep : sad ? config.sad : config.idle);
  function cancelAmbient() {
    clearTimeout(ambientTimer);
  }
  function play(name, once = false, next) {
    if (disposed) return;
    if (finished) {
      mixer.removeEventListener("finished", finished);
      finished = null;
    }
    const clip =
      byName.get(name) || (!once && (byName.get(config.idle) || clips[0]));
    if (!clip) {
      next?.();
      return;
    }
    const firstPose = !active,
      staticPose = clip.duration <= 0,
      action = mixer.clipAction(clip);
    if (active && active !== action) active.fadeOut(0.2);
    action
      .reset()
      .setLoop(
        once || staticPose ? THREE.LoopOnce : THREE.LoopRepeat,
        once || staticPose ? 1 : Infinity,
      );
    action.clampWhenFinished = once || staticPose;
    action.fadeIn(reduced || firstPose ? 0 : 0.2).play();
    active = action;
    onAnimation?.(clip.name);
    if (once) {
      finished = (event) => {
        if (event.action !== action) return;
        mixer.removeEventListener("finished", finished);
        finished = null;
        next?.();
      };
      mixer.addEventListener("finished", finished);
    }
    if (reduced || firstPose) mixer.update(0);
  }
  function scheduleAmbient() {
    cancelAmbient();
    if (disposed || sleeping || sad || reduced || priority >= 0) return;
    const available = (config.ambient || []).filter((name) => byName.has(name));
    if (!available.length) return;
    const [min = 15000, max = 25000] = config.ambientIntervalMs || [];
    const low = Number.isFinite(min) ? Math.max(1000, min) : 15000;
    const high = Number.isFinite(max)
      ? Math.max(low, max)
      : Math.max(low, 25000);
    ambientTimer = setTimeout(
      () =>
        requestSequence(
          [available[Math.floor(Math.random() * available.length)]],
          0,
        ),
      low + Math.random() * (high - low),
    );
  }
  function rest(name = base()) {
    if (disposed || priority >= 0) return;
    play(name);
    scheduleAmbient();
  }
  function sequence(names, level, returnToIdle = false) {
    cancelAmbient();
    priority = level;
    const current = ++generation;
    const remaining = names.filter((name) => byName.has(name));
    function advance() {
      if (disposed || current !== generation) return;
      const name = remaining.shift();
      if (name) {
        play(name, true, advance);
        return;
      }
      priority = -1;
      if (returnToIdle) {
        // Retire clamped weapon/reload actions before restoring the relaxed pose.
        mixer.stopAllAction();
        active = null;
      }
      if (queue.length) {
        const next = queue.shift();
        sequence(next.names, next.level, next.returnToIdle);
      } else if (pendingSleep) {
        pendingSleep = false;
        sleep();
      } else rest(returnToIdle ? config.idle : base());
    }
    advance();
  }
  function requestSequence(names, level, returnToIdle = false) {
    if (disposed || reduced) return;
    const valid = names.filter((name) => byName.has(name));
    if (!valid.length) return;
    if (priority >= 2) {
      if (level >= 2) queue.push({ names: valid, level, returnToIdle });
      return;
    }
    if (level < priority) return;
    sequence(valid, level, returnToIdle);
  }
  function setMood({ sad: nextSad, failedIds = [] }) {
    if (disposed) return;
    const newFailure =
      initialized && failedIds.some((id) => !knownFailures.has(id));
    const changed = sad !== nextSad;
    knownFailures = new Set(failedIds);
    sad = nextSad;
    initialized = true;
    if (sleeping) {
      if (newFailure) pendingFailure = true;
      return;
    }
    if (newFailure && !reduced) {
      cancelAmbient();
      requestSequence([config.angryStart, config.angry], 3);
    } else if (changed && priority < 0) rest();
  }
  function celebrate() {
    if (disposed || reduced) return;
    sleeping = false;
    pendingSleep = false;
    cancelAmbient();
    requestSequence([config.completeStart, config.complete], 2, true);
  }
  function interact() {
    if (disposed || reduced || sleeping || priority >= 2) return;
    requestSequence([config.interaction], 1);
  }
  function sleep() {
    if (disposed || reduced || sleeping || !byName.has(config.sleep)) return;
    if (priority >= 2) {
      pendingSleep = true;
      return;
    }
    sleeping = true;
    cancelAmbient();
    requestSequence([config.sleepStart], 1);
  }
  function wake() {
    pendingSleep = false;
    if (!sleeping || disposed) return;
    sleeping = false;
    priority = -1;
    ++generation;
    if (pendingFailure) {
      pendingFailure = false;
      requestSequence([config.angryStart, config.angry], 3);
    } else rest();
  }
  function dispose() {
    disposed = true;
    ++generation;
    queue.length = 0;
    cancelAmbient();
    if (finished) mixer.removeEventListener("finished", finished);
    mixer.stopAllAction();
  }
  rest();
  return { setMood, celebrate, interact, sleep, wake, dispose };
}
