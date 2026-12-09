// Pending server actions: changes made on this device that still
// have to reach the server, sent in order when it's reachable. Generic and small: an
// action is a type (its handler, src/stores/pending.ts), a key and a payload.
// Framework-agnostic and immutable.

export interface PendingAction<P = unknown> {
  type: string;
  /** Actions with the same key replace each other: only the last intent is sent. */
  key: string;
  payload: P;
  /** Epoch milliseconds; with the key, identifies the action. */
  at: number;
}

export type Pending = readonly PendingAction[];

/** Add an action at the end, replacing an earlier one with the same key. */
export function enqueue(q: Pending, action: PendingAction): Pending {
  return [...q.filter((a) => a.key !== action.key), action];
}

/** Drop an action once it's done. A newer action with the same key stays. */
export function settle(q: Pending, action: PendingAction): Pending {
  return q.filter((a) => !(a.key === action.key && a.at === action.at));
}

export function parsePending(json: string | null): Pending {
  if (!json) return [];
  try {
    const value: unknown = JSON.parse(json);
    if (!Array.isArray(value)) return [];
    return value.filter(
      (a): a is PendingAction =>
        !!a &&
        typeof a === "object" &&
        typeof a.type === "string" &&
        typeof a.key === "string" &&
        typeof a.at === "number",
    );
  } catch {
    return [];
  }
}
