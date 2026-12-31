// The page's Media Session, shared by the player and the radio (src/audio/mediaSession.ts).

import { shareMediaSession } from "@/audio/mediaSession";

const shared = "mediaSession" in navigator ? shareMediaSession(navigator.mediaSession) : undefined;

/** The player's part; active until the radio plays. */
export const musicSession = shared?.part();
export const radioSession = shared?.part();
