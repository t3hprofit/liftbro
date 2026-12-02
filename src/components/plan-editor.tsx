"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ConfirmButton } from "@/components/confirm-button";
import { ExercisePicker, KindIcon } from "@/components/exercise-picker";
import {
  exerciseKind,
  newId,
  PROGRAM_LIBRARY,
  setExerciseKind,
  type ExerciseKind,
  type Plan,
  type PlanExercise,
  type Store,
} from "@/lib/storage";

/**
 * Editor-local row: targets stay strings while typing so "" is allowed.
 * `amount` is reps, or a time in seconds or minutes per `minutes` (cardio is
 * always minutes, decimals allowed; timed rows can flip between the two by
 * tapping the unit). Timed and cardio targets are stored as seconds.
 */
type Row = {
  id: string;
  name: string;
  sets: string;
  amount: string;
  kind: ExerciseKind;
  minutes: boolean;
};

function toRows(plan: Plan | null, store: Store): Row[] {
  if (!plan) return [];
  return plan.exercises.map((e) => {
    const stored = exerciseKind(store, e.name);
    const secs = e.target.seconds;
    // The target's own shape wins over the toggle for reps vs time.
    const kind: ExerciseKind = secs == null ? "reps" : stored === "cardio" ? "cardio" : "timed";
    const minutes = kind === "cardio" || (kind === "timed" && secs! >= 60 && secs! % 60 === 0);
    const amount = minutes
      ? String(Math.round((secs! / 60) * 100) / 100)
      : String(secs ?? e.target.reps ?? "");
    return { id: e.id, name: e.name, sets: String(e.target.sets), amount, kind, minutes };
  });
}

/** Parsed target amount in plan units (reps or seconds), or NaN. */
function amountValue(r: Row): number {
  if (r.kind !== "reps" && r.minutes) return Math.round(Number(r.amount) * 60);
  return Number.parseInt(r.amount, 10);
}

/** Cardio is one block, so it's always 1 set whatever the box once said. */
function setsValue(r: Row): number {
  return r.kind === "cardio" ? 1 : Number.parseInt(r.sets, 10);
}

function rowValid(r: Row): boolean {
  const sets = setsValue(r);
  const amount = amountValue(r);
  return Number.isInteger(sets) && sets > 0 && Number.isInteger(amount) && amount > 0;
}

function toExercises(rows: Row[]): PlanExercise[] {
  return rows.filter(rowValid).map((r) => {
    const sets = setsValue(r);
    const amount = amountValue(r);
    return {
      id: r.id,
      name: r.name,
      target: r.kind === "reps" ? { sets, reps: amount } : { sets, seconds: amount },
    };
  });
}

/** Sentinel select value for "create a new program". */
const NEW_PROGRAM = "__new__";

/**
 * Create or edit a plan. Rows are an ordered list of exercises with
 * sets × reps targets; exercises are added via the same picker used mid-workout.
 * Plans can be tagged into a program (existing or new) so they rotate together.
 */
