// Sends pending server actions (src/offline/pending.ts) in order, one at a time, whenever
// the server is reachable. Kept per user and device like the history: personal devices
// in localStorage, public ones in sessionStorage.
//
// Each action type has a handler, registered by the store that owns it (favorites; later
// scrobbles). When a send fails:
// - the server is out of reach, or answers oddly (proxy error, not JSON): keep it and try
//   again when it's back, on the next action, or on the next start;
// - the server refuses it (a Subsonic error, e.g. the song is gone): drop it and say so;
// - the credentials are no longer valid: keep it and stop (the next login retries).

import { computed, shallowRef, watch } from "vue";
import { ApiError, type SubsonicClient } from "@/api";
import { describeError } from "@/errors";
import * as P from "@/offline/pending";
import { reportReachable, useNetwork } from "./network";
import { useSession } from "./session";
import { toast } from "./toast";

export interface ActionHandler<T> {
  send(client: SubsonicClient, payload: T): Promise<void>;
  /** After the server took it. */
  sent?(payload: T): void;
  /** What the action is about, for "Couldn't save …". */
  describe(payload: T): string;
}

const { session, client } = useSession();
const { online } = useNetwork();

const handlers = new Map<string, ActionHandler<never>>();

const storage = computed(() => {
  const s = session.value;
  if (!s) return undefined;
  return {
    store: s.personal ? localStorage : sessionStorage,
    key: `melomane.pending.${s.serverUrl}|${s.credentials.username}`,
  };
});

const pending = shallowRef<P.Pending>([]);
watch(storage, (st) => (pending.value = st ? P.parsePending(st.store.getItem(st.key)) : []), {
  immediate: true,
});

function set(q: P.Pending) {
  pending.value = q;
  const st = storage.value;
  if (!st) return;
  try {
    if (q.length) st.store.setItem(st.key, JSON.stringify(q));
    else st.store.removeItem(st.key);
  } catch {
    // Storage full or unavailable: the actions are still sent while this page is open.
  }
}

let flushing = false;

/** Send what's pending, in order, until done or the server can't be reached. */
async function flush() {
  if (flushing) return;
  flushing = true;
  try {
    for (;;) {
      const c = client.value;
      const action = pending.value.find((a) => handlers.has(a.type));
      if (!c || !online.value || !action) return;
      const handler = handlers.get(action.type) as ActionHandler<unknown>;
      try {
        await handler.send(c, action.payload);
        reportReachable(true);
        handler.sent?.(action.payload);
      } catch (e) {
        if (!(e instanceof ApiError) || e.kind !== "subsonic" || e.isAuthError) {
          if (e instanceof ApiError && e.kind === "network") reportReachable(false);
          return;
        }
        toast(`Couldn't save ${handler.describe(action.payload)}: ${describeError(e)}`, 5000);
      }
      set(P.settle(pending.value, action));
    }
  } finally {
    flushing = false;
  }
}

watch([online, client], () => void flush(), { immediate: true });

export function registerAction<T>(type: string, handler: ActionHandler<T>) {
  handlers.set(type, handler as ActionHandler<never>);
  void flush();
}

/** Queue an action and send it as soon as possible. */
export function enqueue<T>(type: string, key: string, payload: T) {
  set(P.enqueue(pending.value, { type, key, payload, at: Date.now() }));
  void flush();
}

export function usePending() {
  return { pending };
}
