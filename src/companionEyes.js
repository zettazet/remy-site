// The supplied model's full upper-eyelid closures are morph targets 5 and 7.
export function createCompanionEyes(
  root,
  targets = ["5", "7"],
  onState = () => {},
) {
  const controls = [];
  root.traverse((object) => {
    if (!object.morphTargetInfluences || !object.morphTargetDictionary) return;
    for (const name of targets) {
      const index = object.morphTargetDictionary[name];
      if (index !== undefined)
        controls.push({
          object,
          index,
          original: object.morphTargetInfluences[index],
        });
    }
  });
  let sleeping = false,
    amount = 0,
    dirty = false,
    state;
  function publish(value) {
    if (state !== value) {
      state = value;
      onState(value);
    }
  }
  publish("open");
  return {
    setSleeping(value) {
      sleeping = value;
      dirty = true;
    },
    update(delta) {
      if (!sleeping && !dirty && amount === 0) return;
      amount = Math.max(
        0,
        Math.min(1, amount + ((sleeping ? 1 : -1) * delta) / 0.15),
      );
      for (const { object, index, original } of controls)
        object.morphTargetInfluences[index] =
          original + (1 - original) * amount;
      publish(
        amount === 1 ? "closed" : amount === 0 ? "open" : "transitioning",
      );
      dirty = amount !== 0;
    },
  };
}
