const safeSource = (value) =>
  typeof value === "string" &&
  value.startsWith("/rem/audio/") &&
  !value.includes("..") &&
  !value.includes("\\");
export function createCompanionVoice({
  config,
  volume = 0.6,
  onCaption = () => {},
  onError = () => {},
  onAutoplayBlocked = () => {},
  createAudio = (source) => new Audio(source),
}) {
  const catalog = config?.catalog || {},
    events = config?.events || {};
  let running = false,
    audible = true,
    autoplayLocked = false,
    visible = true,
    disposed = false,
    busy = false,
    asleep = false,
    current = null,
    generation = 0,
    occasionalTimer;
  const timers = new Set(),
    queue = [];
  let prepared = [];
  function releasePrepared() {
    for (const audio of prepared) {
      audio.onplaying = null;
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
    }
    prepared = [];
  }
  function clearAudio() {
    if (current) {
      current.onplaying = null;
      current.onended = null;
      current.onerror = null;
      current.pause();
      current = null;
    }
  }
  function stop() {
    ++generation;
    clearTimeout(occasionalTimer);
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    queue.length = 0;
    clearAudio();
    releasePrepared();
    busy = false;
    onCaption(null);
  }
  function scheduleOccasional() {
    clearTimeout(occasionalTimer);
    if (!running || !visible || disposed || busy || asleep) return;
    const [min = 25000, max = 40000] = config.occasionalIntervalMs || [];
    occasionalTimer = setTimeout(
      () => playEvent("occasional"),
      min + Math.random() * (max - min),
    );
  }
  function finish(token) {
    if (token !== generation || disposed) return;
    clearAudio();
    releasePrepared();
    onCaption(null);
    busy = false;
    if (queue.length) start(queue.shift());
    else scheduleOccasional();
  }
  function start(entry) {
    clearTimeout(occasionalTimer);
    const steps =
      typeof entry === "string" ? [{ clip: entry, atMs: 0 }] : entry?.sequence;
    if (
      !Array.isArray(steps) ||
      !steps.length ||
      steps.some(
        (step) => !catalog[step.clip] || !safeSource(catalog[step.clip].src),
      )
    ) {
      scheduleOccasional();
      return false;
    }
    busy = true;
    const token = ++generation;
    let started = false;
    const audios = steps.map((step) => {
      const audio = createAudio(catalog[step.clip].src);
      audio.preload = "auto";
      audio.load?.();
      return audio;
    });
    prepared = audios;
    function fail() {
      if (token !== generation || disposed) return;
      stop();
      onError();
      scheduleOccasional();
    }
    function playStep(index) {
      if (token !== generation || !running || !visible || disposed) return;
      clearAudio();
      onCaption(null);
      const line = catalog[steps[index].clip];
      const audio = audios[index];
      current = audio;
      audio.muted = !audible || autoplayLocked;
      audio.volume = Math.max(
        0,
        Math.min(1, Number.isFinite(volume) ? volume : 0.6),
      );
      audio.onplaying = () => {
        if (token !== generation) return;
        onCaption(
          line.text
            ? { id: steps[index].clip, text: line.text, src: line.src }
            : null,
        );
        if (index === 0 && !started) {
          started = true;
          steps.slice(1).forEach((step, i) => {
            const timer = setTimeout(() => {
              timers.delete(timer);
              playStep(i + 1);
            }, step.atMs);
            timers.add(timer);
          });
        }
      };
      audio.onended = () => {
        if (token !== generation) return;
        onCaption(null);
        if (index === steps.length - 1) finish(token);
        else clearAudio();
      };
      audio.onerror = fail;
      try {
        Promise.resolve(audio.play()).catch((error) => {
          if (token !== generation || disposed) return;
          if (error?.name === "NotAllowedError") {
            autoplayLocked = true;
            for (const preparedAudio of prepared) preparedAudio.muted = true;
            onAutoplayBlocked();
            Promise.resolve(audio.play()).catch(fail);
          } else fail();
        });
      } catch {
        fail();
      }
    }
    playStep(0);
    return true;
  }
  function playEvent(name, category) {
    if (!running || !visible || disposed || (asleep && name === "occasional"))
      return false;
    const configured = events[name];
    const pool =
      name === "missionAdded" && configured && !Array.isArray(configured)
        ? Object.hasOwn(configured, category)
          ? [configured[category]]
          : []
        : configured;
    if (!Array.isArray(pool) || !pool.length) return false;
    const entry = pool[Math.floor(Math.random() * pool.length)];
    if (busy) {
      if (name === "level10") {
        if (queue.length >= 4) queue.pop();
        queue.push(entry);
        return true;
      }
      if (
        ["missionAdded", "complete", "sleep"].includes(name) &&
        queue.length < 4
      ) {
        queue.push(entry);
        return true;
      }
      return false;
    }
    return start(entry);
  }
  function unlock() {
    if (disposed) return;
    autoplayLocked = false;
    for (const audio of prepared) audio.muted = !audible;
    // Muting never pauses or resets currentTime; resume a policy-paused element in place.
    if (current?.paused)
      Promise.resolve(current.play()).catch(() => {
        if (disposed || !current) return;
        autoplayLocked = true;
        current.muted = true;
        onAutoplayBlocked();
        Promise.resolve(current.play()).catch(() => {});
      });
  }
  function setEnabled(value) {
    if (disposed) return;
    audible = value;
    for (const audio of prepared) audio.muted = !audible || autoplayLocked;
    if (!running) {
      running = true;
      if (visible && !asleep) playEvent("occasional");
    } else if (value) unlock();
  }
  function setVisible(value) {
    visible = value;
    if (!value) stop();
    else if (running) scheduleOccasional();
  }
  function setSleeping(value) {
    if (asleep === value) return;
    asleep = value;
    clearTimeout(occasionalTimer);
    if (!value) scheduleOccasional();
  }
  function dispose() {
    running = false;
    disposed = true;
    stop();
  }
  return { playEvent, setEnabled, unlock, setVisible, setSleeping, dispose };
}
