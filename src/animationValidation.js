// Names and durations alone do not prove that an export contains movement.
export function hasAnimatedValues(
  times,
  values,
  interpolation = "LINEAR",
  epsilon = 1e-6,
) {
  if (times.length < 2 || times[times.length - 1] <= times[0]) return false;
  const cubic = interpolation === "CUBICSPLINE";
  const stride = values.length / times.length;
  const width = cubic ? stride / 3 : stride;
  if (!Number.isInteger(width) || width < 1) return false;
  const offset = cubic ? width : 0;
  for (let frame = 0; frame < times.length; frame++) {
    for (let component = 0; component < width; component++) {
      if (
        Math.abs(
          values[frame * stride + offset + component] -
            values[offset + component],
        ) > epsilon
      )
        return true;
      // Cubic tangents can produce motion between identical endpoint poses.
      if (
        cubic &&
        (Math.abs(values[frame * stride + component]) > epsilon ||
          Math.abs(values[frame * stride + 2 * width + component]) > epsilon)
      )
        return true;
    }
  }
  return false;
}
export function clipHasMotion(clip) {
  return clip.tracks.some((track) =>
    hasAnimatedValues(
      track.times,
      track.values,
      track.createInterpolant?.isInterpolantFactoryMethodGLTFCubicSpline
        ? "CUBICSPLINE"
        : "LINEAR",
    ),
  );
}
