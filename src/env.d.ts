/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Prefills the login form's server field (e.g. https://music.example.com). */
  readonly VITE_DEFAULT_SERVER_URL?: string;
}
declare module "*.vue" {
  import type { DefineComponent } from "vue";
  const component: DefineComponent<{}, {}, unknown>;
  export default component;
}
