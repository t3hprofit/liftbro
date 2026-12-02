import { describe, expect, it } from "vitest";
import {
  addCardioSet,
  addExercise,
  addSet,
  addProgram,
  addTimedSet,
  cancelWorkout,
  convertSetsToTime,
  createPlan,
  createProgram,
  deletePlan,
  deleteWorkout,
  emptyStore,
  exerciseKey,
  exerciseKind,
  exerciseNameSuggestions,
  filterExerciseNames,
  finishWorkout,
  isTimed,
  isValidTarget,
  lastPerformance,
  LIBRARY_VERSION,
  loadStore,
  newPlanExercise,
  nextPlan,
  planGroups,
  PROGRAM_LIBRARY,
  programIdByName,
  programsByLevel,
  recentExerciseNames,
  removeExercise,
  removeSet,
  SEED_CARDIO_EXERCISES,
  SEED_NO_DISTANCE_EXERCISES,
  setTracksDistance,
  tracksDistance,
  SEED_TIMED_EXERCISES,
  setExerciseKind,
  setExerciseTimed,
  saveStore,
  SEED_EXERCISES,
  starterPlans,
  startWorkout,
  syncLibrary,
  unconvertedSets,
  upgradeLegacyTimedSets,
  updatePlan,
  workoutDistance,
  workoutSetCount,
  workoutVolume,
  type Store,
} from "./storage";

function storeWithLoggedSets(): Store {
  let s = startWorkout(emptyStore(), "2026-11-12T18:00:00.000Z");
  s = addExercise(s, "Bench Press");
  const benchId = s.activeWorkout!.exercises[0].id;
  s = addSet(s, benchId, 135, 5);
  s = addSet(s, benchId, 145, 3);
  return s;
}

describe("workout lifecycle", () => {
  it("starts a workout with no exercises", () => {
    const s = startWorkout(emptyStore(), "2026-11-12T18:00:00.000Z");
    expect(s.activeWorkout).not.toBeNull();
    expect(s.activeWorkout!.exercises).toEqual([]);
    expect(s.activeWorkout!.startedAt).toBe("2026-11-12T18:00:00.000Z");
  });

  it("does not start a second workout while one is active", () => {
    const s = startWorkout(emptyStore());
    const again = startWorkout(s);
    expect(again.activeWorkout!.id).toBe(s.activeWorkout!.id);
  });

  it("finishes a workout into history with finishedAt", () => {
    const s = finishWorkout(storeWithLoggedSets(), "2026-11-12T19:00:00.000Z");
    expect(s.activeWorkout).toBeNull();
    expect(s.workouts).toHaveLength(1);
    expect(s.workouts[0].finishedAt).toBe("2026-11-12T19:00:00.000Z");
    expect(s.workouts[0].exercises[0].sets).toHaveLength(2);
  });

  it("discards an empty session instead of saving junk", () => {
    const s = finishWorkout(startWorkout(emptyStore()));
    expect(s.activeWorkout).toBeNull();
    expect(s.workouts).toHaveLength(0);
  });

  it("drops exercises with zero sets on finish", () => {
    let s = storeWithLoggedSets();
    s = addExercise(s, "Squat"); // never logged
    s = finishWorkout(s);
    expect(s.workouts[0].exercises).toHaveLength(1);
    expect(s.workouts[0].exercises[0].name).toBe("Bench Press");
  });

  it("cancels the active workout without touching history", () => {
    const s = cancelWorkout(storeWithLoggedSets());
    expect(s.activeWorkout).toBeNull();
    expect(s.workouts).toHaveLength(0);
  });

  it("deletes a workout from history", () => {
    const s = finishWorkout(storeWithLoggedSets());
    const emptied = deleteWorkout(s, s.workouts[0].id);
    expect(emptied.workouts).toHaveLength(0);
  });
});

describe("sets and exercises", () => {
  it("adds and removes sets", () => {
    let s = storeWithLoggedSets();
    const exercise = s.activeWorkout!.exercises[0];
    expect(exercise.sets).toHaveLength(2);
    s = removeSet(s, exercise.id, exercise.sets[0].id);
    expect(s.activeWorkout!.exercises[0].sets).toHaveLength(1);
    expect(s.activeWorkout!.exercises[0].sets[0].weight).toBe(145);
  });

  it("rejects invalid sets", () => {
    let s = startWorkout(emptyStore());
    s = addExercise(s, "Squat");
    const id = s.activeWorkout!.exercises[0].id;
    expect(addSet(s, id, NaN, 5).activeWorkout!.exercises[0].sets).toHaveLength(0);
    expect(addSet(s, id, -10, 5).activeWorkout!.exercises[0].sets).toHaveLength(0);
    expect(addSet(s, id, 100, 0).activeWorkout!.exercises[0].sets).toHaveLength(0);
    expect(addSet(s, id, 100, 2.5).activeWorkout!.exercises[0].sets).toHaveLength(0);
  });

  it("allows zero weight for bodyweight work", () => {
    let s = startWorkout(emptyStore());
    s = addExercise(s, "Pull-Up");
    const id = s.activeWorkout!.exercises[0].id;
    s = addSet(s, id, 0, 10);
    expect(s.activeWorkout!.exercises[0].sets).toHaveLength(1);
  });

  it("ignores blank exercise names", () => {
    const s = addExercise(startWorkout(emptyStore()), "   ");
    expect(s.activeWorkout!.exercises).toHaveLength(0);
  });

  it("removes an exercise with its sets", () => {
    let s = storeWithLoggedSets();
    s = removeExercise(s, s.activeWorkout!.exercises[0].id);
    expect(s.activeWorkout!.exercises).toHaveLength(0);
  });
});

