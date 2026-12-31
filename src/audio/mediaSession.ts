// The page has one Media Session (lock screen, media keys), and both the player and the
// radio want it. Each gets a part that behaves like the real one; only the active part's
// metadata, state and handlers are passed on, and activating a part puts its own in place.

export type MediaSessionPart = Pick<
  MediaSession,
  "metadata" | "playbackState" | "setActionHandler" | "setPositionState"
>;

export interface SharedMediaSession {
  part(): { session: MediaSessionPart; activate(): void };
}

/** The first part made is active until another is activated. */
export function shareMediaSession(real: MediaSessionPart): SharedMediaSession {
  let active: object | undefined;
  /** Every action any part handles: switching clears the ones the new part doesn't. */
  const actions = new Set<MediaSessionAction>();

  return {
    part() {
      const me = {};
      active ??= me;
      let metadata: MediaMetadata | null = null;
      let playbackState: MediaSessionPlaybackState = "none";
      let position: MediaPositionState | undefined;
      const handlers = new Map<MediaSessionAction, MediaSessionActionHandler | null>();

      const session: MediaSessionPart = {
        get metadata() {
          return metadata;
        },
        set metadata(m) {
          metadata = m;
          if (active === me) real.metadata = m;
        },
        get playbackState() {
          return playbackState;
        },
        set playbackState(s) {
          playbackState = s;
          if (active === me) real.playbackState = s;
        },
        setActionHandler(action, handler) {
          // First, as it throws for an action the browser doesn't know.
          if (active === me) real.setActionHandler(action, handler);
          actions.add(action);
          handlers.set(action, handler);
        },
        setPositionState(p) {
          position = p;
          if (active === me) real.setPositionState?.(p);
        },
      };

      return {
        session,
        activate() {
          if (active === me) return;
          active = me;
          real.metadata = metadata;
          real.playbackState = playbackState;
          for (const action of actions) {
            try {
              real.setActionHandler(action, handlers.get(action) ?? null);
            } catch {
              // Action not supported by this browser.
            }
          }
          try {
            real.setPositionState?.(position); // without one: clears it
          } catch {
            // Inconsistent values; the next update fixes it.
          }
        },
      };
    },
  };
}
