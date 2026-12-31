// Whether this user is an admin on the server: only they can change the radio stations. "No"
// until the server says so. It hides controls; the server is what enforces it.

import { readonly, ref, watch } from "vue";
import { useSession } from "./session";

const { client } = useSession();
const isAdmin = ref(false);
/** The client (so the session) that was asked. */
let asked: unknown;

watch(client, () => (isAdmin.value = false), { flush: "sync" });

/** Ask the server, once per session; again when it couldn't be reached. */
export async function askRole() {
  const c = client.value;
  if (!c || asked === c) return;
  asked = c;
  try {
    const yes = await c.isAdmin();
    if (client.value === c) isAdmin.value = yes;
  } catch {
    if (asked === c) asked = undefined;
  }
}

/** The server refused something only admins may do: not one any more. */
export function notAdmin() {
  isAdmin.value = false;
}

export function useRole() {
  return { isAdmin: readonly(isAdmin) };
}