describe("derived stats", () => {
  it("computes volume as Σ weight × reps", () => {
    const s = storeWithLoggedSets();
    expect(workoutVolume(s.activeWorkout!)).toBe(135 * 5 + 145 * 3);
  });

  it("counts sets across exercises", () => {
    let s = storeWithLoggedSets();
    s = addExercise(s, "Squat");
    const squatId = s.activeWorkout!.exercises[1].id;
    s = addSet(s, squatId, 225, 5);
    expect(workoutSetCount(s.activeWorkout!)).toBe(3);
  });
});

describe("exercise suggestions", () => {
  it("includes seeds plus logged names, deduped case-insensitively", () => {
    let s = startWorkout(emptyStore());
    s = addExercise(s, "bench press"); // same as seed, different case
    s = addExercise(s, "Zercher Squat"); // custom
    const suggestions = exerciseNameSuggestions(s);
    expect(suggestions).toContain("Zercher Squat");
    expect(
      suggestions.filter((n) => n.toLowerCase() === "bench press")
    ).toHaveLength(1);
    expect(suggestions.length).toBe(SEED_EXERCISES.length + 1);
  });
});

describe("persistence", () => {
  it("round-trips through localStorage", () => {
    const s = finishWorkout(storeWithLoggedSets());
    saveStore(s);
    expect(loadStore()).toEqual(s);
  });

  it("returns an empty store for missing or corrupt data", () => {
    const fresh = (s: Store) =>
      s.workouts.length === 0 &&
      s.activeWorkout === null &&
      s.plans.map((p) => p.name).join() === starterPlans().map((p) => p.name).join();
    expect(fresh(loadStore())).toBe(true);
    localStorage.setItem("liftbro.v1", "not json {");
    expect(fresh(loadStore())).toBe(true);
    localStorage.setItem("liftbro.v1", JSON.stringify({ version: 99 }));
    expect(fresh(loadStore())).toBe(true);
  });

  it("gives pre-plans data the whole library", () => {
    localStorage.setItem(
      "liftbro.v1",
      JSON.stringify({ version: 1, workouts: [], activeWorkout: null })
    );
    const s = loadStore();
    expect(s.plans.length).toBe(starterPlans().length);
    expect(s.libraryVersion).toBe(LIBRARY_VERSION);
  });

  it("adds only new programs to first-release data, keeping deletions", () => {
    // First plans release: PPL + Upper/Lower, user deleted Upper/Lower, no libraryVersion.
    const v1 = { ...emptyStore(), plans: [] as Store["plans"] };
    const ppl = addProgram(v1, "ppl");
    localStorage.setItem(
      "liftbro.v1",
      JSON.stringify({ version: 1, workouts: [], activeWorkout: null, plans: ppl.plans })
    );
    const s = loadStore();
    const names = s.plans.map((p) => p.name);
    expect(names).toContain("Push Day");
    expect(names).not.toContain("Upper"); // since: 1, already offered
    expect(names).toContain("Full Body"); // since: 2, new
    expect(names).toContain("GZCLP Day 1");
    expect(names).toContain("Arnold: Legs");
    expect(s.libraryVersion).toBe(LIBRARY_VERSION);
  });

  it("adds the bodyweight circuits to version-2 stores", () => {
    localStorage.setItem(
      "liftbro.v1",
      JSON.stringify({
        version: 1,
        workouts: [],
        activeWorkout: null,
        plans: [],
        libraryVersion: 2,
      })
    );
    const names = loadStore().plans.map((p) => p.name);
    expect(names).toEqual(["Bodyweight Circuit", "Bodyweight Burner"]);
  });

  it("leaves an up-to-date emptied list alone", () => {
    localStorage.setItem(
      "liftbro.v1",
      JSON.stringify({
        version: 1,
        workouts: [],
        activeWorkout: null,
        plans: [],
        libraryVersion: LIBRARY_VERSION,
      })
    );
    expect(loadStore().plans).toEqual([]);
    expect(syncLibrary(loadStore()).plans).toEqual([]);
  });
});

