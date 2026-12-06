"use client";

import { Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BackupCard } from "@/components/backup-card";
import { ConfirmButton } from "@/components/confirm-button";
import { ConsistencyGrid, SummaryTiles } from "@/components/history-stats";
import { PrBadge } from "@/components/pr-badge";
import { useWorkoutStore } from "@/hooks/use-workout-store";
import {
  formatDistance,
  formatDuration,
  formatNumber,
  formatSet,
  formatTime,
  formatWorkoutDate,
} from "@/lib/format";
import { prSetIds } from "@/lib/stats";
import {
  deleteWorkout,
  workoutDistance,
  workoutSetCount,
  workoutVolume,
} from "@/lib/storage";

export default function HistoryPage() {
  const { store, update } = useWorkoutStore();

  if (!store) {
    return null;
  }

  const workouts = [...store.workouts].sort((a, b) =>
    b.startedAt.localeCompare(a.startedAt)
  );
  const prs = prSetIds(store);

  // One tree for both states, so restoring on an empty device doesn't
  // remount BackupCard and lose its "Restored" message.
  const empty = workouts.length === 0;

  return (
    <div className={empty ? "space-y-16 pt-16" : "space-y-4 pt-2"}>
      {empty ? (
        <div className="text-center">
          <h1 className="display text-3xl">No history yet</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Go pick something heavy up, then put it back down.
          </p>
        </div>
      ) : (
        <>
          <h1 className="display text-2xl">History</h1>
          <SummaryTiles store={store} />
          <ConsistencyGrid store={store} />
        </>
      )}
      {workouts.map((workout) => (
        <Card key={workout.id}>
          <CardHeader>
            <div>
              <CardTitle>
                {formatWorkoutDate(workout.startedAt)}
                {workout.planName && (
                  <span className="text-muted-foreground"> · {workout.planName}</span>
                )}
              </CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">
                {formatTime(workout.startedAt)}
                {workout.finishedAt &&
                  ` · ${formatDuration(workout.startedAt, workout.finishedAt)}`}
                {` · ${workoutSetCount(workout)} ${
                  workoutSetCount(workout) === 1 ? "set" : "sets"
                }`}
                {(workoutVolume(workout) > 0 || workoutDistance(workout) === 0) &&
                  ` · ${formatNumber(workoutVolume(workout))} lb`}
                {workoutDistance(workout) > 0 &&
                  ` · ${formatDistance(workoutDistance(workout))}`}
              </p>
            </div>
            <ConfirmButton
              variant="ghost"
              size="icon-sm"
              aria-label="Delete workout"
              confirmLabel={<Trash2 />}
              onConfirm={() => update((s) => deleteWorkout(s, workout.id))}
            >
              <Trash2 className="text-muted-foreground" />
            </ConfirmButton>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {workout.exercises.map((exercise) => (
                <li key={exercise.id} className="text-sm">
                  <span className="font-semibold">{exercise.name}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {" — "}
                    {exercise.sets.map((set, i) => (
                      <span key={set.id}>
                        {i > 0 && ", "}
                        {formatSet(set)}
                        {prs.has(set.id) && <PrBadge className="ml-1 align-text-top" />}
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ))}
      <BackupCard store={store} update={update} />
    </div>
  );
}
