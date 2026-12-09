// Thin reactive wrapper around src/api/session.ts.

import { computed, shallowRef } from "vue";
import * as api from "@/api/session";

const current = shallowRef<api.Session | undefined>(api.restoreSession());

export function useSession() {
  return {
    session: current,
    client: computed(() => current.value?.client),
    isLoggedIn: computed(() => current.value !== undefined),

    async login(input: api.LoginInput) {
      current.value = await api.login(input);
    },

    logout() {
      api.logout();
      current.value = undefined;
    },
  };
}