describe("exercise picker helpers", () => {
  function finished(names: string[], day: number): Store {
    let s = startWorkout(emptyStore(), `2026-11-${String(day).padStart(2, "0")}T18:00:00.000Z`);
    for (const n of names) {
      s = addExercise(s, n);
      const ex = s.activeWorkout!.exercises.at(-1)!;
      s = addSet(s, ex.id, 100, 5);
    }
    return finishWorkout(s);
  }

  it("lists recent exercises newest first, deduped, capped", () => {
    let s = finished(["Squat", "Leg Press"], 1);
    s = { ...s, workouts: [...s.workouts, ...finished(["Bench Press", "squat"], 2).workouts] };
    expect(recentExerciseNames(s)).toEqual(["Bench Press", "squat", "Leg Press"]);
    expect(recentExerciseNames(s, 1)).toEqual(["Bench Press"]);
  });

  it("counts the active session as most recent", () => {
    let s = finished(["Squat"], 1);
    s = startWorkout(s);
    s = addExercise(s, "Deadlift");
    expect(recentExerciseNames(s)).toEqual(["Deadlift", "Squat"]);
  });

  it("returns nothing recent for a fresh store", () => {
    expect(recentExerciseNames(emptyStore())).toEqual([]);
  });

  it("filters by every token, case-insensitively", () => {
    const names = ["Bench Press", "Incline Bench Press", "Leg Press", "Squat"];
    expect(filterExerciseNames(names, "")).toEqual(names);
    expect(filterExerciseNames(names, "  ")).toEqual(names);
    expect(filterExerciseNames(names, "press")).toEqual([
      "Bench Press",
      "Incline Bench Press",
      "Leg Press",
    ]);
    expect(filterExerciseNames(names, "inc bench")).toEqual(["Incline Bench Press"]);
    expect(filterExerciseNames(names, "zzz")).toEqual([]);
  });
});

describe("plans", () => {
  it("ships with the whole library, every plan with valid targets", () => {
    const s = emptyStore();
    const expected = PROGRAM_LIBRARY.flatMap((p) => p.plans.map((d) => d.name));
    expect(s.plans.map((p) => p.name)).toEqual(expected);
    expect(s.plans.map((p) => p.name)).toContain("Push Day");
    for (const p of s.plans) {
      expect(p.programId).toBeTruthy();
      expect(p.exercises.length).toBeGreaterThan(0);
      for (const e of p.exercises) {
        expect(e.target.sets).toBeGreaterThan(0);
        expect(e.target.reps).toBeGreaterThan(0);
      }
    }
  });

  it("creates, updates and deletes a plan", () => {
    let s = createPlan({ ...emptyStore(), plans: [] }, "  Arms  ", [
      newPlanExercise("Dumbbell Curl", { sets: 3, reps: 12 }),
      newPlanExercise("   ", { sets: 3, reps: 12 }), // blank → dropped
      newPlanExercise("Skullcrusher", { sets: 0, reps: 12 }), // bad target → dropped
    ]);
    expect(s.plans).toHaveLength(1);
    expect(s.plans[0].name).toBe("Arms");
    expect(s.plans[0].exercises.map((e) => e.name)).toEqual(["Dumbbell Curl"]);

    const renamed = { ...s.plans[0], name: "Gun Show" };
    s = updatePlan(s, renamed);
    expect(s.plans[0].name).toBe("Gun Show");

    s = deletePlan(s, s.plans[0].id);
    expect(s.plans).toHaveLength(0);
  });

  it("ignores blank names and unknown ids", () => {
    const base = { ...emptyStore(), plans: [] as Store["plans"] };
    expect(createPlan(base, "   ", [])).toBe(base);
    expect(updatePlan(base, { id: "nope", name: "X", exercises: [] })).toBe(base);
  });

  it("starts a workout from a plan with exercises and targets pre-loaded", () => {
    const base = emptyStore();
    const push = base.plans.find((p) => p.name === "Push Day")!;
    const s = startWorkout(base, "2026-11-12T18:00:00.000Z", push);
    const w = s.activeWorkout!;
    expect(w.planId).toBe(push.id);
    expect(w.planName).toBe("Push Day");
    expect(w.exercises.map((e) => e.name)).toEqual(push.exercises.map((e) => e.name));
    expect(w.exercises[0].target).toEqual(push.exercises[0].target);
    expect(w.exercises[0].sets).toEqual([]);
    // ids are fresh, not shared with the plan
    expect(w.exercises[0].id).not.toBe(push.exercises[0].id);
  });

  it("keeps plan name in history after the plan is deleted", () => {
    const base = emptyStore();
    const push = base.plans.find((p) => p.name === "Push Day")!;
    let s = startWorkout(base, "2026-11-12T18:00:00.000Z", push);
    s = addSet(s, s.activeWorkout!.exercises[0].id, 135, 5);
    s = finishWorkout(s);
    s = deletePlan(s, push.id);
    expect(s.workouts[0].planName).toBe("Push Day");
  });

  it("includes plan exercise names in suggestions", () => {
    const s = createPlan({ ...emptyStore(), plans: [] }, "Odd", [
      newPlanExercise("Zercher Squat"),
    ]);
    expect(exerciseNameSuggestions(s)).toContain("Zercher Squat");
  });
});

