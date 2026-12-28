export type SaveState = {
  status: "saved" | "unsaved" | "saving" | "error" | "conflict";
  error: string;
  revision: number;
  dirty: boolean;
};

export class DraftSaver<T> {
  private value: T;
  private savedKey: string;
  private revision: number;
  private timer?: ReturnType<typeof setTimeout>;
  private inFlight?: Promise<boolean>;
  private blocked = false;
  private closed = false;
  private state: SaveState;
  private listeners = new Set<() => void>();
  constructor(
    initial: T,
    revision: number,
    private persist: (
      value: T,
      revision: number,
    ) => Promise<{ revision: number }>,
  ) {
    this.value = initial;
    this.savedKey = JSON.stringify(initial);
    this.revision = revision;
    this.state = { status: "saved", error: "", revision, dirty: false };
  }
  snapshot = () => this.state;
  setPersist(
    persist: (value: T, revision: number) => Promise<{ revision: number }>,
  ) {
    this.persist = persist;
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private dirty() {
    return JSON.stringify(this.value) !== this.savedKey;
  }
  private publish(status: SaveState["status"], error = "") {
    this.state = {
      status,
      error,
      revision: this.revision,
      dirty: this.dirty(),
    };
    this.listeners.forEach((listener) => listener());
  }
  private schedule() {
    clearTimeout(this.timer);
    if (!this.closed && !this.blocked && this.dirty() && !this.inFlight)
      this.timer = setTimeout(() => {
        void this.saveNow();
      }, 600);
  }
  activate() {
    this.closed = false;
    this.schedule();
  }
  edit(value: T) {
    if (JSON.stringify(value) === JSON.stringify(this.value)) return;
    this.value = value;
    this.publish(
      this.blocked
        ? this.state.status
        : this.inFlight
          ? "saving"
          : this.dirty()
            ? "unsaved"
            : "saved",
      this.state.error,
    );
    this.schedule();
  }
  saveNow = (): Promise<boolean> => {
    if (this.inFlight) return this.inFlight;
    clearTimeout(this.timer);
    if (this.blocked) return Promise.resolve(false);
    if (!this.dirty()) return Promise.resolve(true);
    const value = this.value,
      key = JSON.stringify(value);
    this.publish("saving");
    this.inFlight = (async () => {
      try {
        const saved = await this.persist(value, this.revision);
        this.revision = saved.revision;
        this.savedKey = key;
        this.publish(this.dirty() ? "unsaved" : "saved");
        return true;
      } catch (error) {
        this.blocked = true;
        this.publish(
          (error as { code?: string }).code === "conflict"
            ? "conflict"
            : "error",
          error instanceof Error
            ? error.message
            : "Save failed. Your input is preserved.",
        );
        return false;
      } finally {
        this.inFlight = undefined;
        this.schedule();
      }
    })();
    return this.inFlight;
  };
  retry = async () => {
    this.blocked = false;
    this.publish(this.dirty() ? "unsaved" : "saved");
    return this.saveNow();
  };
  reset(value: T, revision: number) {
    if (this.inFlight) return;
    clearTimeout(this.timer);
    this.value = value;
    this.savedKey = JSON.stringify(value);
    this.revision = revision;
    this.blocked = false;
    this.publish("saved");
  }
  advanceRevision(revision: number) {
    this.revision = revision;
    this.publish(this.dirty() ? "unsaved" : "saved");
  }
  flush = async () => {
    if (this.blocked) return false;
    while (this.dirty() || this.inFlight) {
      if (!(await this.saveNow())) return false;
    }
    return true;
  };
  dispose() {
    this.closed = true;
    clearTimeout(this.timer);
  }
}
