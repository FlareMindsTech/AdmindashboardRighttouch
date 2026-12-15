export const COMPLAINT_AGE_THRESHOLDS = Object.freeze({
  AMBER_HOURS: 24,
  RED_HOURS: 48,
});

export function getComplaintAgeMeta(createdAt, nowMs = Date.now()) {
  if (!createdAt) {
    return { hours: 0, label: "—", colorScheme: "gray", tier: "normal" };
  }
  const ts = new Date(createdAt).getTime();
  if (!Number.isFinite(ts)) {
    return { hours: 0, label: "—", colorScheme: "gray", tier: "normal" };
  }
  const hours = Math.max(0, (nowMs - ts) / (1000 * 60 * 60));
  const label =
    hours < 1
      ? `${Math.max(1, Math.round(hours * 60))}m`
      : hours < 48
      ? `${Math.floor(hours)}h`
      : `${Math.floor(hours / 24)}d ${Math.floor(hours % 24)}h`;

  if (hours > COMPLAINT_AGE_THRESHOLDS.RED_HOURS) {
    return { hours, label, colorScheme: "red", tier: "red" };
  }
  if (hours >= COMPLAINT_AGE_THRESHOLDS.AMBER_HOURS) {
    return { hours, label, colorScheme: "orange", tier: "amber" };
  }
  return { hours, label, colorScheme: "gray", tier: "normal" };
}
