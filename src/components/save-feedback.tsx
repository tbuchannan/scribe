"use client";
import type { SaveState } from "@/lib/draft-saver";
import { Button } from "./ui/button";

export function SaveFeedback({
  state,
  retry,
  reload,
}: {
  state: SaveState;
  retry: () => Promise<boolean>;
  reload: () => Promise<void>;
}) {
  return (
    <div className="autosave-feedback">
      <span role="status">
        {
          {
            saved: "Saved",
            unsaved: "Unsaved changes",
            saving: "Saving…",
            error: "Save failed",
            conflict: "Conflict — input preserved",
          }[state.status]
        }
      </span>
      {state.error && (
        <div className="error-box" role="alert">
          {state.error}
          {state.status === "conflict" ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (
                  window.confirm(
                    "Replace your unsaved input with the latest saved version?",
                  )
                )
                  void reload();
              }}
            >
              Load saved version
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={() => void retry()}>
              Retry save
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