describe("library and guidance", () => {
  const byName = (s: Store, name: string) => s.plans.find((p) => p.name === name)!;

  function doPlan(s: Store, name: string, day: string): Store {
    const plan = byName(s, name);
    let next = startWorkout(s, `2026-11-${day}T18:00:00.000Z`, plan);
    next = addSet(next, next.activeWorkout!.exercises[0].id, 100, 5);
    return finishWorkout(next);
  }

  it("addProgram adds a program's plans and skips names already present", () => {
    const base = { ...emptyStore(), plans: [] as Store["plans"] };
    let s = addProgram(base, "gzclp");
    expect(s.plans.map((p) => p.name)).toEqual([
      "GZCLP Day 1",
      "GZCLP Day 2",
      "GZCLP Day 3",
      "GZCLP Day 4",
    ]);
    expect(s.plans[0].programId).toBe("gzclp");
    s = deletePlan(s, s.plans[1].id);
    s = addProgram(s, "gzclp"); // only Day 2 comes back
    expect(s.plans).toHaveLength(4);
    expect(addProgram(s, "nope")).toBe(s);
  });

  it("pull day no longer asks for pull-ups", () => {
    const pull = byName(emptyStore(), "Pull Day");
    expect(pull.exercises.map((e) => e.name)).not.toContain("Pull-Up");
    expect(pull.exercises.map((e) => e.name)).toContain("Lat Pulldown");
  });

  it("suggests the next day in a program, wrapping at the end", () => {
    let s = emptyStore();
    expect(nextPlan(s)).toBeNull();
    s = doPlan(s, "GZCLP Day 1", "01");
    expect(nextPlan(s)!.name).toBe("GZCLP Day 2");
    s = doPlan(s, "GZCLP Day 4", "02");
    expect(nextPlan(s)!.name).toBe("GZCLP Day 1");
  });

  it("suggests the same plan for single-day programs and custom plans", () => {
    let s = doPlan(emptyStore(), "Full Body", "01");
    expect(nextPlan(s)!.name).toBe("Full Body");
    s = createPlan(s, "Arms", [newPlanExercise("Dumbbell Curl")]);
    s = doPlan(s, "Arms", "02");
    expect(nextPlan(s)!.name).toBe("Arms");
  });

  it("suggests nothing after freestyle or when the plan is gone", () => {
    let s = startWorkout(emptyStore(), "2026-11-01T18:00:00.000Z");
    s = addExercise(s, "Squat");
    s = addSet(s, s.activeWorkout!.exercises[0].id, 100, 5);
    s = finishWorkout(s);
    expect(nextPlan(s)).toBeNull();
    s = doPlan(s, "Full Body", "02");
    s = deletePlan(s, byName(s, "Full Body").id);
    expect(nextPlan(s)).toBeNull();
  });

  it("finds the last logged sets for an exercise, case-insensitively", () => {
    let s = startWorkout(emptyStore(), "2026-11-01T18:00:00.000Z");
    s = addExercise(s, "Bench Press");
    const id = s.activeWorkout!.exercises[0].id;
    s = addSet(s, id, 135, 8);
    s = addSet(s, id, 140, 6);
    s = finishWorkout(s);
    expect(lastPerformance(s, "bench press")!.sets.map((x) => x.weight)).toEqual([135, 140]);
    expect(lastPerformance(s, "bench press")!.date).toBe("2026-11-01T18:00:00.000Z");
    expect(lastPerformance(s, "Squat")).toBeNull();
    // the active workout doesn't count — only finished history
    s = startWorkout(s);
    s = addExercise(s, "Squat");
    expect(lastPerformance(s, "Squat")).toBeNull();
  });
});

describe("plan grouping", () => {
  const byName = (s: Store, name: string) => s.plans.find((p) => p.name === name)!;

  function doPlan(s: Store, name: string, day: string): Store {
    const plan = byName(s, name);
    let next = startWorkout(s, `2026-11-${day}T18:00:00.000Z`, plan);
    next = addSet(next, next.activeWorkout!.exercises[0].id, 100, 5);
    return finishWorkout(next);
  }

  it("sorts the library easiest-first", () => {
    const levels = programsByLevel().map((p) => p.level);
    expect(levels).toEqual([...levels].sort((a, b) =>
      ["Beginner", "Intermediate", "Advanced"].indexOf(a) -
      ["Beginner", "Intermediate", "Advanced"].indexOf(b)
    ));
    expect(programsByLevel()[0].level).toBe("Beginner");
  });

  it("groups custom plans first, then the library easiest-first", () => {
    const s = createPlan(emptyStore(), "Arms", [newPlanExercise("Dumbbell Curl")]);
    const groups = planGroups(s);
    expect(groups[0].label).toBe("My plans");
    expect(groups.slice(1).map((g) => g.level)).toEqual([
      "Beginner",
      "Beginner",
      "Beginner",
      "Intermediate",
      "Intermediate",
      "Intermediate",
      "Advanced",
    ]);
  });

  it("puts the most recently used program on top, skipping freestyle", () => {
    let s = doPlan(emptyStore(), "Arnold: Legs", "01");
    // a freestyle session afterwards shouldn't change the top group
    s = startWorkout(s, "2026-11-02T18:00:00.000Z");
    s = addExercise(s, "Squat");
    s = addSet(s, s.activeWorkout!.exercises[0].id, 100, 5);
    s = finishWorkout(s);
    const groups = planGroups(s);
    expect(groups[0].key).toBe("arnold");
    expect(groups.slice(1).map((g) => g.level)).toEqual([
      "Beginner",
      "Beginner",
      "Beginner",
      "Intermediate",
      "Intermediate",
      "Intermediate",
    ]);
  });

  it("puts custom plans on top when one was used last", () => {
    let s = createPlan(emptyStore(), "Arms", [newPlanExercise("Dumbbell Curl")]);
    s = doPlan(s, "Arms", "01");
    expect(planGroups(s)[0].label).toBe("My plans");
  });

  it("falls back to level order when the last-used plan is gone", () => {
    let s = doPlan(emptyStore(), "Arnold: Legs", "01");
    for (const p of [...s.plans].filter((x) => x.programId === "arnold")) {
      s = deletePlan(s, p.id);
    }
    expect(planGroups(s)[0].level).toBe("Beginner");
  });
});

