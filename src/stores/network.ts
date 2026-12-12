// Are we online? The browser's flag plus whether the server answers: a phone can have a
// connection that doesn't reach the server. API calls report reachability (useApi);
// while the server seems down it's pinged every 30 s.
// Also the connection type (Wi-Fi or mobile data), where the browser tells: only Chrome on
// Android does (the Network Information API); Safari, iOS and Firefox don't.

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

/** The Network Information API's bit we use; not in lib.dom. */
interface Connection extends EventTarget {
  type?: string;
}
const connection = (navigator as Navigator & { connection?: Connection }).connection;
/** Whether this browser says what kind of connection it has. */
export const knowsConnection = typeof connection?.type === "string";
const connectionType = ref(connection?.type);
connection?.addEventListener("change", () => (connectionType.value = connection.type));
/** On mobile data; false when the browser can't tell. */
const cellular = computed(() => connectionType.value === "cellular");

export function useNetwork() {
  return { online, cellular };
}
