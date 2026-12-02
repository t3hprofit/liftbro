export function formatNumber(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: 1 });
}

/** "Wed, Nov 12" */
export function formatWorkoutDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

/** "6:42 PM" */
export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

/** "47 min" / "1 h 12 min" */
export function formatDuration(startIso: string, endIso: string): string {
  const mins = Math.max(
    1,
    Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000)
  );
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** "12:34" / "1:02:34" — live session clock */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const s = total % 60;
  const m = Math.floor(total / 60) % 60;
  const h = Math.floor(total / 3600);
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** "45s" / "1:30" / "1:02:05" — timed set durations */
export function formatSeconds(total: number): string {
  const t = Math.max(0, Math.round(total));
  if (t < 60) return `${t}s`;
  const s = t % 60;
  const m = Math.floor(t / 60) % 60;
  const h = Math.floor(t / 3600);
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** A duration as the two strings the min / sec boxes hold; zeros are blank. */
export type DurationParts = { min: string; sec: string };

export function secondsToParts(total?: number): DurationParts {
  const t = Math.max(0, Math.round(total ?? 0));
  const min = Math.floor(t / 60);
  const sec = t % 60;
  return { min: min ? String(min) : "", sec: sec ? String(sec) : "" };
}

/**
 * Seconds from the min / sec boxes. Both blank → undefined (nothing entered);
 * non-digits or a zero total → null (invalid). Sec over 59 just adds up, so
 * "0 min 90 sec" is 90 seconds. Separate boxes because the phone number pad
 * has no colon to type "1:30" with.
 */
export function partsToSeconds({ min, sec }: DurationParts): number | null | undefined {
  const m = min.trim();
  const s = sec.trim();
  if (!m && !s) return undefined;
  if ((m && !/^\d+$/.test(m)) || (s && !/^\d+$/.test(s))) return null;
  const total = Number(m || 0) * 60 + Number(s || 0);
  return total > 0 ? total : null;
}

/** "2.85 mi" — up to two decimals, which is what treadmills show. */
export function formatDistance(miles: number): string {
  return `${miles.toLocaleString("en-US", { maximumFractionDigits: 2 })} mi`;
}

type SetLike = {
  weight: number;
  reps: number;
  seconds?: number;
  distance?: number;
  calories?: number;
};

/** True for a cardio entry (has a distance or calories). A time-only cardio
 *  entry is indistinguishable from a timed set, and displays the same. */
export function isCardioSet(set: SetLike): boolean {
  return set.distance != null || set.calories != null;
}

/** One logged set, however it was logged: "135×8", "45s" or
 *  "32:15 · 2.85 mi · 64 cal". */
export function formatSet(set: SetLike): string {
  if (isCardioSet(set)) {
    return [
      set.seconds != null ? formatSeconds(set.seconds) : null,
      set.distance != null ? formatDistance(set.distance) : null,
      set.calories != null ? `${formatNumber(set.calories)} cal` : null,
    ]
      .filter(Boolean)
      .join(" · ");
  }
  return set.seconds != null ? formatSeconds(set.seconds) : `${formatNumber(set.weight)}×${set.reps}`;
}