describe("custom programs", () => {
  const byName = (s: Store, name: string) => s.plans.find((p) => p.name === name)!;

  function buildSplit(): Store {
    let s = createProgram(emptyStore(), "Bro Split");
    const id = programIdByName(s, "Bro Split")!;
    s = createPlan(s, "Bro Day A", [newPlanExercise("Bench Press")], id);
    s = createPlan(s, "Bro Day B", [newPlanExercise("Squat")], id);
    return s;
  }

  function doPlan(s: Store, name: string, day: string): Store {
    let next = startWorkout(s, `2026-11-${day}T18:00:00.000Z`, byName(s, name));
    next = addSet(next, next.activeWorkout!.exercises[0].id, 100, 5);
    return finishWorkout(next);
  }

  it("cycles a custom program's plans through Next up", () => {
    let s = doPlan(buildSplit(), "Bro Day A", "01");
    expect(nextPlan(s)!.name).toBe("Bro Day B");
    s = doPlan(s, "Bro Day B", "02");
    expect(nextPlan(s)!.name).toBe("Bro Day A");
  });

  it("ignores blank and duplicate program names, resolves library names", () => {
    let s = createProgram(emptyStore(), "   ");
    expect(s.programs).toEqual([]);
    s = createProgram(s, "Bro Split");
    s = createProgram(s, "bro split");
    expect(s.programs).toHaveLength(1);
    expect(createProgram(s, "GZCLP").programs).toHaveLength(1);
    expect(programIdByName(s, "gzclp")).toBe("gzclp");
    expect(programIdByName(s, "Bro Split")).toBe(s.programs[0].id);
  });

  it("groups custom programs first, then My plans, then the library", () => {
    let s = buildSplit();
    s = createPlan(s, "Arms", [newPlanExercise("Dumbbell Curl")]);
    const groups = planGroups(s);
    expect(groups[0].label).toBe("Bro Split");
    expect(groups[0].plans.map((p) => p.name)).toEqual(["Bro Day A", "Bro Day B"]);
    expect(groups[1].label).toBe("My plans");
    expect(groups[2].level).toBe("Beginner");
  });

  it("bumps a library group above custom ones when it was used last", () => {
    const s = doPlan(buildSplit(), "Full Body", "01");
    const groups = planGroups(s);
    expect(groups[0].key).toBe("full-body");
    expect(groups[1].label).toBe("Bro Split");
  });

  it("keeps the custom program on top after training from it", () => {
    let s = doPlan(buildSplit(), "Full Body", "01");
    s = doPlan(s, "Bro Day A", "02");
    expect(planGroups(s)[0].label).toBe("Bro Split");
  });

  it("removes a program when its last plan is deleted", () => {
    let s = buildSplit();
    s = deletePlan(s, byName(s, "Bro Day A").id);
    expect(s.programs).toHaveLength(1);
    s = deletePlan(s, byName(s, "Bro Day B").id);
    expect(s.programs).toEqual([]);
  });

  it("removes a program when its last plan is moved out", () => {
    let s = createProgram(emptyStore(), "Solo");
    s = createPlan(s, "Solo Day", [newPlanExercise("Squat")], programIdByName(s, "Solo"));
    s = updatePlan(s, { ...byName(s, "Solo Day"), programId: undefined });
    expect(s.programs).toEqual([]);
    expect(byName(s, "Solo Day")).toBeDefined();
  });

  it("survives save/load, and old data defaults to no programs", () => {
    saveStore(buildSplit());
    expect(loadStore().programs.map((p) => p.name)).toEqual(["Bro Split"]);
    localStorage.setItem(
      "liftbro.v1",
      JSON.stringify({
        version: 1,
        workouts: [],
        activeWorkout: null,
        plans: [],
        libraryVersion: LIBRARY_VERSION,
      })
    );
    expect(loadStore().programs).toEqual([]);
  });
});

