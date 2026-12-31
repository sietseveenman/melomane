<script setup lang="ts">
// Variant A header, desktop only (a-top): console with Home, Settings, Radio,
// Now playing, Search and Favorites keys, rendered at the top of the scrolling <main> so it scrolls with the
// page. Phones have no header: their navigation, settings and queue keys live in the
// dock (PlayerBar).
import { computed } from "vue";
import { useRoute } from "vue-router";
import { requestSearchFocus } from "@/stores/searchFocus";
import { release } from "@/release";
import Icon from "./Icon.vue";

const route = useRoute();

// Search opens the library with its search field focused; on the library itself it
// keeps the current filter/query and just focuses the field.
const searchTarget = computed(() => (route.name === "library" ? route.fullPath : "/library"));
</script>

<template>
  <header class="a-top chassis">
    <div class="">
      <div class="micro ink">Melomane // personal DAP-PWA</div>
      <div class="micro xs">Model {{ release }}</div>
    </div>

    <div class="spacer"></div>

    <div class="keybed row">
      <RouterLink
        to="/"
        class="tile sm key"
        :class="{ 'is-on': route.name === 'home' }"
        :aria-current="route.name === 'home' ? 'page' : undefined"
        aria-label="Home"
      >
        <Icon name="home" :size="16" />
      </RouterLink>
      <RouterLink
        to="/settings"
        class="tile sm key"
        :class="{ 'is-on': route.name === 'settings' }"
        :aria-current="route.name === 'settings' ? 'page' : undefined"
        aria-label="Settings"
      >
        <Icon name="settings" :size="16" />
      </RouterLink>
      <RouterLink
        to="/radio"
        class="tile sm key"
        :class="{ 'is-on': route.name === 'radio' }"
        :aria-current="route.name === 'radio' ? 'page' : undefined"
        aria-label="Radio"
      >
        <Icon name="radio" :size="16" />
      </RouterLink>
      <RouterLink
        to="/now"
        class="tile sm key"
        :class="{ 'is-on': route.name === 'now' }"
        :aria-current="route.name === 'now' ? 'page' : undefined"
        aria-label="Now playing"
      >
        <Icon name="queue" :size="16" />
      </RouterLink>
      <RouterLink
        :to="searchTarget"
        class="tile sm key"
        :class="{ 'is-on': route.name === 'library' }"
        aria-label="Search"
        @click="requestSearchFocus()"
      >
        <Icon name="search" :size="16" />
      </RouterLink>
      <RouterLink
        to="/favorites"
        class="tile sm key"
        :class="{ 'is-on': route.name === 'favorites' }"
        :aria-current="route.name === 'favorites' ? 'page' : undefined"
        aria-label="Favorites"
      >
        <Icon name="heart" :size="16" />
      </RouterLink>
    </div>
  </header>
</template>

<style scoped>
.key {
  width: 48px;
  height: 46px;
}
</style>
