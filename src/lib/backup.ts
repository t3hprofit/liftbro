/**
 * Backup / restore of the whole store as a JSON file, so history survives a
 * cleared browser or a new phone until there's a real database. Pure: the
 * download / file picking lives in the BackupCard component.
 */
import { migrateStore, type Store } from "./storage";

export type BackupFile = {
  app: "liftbro";
  /** Bump if the wrapper itself changes. The store inside carries its own version. */
  format: 1;
  exportedAt: string;
  data: Store;
};

export function backupJson(store: Store, now = new Date().toISOString()): string {
  const file: BackupFile = { app: "liftbro", format: 1, exportedAt: now, data: store };
  return JSON.stringify(file, null, 2);
}

/** "liftbro-backup-2026-12-06.json", in local time. */
export function backupFilename(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `liftbro-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

/**
 * Read a backup file's text. Accepts the wrapped format above or a bare store
 * (e.g. copied straight out of localStorage). Older data is upgraded the same
 * way loading from localStorage does. Null if it isn't a LiftBro backup.
 * exportedAt is only known for the wrapped format.
 */
export function parseBackup(text: string): { store: Store; exportedAt?: string } | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  const wrapped = parsed as Partial<BackupFile> | null;
  const isWrapped = wrapped?.app === "liftbro";
  const store = migrateStore(isWrapped ? wrapped?.data : parsed);
  if (!store) return null;
  const exportedAt =
    isWrapped && typeof wrapped?.exportedAt === "string" ? wrapped.exportedAt : undefined;
  return { store, exportedAt };
}

/**
 * Put a backup into the current store without losing anything.
 *
 * With no history here (new phone, cleared browser) the backup simply
 * replaces it, plans and settings included. Otherwise it's a merge: sessions
 * missing here are added, plans and programs missing here are added, and
 * exercises this device hasn't classified take the backup's timed / cardio
 * setting. Restoring the same file twice changes nothing.
 */
export function restoreBackup(current: Store, backup: Store): Store {
  if (current.workouts.length === 0) {
    return { ...backup, activeWorkout: current.activeWorkout ?? backup.activeWorkout };
  }

  const workoutIds = new Set(current.workouts.map((w) => w.id));
  const workouts = [
    ...current.workouts,
    ...backup.workouts.filter((w) => !workoutIds.has(w.id)),
  ].sort((a, b) => a.startedAt.localeCompare(b.startedAt));

  const programIds = new Set(current.programs.map((p) => p.id));
  const programNames = new Set(current.programs.map((p) => p.name.toLowerCase()));
  const programs = [
    ...current.programs,
    ...backup.programs.filter(
      (p) => !programIds.has(p.id) && !programNames.has(p.name.toLowerCase())
    ),
  ];

  const planIds = new Set(current.plans.map((p) => p.id));
  const planNames = new Set(current.plans.map((p) => p.name.toLowerCase()));
  const plans = [
    ...current.plans,
    ...backup.plans.filter(
      (p) => !planIds.has(p.id) && !planNames.has(p.name.toLowerCase())
    ),
  ];

  const known = new Set([...current.timedExercises, ...current.cardioExercises]);
  const newTimed = backup.timedExercises.filter((n) => !known.has(n));
  const newCardio = backup.cardioExercises.filter((n) => !known.has(n));
  const newNoDistance = backup.cardioNoDistance.filter(
    (n) => newCardio.includes(n) && !current.cardioNoDistance.includes(n)
  );

  return {
    ...current,
    workouts,
    programs,
    plans,
    timedExercises: [...current.timedExercises, ...newTimed],
    cardioExercises: [...current.cardioExercises, ...newCardio],
    cardioNoDistance: [...current.cardioNoDistance, ...newNoDistance],
  };
}