describe("timed exercises", () => {
  function ropesHistory(): Store {
    // Owner logged battle ropes as 0 lb × seconds before timed sets existed.
    let s = { ...emptyStore(), timedExercises: [] as string[] };
    s = startWorkout(s, "2026-11-01T18:00:00.000Z");
    s = addExercise(s, "Battle Ropes");
    const id = s.activeWorkout!.exercises[0].id;
    s = addSet(s, id, 0, 30);
    s = addSet(s, id, 0, 45);
    return finishWorkout(s);
  }

  it("seeds plank and ropes as timed for new stores, and for pre-timed data", () => {
    expect(isTimed(emptyStore(), "plank")).toBe(true);
    expect(isTimed(emptyStore(), "Squat")).toBe(false);
    localStorage.setItem(
      "liftbro.v1",
      JSON.stringify({ version: 1, workouts: [], activeWorkout: null, plans: [], libraryVersion: 2 })
    );
    expect(loadStore().timedExercises).toEqual(SEED_TIMED_EXERCISES.map(exerciseKey));
    localStorage.setItem(
      "liftbro.v1",
      JSON.stringify({ version: 1, workouts: [], activeWorkout: null, plans: [], libraryVersion: 2, timedExercises: [] })
    );
    expect(loadStore().timedExercises).toEqual([]);
  });

  it("marks and unmarks exercises case-insensitively, idempotently", () => {
    let s = { ...emptyStore(), timedExercises: [] as string[] };
    s = setExerciseTimed(s, "  Battle Ropes ", true);
    expect(isTimed(s, "battle ropes")).toBe(true);
    expect(setExerciseTimed(s, "BATTLE ROPES", true)).toBe(s);
    s = setExerciseTimed(s, "battle ropes", false);
    expect(s.timedExercises).toEqual([]);
    expect(setExerciseTimed(s, "   ", true)).toBe(s);
  });

  it("logs timed sets and rejects bad durations", () => {
    let s = startWorkout(emptyStore());
    s = addExercise(s, "Plank");
    const id = s.activeWorkout!.exercises[0].id;
    s = addTimedSet(s, id, 45);
    expect(s.activeWorkout!.exercises[0].sets[0]).toMatchObject({ weight: 0, reps: 0, seconds: 45 });
    expect(addTimedSet(s, id, 0).activeWorkout!.exercises[0].sets).toHaveLength(1);
    expect(addTimedSet(s, id, 2.5).activeWorkout!.exercises[0].sets).toHaveLength(1);
    expect(workoutVolume(s.activeWorkout!)).toBe(0);
    expect(workoutSetCount(s.activeWorkout!)).toBe(1);
  });

  it("converts past sets reading seconds from reps or weight, skipping zeros", () => {
    const s = ropesHistory();
    expect(unconvertedSets(s, "battle ropes").map((x) => x.reps)).toEqual([30, 45]);

    const fromReps = convertSetsToTime(s, "Battle Ropes", "reps");
    expect(fromReps.workouts[0].exercises[0].sets.map((x) => x.seconds)).toEqual([30, 45]);
    expect(fromReps.workouts[0].exercises[0].sets[0]).toMatchObject({ weight: 0, reps: 0 });
    expect(unconvertedSets(fromReps, "battle ropes")).toEqual([]);
    // already converted sets are left alone on a second pass
    expect(convertSetsToTime(fromReps, "Battle Ropes", "weight").workouts[0].exercises[0].sets)
      .toEqual(fromReps.workouts[0].exercises[0].sets);

    // weight column was 0, so nothing converts and nothing is lost
    const fromWeight = convertSetsToTime(s, "Battle Ropes", "weight");
    expect(fromWeight.workouts[0].exercises[0].sets.map((x) => x.seconds)).toEqual([undefined, undefined]);
    expect(fromWeight.workouts[0].exercises[0].sets.map((x) => x.reps)).toEqual([30, 45]);
  });

  it("converts the active session too, and leaves other exercises alone", () => {
    let s = ropesHistory();
    s = startWorkout(s, "2026-11-02T18:00:00.000Z");
    s = addExercise(s, "battle ropes");
    s = addExercise(s, "Squat");
    const [ropes, squat] = s.activeWorkout!.exercises;
    s = addSet(s, ropes.id, 0, 60);
    s = addSet(s, squat.id, 225, 5);
    s = convertSetsToTime(s, "Battle Ropes", "reps");
    expect(s.activeWorkout!.exercises[0].sets[0].seconds).toBe(60);
    expect(s.activeWorkout!.exercises[1].sets[0]).toMatchObject({ weight: 225, reps: 5 });
    expect(s.activeWorkout!.exercises[1].sets[0].seconds).toBeUndefined();
  });

  it("validates targets as reps xor seconds", () => {
    expect(isValidTarget({ sets: 3, reps: 10 })).toBe(true);
    expect(isValidTarget({ sets: 3, seconds: 45 })).toBe(true);
    expect(isValidTarget({ sets: 3 })).toBe(false);
    expect(isValidTarget({ sets: 3, reps: 10, seconds: 45 })).toBe(false);
    expect(isValidTarget({ sets: 0, reps: 10 })).toBe(false);
    expect(isValidTarget({ sets: 3, seconds: 0 })).toBe(false);
  });

  it("round-trips timed plan targets into a workout", () => {
    let s = createPlan({ ...emptyStore(), plans: [] }, "Core", [
      newPlanExercise("Plank", { sets: 3, seconds: 60 }),
    ]);
    s = startWorkout(s, "2026-11-01T18:00:00.000Z", s.plans[0]);
    expect(s.activeWorkout!.exercises[0].target).toEqual({ sets: 3, seconds: 60 });
  });

  it("reports the last timed performance like any other", () => {
    let s = startWorkout(emptyStore(), "2026-11-01T18:00:00.000Z");
    s = addExercise(s, "Plank");
    s = addTimedSet(s, s.activeWorkout!.exercises[0].id, 50);
    s = finishWorkout(s);
    expect(lastPerformance(s, "plank")!.sets[0].seconds).toBe(50);
  });
});

