<script setup lang="ts">
// Variant A header, desktop only (a-top): console with Home, Shuffle all, Search and
// Favorites keys, rendered at the top of the scrolling <main> so it scrolls with the
// page. Phones have no header: their navigation, settings and queue keys live in the
// dock (PlayerBar).
import { computed } from "vue";
import { useRoute } from "vue-router";
import { shuffleLibrary } from "@/stores/playback";
import { requestSearchFocus } from "@/stores/searchFocus";
import { useSession } from "@/stores/session";
import Icon from "./Icon.vue";

const route = useRoute();
const { session } = useSession();

// Search opens the library with its search field focused; on the library itself it
// keeps the current filter/query and just focuses the field.
const searchTarget = computed(() => (route.name === "library" ? route.fullPath : "/library"));
</script>

<template>
  <header class="a-top chassis">
    <RouterLink
      to="/"
      class="tile row sm key"
      :class="{ 'is-on': route.name === 'home' }"
      :aria-current="route.name === 'home' ? 'page' : undefined"
    >
      <span class="sm"><Icon name="home" :size="14" /></span>
    </RouterLink>
    <div class="brand">
      <div class="brand-mark"><span></span><span></span><span></span><span></span></div>
      <div>
        <div class="wordmark">melomane</div>
        <div class="micro xs">personal DAP-PWA</div>
      </div>
    </div>

    <div class="spacer"></div>

    <button class="tile row sm key" aria-label="Shuffle all" @click="shuffleLibrary">
      <span class="sm"><Icon name="shuffle" :size="14" /></span>
    </button>
    <RouterLink
      :to="searchTarget"
      class="tile row sm key"
      :class="{ 'is-on': route.name === 'library' }"
      @click="requestSearchFocus()"
    >
      <span class="sm"><Icon name="search" :size="14" /></span>
    </RouterLink>
    <RouterLink
      to="/favorites"
      class="tile row sm key"
      :class="{ 'is-on': route.name === 'favorites' }"
      :aria-current="route.name === 'favorites' ? 'page' : undefined"
      aria-label="Favorites"
    >
      <span class="sm"><Icon name="heart" :size="14" /></span>
    </RouterLink>
    <RouterLink
      class="tile row sm settings"
      :class="{ 'is-on': route.name === 'settings' }"
      to="/settings"
    >
      <span class="disc sm"><Icon name="settings" :size="14" /></span>
      <span class="who">
        <span class="micro ink">{{ session?.credentials.username ?? "Settings" }}</span>
        <span class="micro xs">{{ session?.personal ? "personal" : "public" }} device</span>
      </span>
    </RouterLink>
  </header>
</template>

<style scoped>
.key {
  padding: 5px 14px 5px 5px;
  gap: 8px;
}
.settings {
  padding: 5px 12px 5px 5px;
  gap: 8px;
}
.who {
  display: flex;
  flex-direction: column;
}
.who .ink {
  font-size: 10px;
}
</style>
