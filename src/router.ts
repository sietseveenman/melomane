import { createRouter, createWebHistory } from "vue-router";
import { useSession } from "@/stores/session";

// Web history needs the static host to serve index.html for unknown paths (SPA fallback).
export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: "/login", name: "login", component: () => import("@/views/LoginView.vue") },
    { path: "/", name: "home", component: () => import("@/views/HomeView.vue") },
    {
      path: "/library",
      name: "library",
      component: () => import("@/views/LibraryView.vue"),
    },
    {
      path: "/album/:id",
      name: "album",
      component: () => import("@/views/CollectionView.vue"),
      props: (r) => ({ kind: "album", id: r.params.id }),
    },
    {
      path: "/playlist/:id",
      name: "playlist",
      component: () => import("@/views/CollectionView.vue"),
      props: (r) => ({ kind: "playlist", id: r.params.id }),
    },
    {
      path: "/favorites",
      name: "favorites",
      component: () => import("@/views/CollectionView.vue"),
      props: { kind: "favorites", id: "favorites" },
    },
    {
      path: "/downloads",
      name: "downloads",
      component: () => import("@/views/CollectionView.vue"),
      props: { kind: "downloads", id: "downloads" },
    },
    {
      path: "/artist/:id",
      name: "artist",
      component: () => import("@/views/ArtistView.vue"),
      props: true,
    },
    { path: "/radio", name: "radio", component: () => import("@/views/RadioView.vue") },
    { path: "/now", name: "now", component: () => import("@/views/NowView.vue") },
    {
      path: "/equaliser",
      name: "equaliser",
      component: () => import("@/views/EqualiserView.vue"),
    },
    { path: "/settings", name: "settings", component: () => import("@/views/SettingsView.vue") },
    { path: "/profile", redirect: "/settings" },
    { path: "/:rest(.*)*", redirect: "/" },
  ],
});

const { isLoggedIn } = useSession();

router.beforeEach((to) => {
  if (!isLoggedIn.value && to.name !== "login") {
    return { name: "login", query: to.fullPath === "/" ? {} : { redirect: to.fullPath } };
  }
  if (isLoggedIn.value && to.name === "login") return { name: "home" };
});