describe("upgrading hand-named timed exercises", () => {
  const legacy = (exercises: { name: string; sets: [number, number][] }[]) => ({
    version: 1,
    workouts: [
      {
        id: "w1",
        startedAt: "2026-11-20T18:00:00.000Z",
        finishedAt: "2026-11-20T18:40:00.000Z",
        exercises: exercises.map((e, i) => ({
          id: `e${i}`,
          name: e.name,
          sets: e.sets.map(([weight, reps], j) => ({ id: `s${i}${j}`, weight, reps })),
        })),
      },
    ],
    activeWorkout: null,
    plans: [],
    libraryVersion: 2,
  });

  it("matches names ignoring case, spacing and a trailing s", () => {
    expect(exerciseKey("Battle rope")).toBe(exerciseKey("  battle  ROPES "));
    expect(exerciseKey("Dip")).toBe(exerciseKey("Dips"));
    expect(exerciseKey("Press")).not.toBe(exerciseKey("Pres"));
    expect(exerciseKey("abs")).toBe("abs"); // too short to strip
    expect(isTimed(emptyStore(), "Battle rope")).toBe(true);
    expect(isTimed(emptyStore(), "PLANKS")).toBe(true);
  });

  it("converts 'Battle rope' sets on the first load after the update", () => {
    localStorage.setItem(
      "liftbro.v1",
      JSON.stringify(
        legacy([
          { name: "Battle rope", sets: [[0, 30], [0, 45]] },
          { name: "Squat", sets: [[185, 5]] },
        ])
      )
    );
    const s = loadStore();
    const [ropes, squat] = s.workouts[0].exercises;
    expect(ropes.sets.map((x) => x.seconds)).toEqual([30, 45]);
    expect(squat.sets[0]).toMatchObject({ weight: 185, reps: 5 });
    expect(unconvertedSets(s, "battle ropes")).toEqual([]);
    // and it's a one-shot: the saved store now has timedExercises, so a
    // later load doesn't touch anything
    saveStore(s);
    expect(loadStore()).toEqual(s);
  });

  it("reads seconds from the weight column when that's where they were", () => {
    localStorage.setItem(
      "liftbro.v1",
      JSON.stringify(legacy([{ name: "Plank", sets: [[60, 0], [45, 0]] }]))
    );
    expect(loadStore().workouts[0].exercises[0].sets.map((x) => x.seconds)).toEqual([60, 45]);
  });

  it("leaves ambiguous data alone for the user to decide", () => {
    localStorage.setItem(
      "liftbro.v1",
      JSON.stringify(legacy([{ name: "Battle Ropes", sets: [[0, 30], [20, 10]] }]))
    );
    const s = loadStore();
    expect(s.workouts[0].exercises[0].sets.map((x) => x.seconds)).toEqual([undefined, undefined]);
    expect(unconvertedSets(s, "Battle rope")).toHaveLength(2);
    expect(upgradeLegacyTimedSets(s)).toEqual(s);
  });

  it("hides the seed spelling when the user already has their own", () => {
    localStorage.setItem(
      "liftbro.v1",
      JSON.stringify(legacy([{ name: "Battle rope", sets: [[0, 30]] }]))
    );
    const names = exerciseNameSuggestions(loadStore());
    expect(names).toContain("Battle rope");
    expect(names).not.toContain("Battle Ropes");
    expect(lastPerformance(loadStore(), "Battle Ropes")!.sets[0].seconds).toBe(30);
  });
});

