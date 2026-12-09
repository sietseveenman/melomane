// Are we online? The browser's flag plus whether the server answers: a phone can have a
// connection that doesn't reach the server. API calls report reachability (useApi);
// while the server seems down it's pinged every 30 s.

import { computed, ref, watch } from "vue";
import { useSession } from "./session";
import { toast } from "./toast";

const RECHECK_MS = 30_000;

const { client } = useSession();
const browserOnline = ref(navigator.onLine);
const serverDown = ref(false);

window.addEventListener("online", () => {
  browserOnline.value = true;
  serverDown.value = false;
});
window.addEventListener("offline", () => (browserOnline.value = false));

const online = computed(() => browserOnline.value && !serverDown.value);

/** Called with the outcome of API calls: a network failure means the server is out of reach. */
export function reportReachable(ok: boolean) {
  serverDown.value = !ok;
}

let timer: ReturnType<typeof setInterval> | undefined;
watch(serverDown, (down) => {
  clearInterval(timer);
  if (!down) return;
  timer = setInterval(() => {
    if (!browserOnline.value) return;
    client.value?.ping().then(
      () => (serverDown.value = false),
      () => {},
    );
  }, RECHECK_MS);
});

watch(online, (on) =>
  toast(on ? "Back online" : "Offline · showing what's on this device", on ? 2200 : 4000),
);

export function useNetwork() {
  return { online };
}
