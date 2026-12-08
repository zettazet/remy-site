import { isOverdue } from "../shared/missionRules.js";
export const SAD_AFTER_MS = 24 * 60 * 60 * 1000;
// Read current mission history; opening the site does not reset goal inactivity.
export function getMissionMood(missions, accountCreatedAt, now = Date.now()) {
  const failedIds = missions
    .filter((mission) => isOverdue(mission, now))
    .map((mission) => mission.id)
    .sort();
  const created = Date.parse(accountCreatedAt);
  const completions = missions
    .filter((mission) => mission.done)
    .map((mission) => Date.parse(mission.completed_at))
    .filter(Number.isFinite);
  const lastCompletion = completions.length
    ? Math.max(...completions)
    : created;
  const inactive =
    Number.isFinite(lastCompletion) && now - lastCompletion >= SAD_AFTER_MS;
  return { sad: failedIds.length > 0 || inactive, failedIds };
}