describe("cardio exercises", () => {
  it("seeds treadmill, bike etc. as cardio, distinct from timed", () => {
    const s = emptyStore();
    expect(exerciseKind(s, "Treadmill")).toBe("cardio");
    expect(exerciseKind(s, "stationary bike")).toBe("cardio");
    expect(exerciseKind(s, "Plank")).toBe("timed");
    expect(exerciseKind(s, "Squat")).toBe("reps");
    expect(isTimed(s, "Treadmill")).toBe(false);
    for (const name of SEED_CARDIO_EXERCISES) expect(SEED_EXERCISES).toContain(name);
  });

  it("switches kinds exclusively and idempotently", () => {
    let s = emptyStore();
    s = setExerciseKind(s, "Battle Ropes", "cardio");
    expect(exerciseKind(s, "battle rope")).toBe("cardio");
    expect(isTimed(s, "Battle Ropes")).toBe(false);
    expect(setExerciseKind(s, "BATTLE ROPES", "cardio")).toBe(s);
    s = setExerciseKind(s, "Battle Ropes", "timed");
    expect(exerciseKind(s, "Battle Ropes")).toBe("timed");
    expect(s.cardioExercises).not.toContain(exerciseKey("Battle Ropes"));
    s = setExerciseKind(s, "Battle Ropes", "reps");
    expect(exerciseKind(s, "Battle Ropes")).toBe("reps");
    // un-timing a cardio exercise leaves it cardio
    expect(setExerciseTimed(s, "Treadmill", false)).toBe(s);
  });

  it("logs time, distance and calories; time or distance is enough", () => {
    let s = startWorkout(emptyStore());
    s = addExercise(s, "Treadmill");
    const id = s.activeWorkout!.exercises[0].id;
    s = addCardioSet(s, id, { seconds: 1935, distance: 2.854, calories: 64 });
    expect(s.activeWorkout!.exercises[0].sets[0]).toMatchObject({
      weight: 0,
      reps: 0,
      seconds: 1935,
      distance: 2.85,
      calories: 64,
    });
    s = addCardioSet(s, id, { distance: 1 });
    expect(s.activeWorkout!.exercises[0].sets[1]).not.toHaveProperty("seconds");
    s = addCardioSet(s, id, { seconds: 600 });
    expect(s.activeWorkout!.exercises[0].sets[2]).not.toHaveProperty("distance");
    expect(workoutDistance(s.activeWorkout!)).toBeCloseTo(3.85);
    expect(workoutVolume(s.activeWorkout!)).toBe(0);

    const len = (x: Store) => x.activeWorkout!.exercises[0].sets.length;
    expect(len(addCardioSet(s, id, { calories: 100 }))).toBe(3);
    expect(len(addCardioSet(s, id, {}))).toBe(3);
    expect(len(addCardioSet(s, id, { seconds: 0, distance: 1 }))).toBe(3);
    expect(len(addCardioSet(s, id, { distance: -1 }))).toBe(3);
    expect(len(addCardioSet(s, id, { distance: NaN }))).toBe(3);
    expect(len(addCardioSet(s, id, { seconds: 60, calories: 1.5 }))).toBe(3);
  });

  it("seeds cardio on the first load after the update, moving timed treadmills over", () => {
    localStorage.setItem(
      "liftbro.v1",
      JSON.stringify({
        version: 1,
        workouts: [],
        activeWorkout: null,
        plans: [],
        libraryVersion: LIBRARY_VERSION,
        timedExercises: ["plank", "treadmill"],
      })
    );
    const s = loadStore();
    expect(s.timedExercises).toEqual(["plank"]);
    expect(s.cardioExercises).toEqual(SEED_CARDIO_EXERCISES.map(exerciseKey));
    // one-shot: un-marking a seed sticks
    saveStore(setExerciseKind(s, "Elliptical", "reps"));
    expect(exerciseKind(loadStore(), "Elliptical")).toBe("reps");
  });
});

describe("cardio without miles (yoga)", () => {
  it("seeds yoga and pilates as cardio with no distance", () => {
    const s = emptyStore();
    expect(exerciseKind(s, "Yoga")).toBe("cardio");
    expect(tracksDistance(s, "yoga")).toBe(false);
    expect(tracksDistance(s, "Pilates")).toBe(false);
    expect(tracksDistance(s, "Treadmill")).toBe(true);
    for (const n of SEED_NO_DISTANCE_EXERCISES) expect(SEED_CARDIO_EXERCISES).toContain(n);
  });

  it("toggles miles per exercise, idempotently", () => {
    let s = emptyStore();
    s = setTracksDistance(s, "Stationary Bike", false);
    expect(tracksDistance(s, "stationary bike")).toBe(false);
    expect(setTracksDistance(s, "STATIONARY BIKE", false)).toBe(s);
    s = setTracksDistance(s, "Stationary Bike", true);
    expect(tracksDistance(s, "Stationary Bike")).toBe(true);
  });

  it("moves a hand-made timed Yoga to no-miles cardio once, keeping its sets", () => {
    localStorage.setItem(
      "liftbro.v1",
      JSON.stringify({
        version: 1,
        workouts: [
          {
            id: "w1",
            startedAt: "2026-12-01T18:00:00.000Z",
            finishedAt: "2026-12-01T19:00:00.000Z",
            exercises: [
              { id: "e1", name: "Yoga", sets: [{ id: "s1", weight: 0, reps: 0, seconds: 3600 }] },
            ],
          },
        ],
        activeWorkout: null,
        plans: [],
        libraryVersion: LIBRARY_VERSION,
        timedExercises: ["plank", "yoga"],
        cardioExercises: ["treadmill"],
      })
    );
    const s = loadStore();
    expect(exerciseKind(s, "Yoga")).toBe("cardio");
    expect(tracksDistance(s, "Yoga")).toBe(false);
    expect(s.timedExercises).toEqual(["plank"]);
    expect(lastPerformance(s, "Yoga")!.sets[0].seconds).toBe(3600);
    // one-shot: turning miles back on sticks
    saveStore(setTracksDistance(s, "Yoga", true));
    expect(tracksDistance(loadStore(), "Yoga")).toBe(true);
  });
});
