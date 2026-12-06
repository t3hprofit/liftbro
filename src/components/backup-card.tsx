"use client";

import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { backupFilename, backupJson, parseBackup, restoreBackup } from "@/lib/backup";
import { formatWorkoutDate } from "@/lib/format";
import type { Store } from "@/lib/storage";

type UpdateFn = (fn: (s: Store) => Store) => void;

/** When this device last saved a backup. Kept out of the store so it isn't
 *  itself part of the backup. */
const LAST_BACKUP_KEY = "liftbro.lastBackup";

type Pending = { store: Store; exportedAt?: string; newSessions: number };

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function daysAgo(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

/**
 * Save everything to a file / bring it back. On phones the file goes through
 * the share sheet (Save to Files, email it to yourself…); elsewhere it
 * downloads. Restoring never deletes anything: see restoreBackup.
 */
export function BackupCard({ store, update }: { store: Store; update: UpdateFn }) {
  const fileInput = useRef<HTMLInputElement>(null);
  // Only rendered once the store has loaded on the client, so localStorage is there.
  const [lastBackup, setLastBackup] = useState(() => localStorage.getItem(LAST_BACKUP_KEY));
  const [pending, setPending] = useState<Pending | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function markSaved() {
    const now = new Date().toISOString();
    localStorage.setItem(LAST_BACKUP_KEY, now);
    setLastBackup(now);
  }

  async function save() {
    setMessage(null);
    const name = backupFilename();
    const blob = new Blob([backupJson(store)], { type: "application/json" });
    const file = new File([blob], name, { type: "application/json" });
    const touch = window.matchMedia("(pointer: coarse)").matches;
    if (touch && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "LiftBro backup" });
        markSaved();
      } catch {
        // Closed the share sheet: nothing saved, nothing to say.
      }
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    markSaved();
  }

  async function pick(file: File) {
    setMessage(null);
    setPending(null);
    const parsed = parseBackup(await file.text());
    if (!parsed) {
      setMessage("That file isn't a LiftBro backup.");
      return;
    }
    const have = new Set(store.workouts.map((w) => w.id));
    const newSessions = parsed.store.workouts.filter((w) => !have.has(w.id)).length;
    setPending({ ...parsed, newSessions });
  }

  function restore() {
    if (!pending) return;
    update((s) => restoreBackup(s, pending.store));
    setMessage(
      pending.newSessions > 0
        ? `Restored ${plural(pending.newSessions, "session")}.`
        : "Restored. Your sessions were already all here."
    );
    setPending(null);
  }

  return (
    <Card>
      <CardContent className="space-y-3">
        <div>
          <p className="display text-lg">Backup</p>
          <p className="text-sm text-muted-foreground">
            Your workouts only live on this device. Save a backup file now and then so a
            new phone or a cleared browser doesn&apos;t wipe them.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={save}>
            <Download /> SAVE BACKUP
          </Button>
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => fileInput.current?.click()}
          >
            <Upload /> RESTORE
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void pick(file);
            }}
          />
        </div>
        {pending && (
          <div className="space-y-2 rounded-lg border border-border p-3 text-sm">
            <p>
              Backup{pending.exportedAt && ` from ${formatWorkoutDate(pending.exportedAt)}`}{" "}
              · {plural(pending.store.workouts.length, "session")}
              {store.workouts.length > 0 &&
                ` · ${pending.newSessions} not on this device`}
            </p>
            <p className="text-xs text-muted-foreground">
              {store.workouts.length === 0
                ? "Brings back your sessions, plans and exercise settings."
                : "Adds what's missing. Nothing here gets deleted."}
            </p>
            <div className="flex gap-2">
              <Button className="flex-1" onClick={restore}>
                RESTORE
              </Button>
              <Button variant="ghost" onClick={() => setPending(null)}>
                CANCEL
              </Button>
            </div>
          </div>
        )}
        {message && <p className="text-sm font-semibold">{message}</p>}
        <p className="text-xs text-muted-foreground">
          {lastBackup ? `Last backup: ${daysAgo(lastBackup)}` : "No backup saved yet"}
        </p>
      </CardContent>
    </Card>
  );
}