export function PlanEditor({
  plan,
  store,
  update,
  onSave,
  onCancel,
  onDelete,
}: {
  /** null = creating a new plan */
  plan: Plan | null;
  store: Store;
  /** Needed so creating a new timed exercise from the picker sticks. */
  update: (fn: (s: Store) => Store) => void;
  /** newProgramName is set when the user picked "+ New program" — create it
   *  (or join the existing program of that name) and tag the plan into it. */
  onSave: (plan: Plan, newProgramName?: string) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(plan?.name ?? "");
  const [rows, setRows] = useState<Row[]>(() => toRows(plan, store));
  const [programSel, setProgramSel] = useState(plan?.programId ?? "");
  const [newProgramName, setNewProgramName] = useState("");

  // Editing a built-in program's day: keep that program selectable so saving
  // doesn't silently pull the plan out of its rotation.
  const builtIn = PROGRAM_LIBRARY.find((p) => p.id === plan?.programId);

  const exercises = toExercises(rows);
  const canSave =
    name.trim().length > 0 &&
    exercises.length > 0 &&
    (programSel !== NEW_PROGRAM || newProgramName.trim().length > 0);

  const patch = (id: string, changes: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...changes } : r)));

  const move = (index: number, dir: -1 | 1) =>
    setRows((rs) => {
      const j = index + dir;
      if (j < 0 || j >= rs.length) return rs;
      const next = [...rs];
      [next[index], next[j]] = [next[j], next[index]];
      return next;
    });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="display text-2xl">{plan ? "Edit plan" : "New plan"}</h1>
        <Button variant="ghost" size="icon" aria-label="Cancel" onClick={onCancel}>
          <X />
        </Button>
      </div>

      <Input
        placeholder="Plan name (e.g. Push Day)"
        aria-label="Plan name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        className="display h-12 text-lg tracking-wide"
      />

      <div className="space-y-2">
        <label
          htmlFor="plan-program"
          className="px-1 text-[0.65rem] font-semibold tracking-widest text-muted-foreground uppercase"
        >
          Program
        </label>
        <select
          id="plan-program"
          value={programSel}
          onChange={(e) => setProgramSel(e.target.value)}
          className="h-10 w-full rounded-lg border border-input bg-input/20 px-3 text-base text-foreground transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          <option value="">None — standalone plan</option>
          {builtIn && <option value={builtIn.id}>{builtIn.name} (built-in)</option>}
          {store.programs.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
          <option value={NEW_PROGRAM}>+ New program…</option>
        </select>
        {programSel === NEW_PROGRAM && (
          <Input
            placeholder="Program name (e.g. My Split)"
            aria-label="New program name"
            value={newProgramName}
            onChange={(e) => setNewProgramName(e.target.value)}
          />
        )}
        <p className="px-1 text-xs text-muted-foreground">
          Plans in a program take turns as &ldquo;Next up&rdquo; on Today.
        </p>
      </div>

      {rows.length > 0 && (
        <Card>
          <CardContent className="p-2">
            <div className="grid grid-cols-[1fr_3.5rem_3.5rem_auto] items-center gap-2 px-2 pb-1 text-[0.65rem] font-semibold tracking-widest text-muted-foreground uppercase">
              <span>Exercise</span>
              <span className="text-center">Sets</span>
              <span className="text-center">
                {rows.every((r) => r.kind === "reps") ? "Reps" : "Target"}
              </span>
              <span className="w-[4.5rem]" />
            </div>
            <ul className="space-y-1">
              {rows.map((row, i) => (
                <li
                  key={row.id}
                  className="grid grid-cols-[1fr_3.5rem_3.5rem_auto] items-center gap-2 rounded-lg bg-muted px-2 py-1.5"
                >
                  <span className="flex min-w-0 items-center gap-1 text-sm font-semibold">
                    <span className="truncate">{row.name}</span>
                    <KindIcon kind={row.kind} />
                  </span>
                  {row.kind === "cardio" ? (
                    // One block of cardio — no sets to choose.
                    <span className="text-center text-muted-foreground" aria-hidden>
                      –
                    </span>
                  ) : (
                    <Input
                      inputMode="numeric"
                      aria-label={`${row.name} sets`}
                      value={row.sets}
                      onChange={(e) => patch(row.id, { sets: e.target.value })}
                      className="h-9 px-2 text-center tabular-nums"
                    />
                  )}
                  <div className="relative">
                    <Input
                      inputMode={row.minutes ? "decimal" : "numeric"}
                      aria-label={`${row.name} ${
                        row.kind === "reps" ? "reps" : row.minutes ? "minutes" : "seconds"
                      }`}
                      value={row.amount}
                      onChange={(e) => patch(row.id, { amount: e.target.value })}
                      className={`h-9 px-2 text-center tabular-nums ${
                        row.kind === "reps" ? "" : row.minutes ? "pr-6" : "pr-4"
                      }`}
                    />
                    {row.kind === "cardio" && (
                      <span className="pointer-events-none absolute top-1/2 right-1.5 -translate-y-1/2 text-[0.65rem] text-muted-foreground">
                        min
                      </span>
                    )}
                    {row.kind === "timed" && (
                      // Tap the unit to flip it: "60 s" → "60 min". The number
                      // stays put — it's the unit you meant that changes.
                      <button
                        type="button"
                        aria-label={`${row.name}: use ${row.minutes ? "seconds" : "minutes"}`}
                        onClick={() => patch(row.id, { minutes: !row.minutes })}
                        className="absolute top-1/2 right-0.5 -translate-y-1/2 rounded px-1 py-1 text-[0.65rem] text-primary underline decoration-dotted underline-offset-2"
                      >
                        {row.minutes ? "min" : "s"}
                      </button>
                    )}
                  </div>
                  <div className="flex w-[4.5rem] justify-end">
                    <button
                      type="button"
                      aria-label={`Move ${row.name} up`}
                      disabled={i === 0}
                      className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"
                      onClick={() => move(i, -1)}
                    >
                      <ArrowUp className="size-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${row.name} down`}
                      disabled={i === rows.length - 1}
                      className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDown className="size-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${row.name}`}
                      className="p-1 text-muted-foreground hover:text-destructive"
                      onClick={() => setRows((rs) => rs.filter((r) => r.id !== row.id))}
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <ExercisePicker
        store={store}
        exclude={rows.map((r) => r.name)}
        onPick={(picked, { kind: created }) => {
          if (created) update((s) => setExerciseKind(s, picked, created));
          const kind = created ?? exerciseKind(store, picked);
          const defaults: Record<ExerciseKind, [string, string]> = {
            reps: ["3", "10"],
            timed: ["3", "45"],
            cardio: ["1", "20"],
          };
          const [sets, amount] = defaults[kind];
          setRows((rs) => [
            ...rs,
            { id: newId(), name: picked, sets, amount, kind, minutes: kind === "cardio" },
          ]);
        }}
      />

      <div className="flex gap-2 pt-2">
        {plan && onDelete && (
          <ConfirmButton
            variant="outline"
            className="text-muted-foreground"
            aria-label="Delete plan"
            confirmLabel="DELETE?"
            onConfirm={onDelete}
          >
            <Trash2 />
          </ConfirmButton>
        )}
        <Button
          size="lg"
          className="display flex-1 tracking-widest"
          disabled={!canSave}
          onClick={() =>
            onSave(
              {
                id: plan?.id ?? newId(),
                name: name.trim(),
                exercises,
                programId:
                  programSel && programSel !== NEW_PROGRAM ? programSel : undefined,
              },
              programSel === NEW_PROGRAM ? newProgramName.trim() : undefined
            )
          }
        >
          SAVE PLAN
        </Button>
      </div>
      {!canSave && (
        <p className="text-center text-xs text-muted-foreground">
          Name it, add at least one exercise with sets and reps (or a time), and
          name any new program.
        </p>
      )}
    </div>
  );
}
