import { describe, expect, it } from "vitest";
import { backupFilename, backupJson, parseBackup, restoreBackup } from "./backup";
import {
  addExercise,
  addSet,
  createPlan,
  emptyStore,
  finishWorkout,
  newPlanExercise,
  setExerciseKind,
  startWorkout,
  type Store,
} from "./storage";

function logSession(store: Store, at: string, exercise = "Bench Press"): Store {
  let s = startWorkout(store, at);
  s = addExercise(s, exercise);
  s = addSet(s, s.activeWorkout!.exercises[0].id, 135, 5);
  return finishWorkout(s, at);
}

describe("backup round trip", () => {
  it("parses what it writes", () => {
    const store = logSession(emptyStore(), "2026-12-01T18:00:00.000Z");
    const parsed = parseBackup(backupJson(store, "2026-12-06T12:00:00.000Z"));
    expect(parsed?.store).toEqual(store);
    expect(parsed?.exportedAt).toBe("2026-12-06T12:00:00.000Z");
  });

  it("accepts a bare store copied out of localStorage", () => {
    const store = logSession(emptyStore(), "2026-12-01T18:00:00.000Z");
    const parsed = parseBackup(JSON.stringify(store));
    expect(parsed?.store.workouts).toEqual(store.workouts);
    expect(parsed?.exportedAt).toBeUndefined();
  });

  it("upgrades old data the same way loading does", () => {
    const old = { version: 1, workouts: [], activeWorkout: null };
    const parsed = parseBackup(JSON.stringify(old));
    expect(parsed?.store.plans.length).toBeGreaterThan(0);
    expect(parsed?.store.cardioExercises.length).toBeGreaterThan(0);
  });

  it("rejects things that aren't backups", () => {
    expect(parseBackup("not json")).toBeNull();
    expect(parseBackup("null")).toBeNull();
    expect(parseBackup(JSON.stringify({ hello: "world" }))).toBeNull();
    expect(parseBackup(JSON.stringify({ app: "liftbro", format: 1, data: {} }))).toBeNull();
  });

  it("names the file by local date", () => {
    expect(backupFilename(new Date(2026, 0, 5, 23, 30))).toBe(
      "liftbro-backup-2026-01-05.json"
    );
  });
});

describe("restoreBackup", () => {
  it("replaces an empty device wholesale, plans and settings included", () => {
    let backup = logSession(emptyStore(), "2026-12-01T18:00:00.000Z");
    backup = createPlan(backup, "My Plan", [newPlanExercise("Curl")]);
    backup = setExerciseKind(backup, "Farmer Carry", "timed");
    const restored = restoreBackup(emptyStore(), backup);
    expect(restored).toEqual(backup);
  });

  it("keeps a workout in progress on the device", () => {
    const current = startWorkout(emptyStore(), "2026-12-06T18:00:00.000Z");
    const backup = logSession(emptyStore(), "2026-12-01T18:00:00.000Z");
    const restored = restoreBackup(current, backup);
    expect(restored.activeWorkout).toEqual(current.activeWorkout);
    expect(restored.workouts).toEqual(backup.workouts);
  });

  it("merges sessions without duplicating or deleting any", () => {
    const shared = logSession(emptyStore(), "2026-12-01T18:00:00.000Z");
    const backup = logSession(shared, "2026-11-28T18:00:00.000Z");
    const current = logSession(shared, "2026-12-04T18:00:00.000Z");
    const restored = restoreBackup(current, backup);
    expect(restored.workouts.map((w) => w.startedAt)).toEqual([
      "2026-11-28T18:00:00.000Z",
      "2026-12-01T18:00:00.000Z",
      "2026-12-04T18:00:00.000Z",
    ]);
    expect(restoreBackup(restored, backup)).toEqual(restored);
  });

  it("adds missing plans but leaves same-named ones alone", () => {
    const current = logSession(emptyStore(), "2026-12-04T18:00:00.000Z");
    let backup = createPlan(emptyStore(), "Mine", [newPlanExercise("Curl")]);
    backup = createPlan(backup, "Push Day", []);
    const restored = restoreBackup(current, backup);
    expect(restored.plans.filter((p) => p.name === "Mine")).toHaveLength(1);
    expect(restored.plans.filter((p) => p.name === "Push Day")).toEqual(
      current.plans.filter((p) => p.name === "Push Day")
    );
  });

  it("takes the backup's exercise kind only for exercises this device doesn't know", () => {
    let current = logSession(emptyStore(), "2026-12-04T18:00:00.000Z");
    current = setExerciseKind(current, "Rucking", "timed");
    let backup = setExerciseKind(emptyStore(), "Rucking", "cardio");
    backup = setExerciseKind(backup, "Farmer Carry", "timed");
    const restored = restoreBackup(current, backup);
    expect(restored.timedExercises).toContain("rucking");
    expect(restored.cardioExercises).not.toContain("rucking");
    expect(restored.timedExercises).toContain("farmer carry");
  });
});
