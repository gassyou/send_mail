import { createRouter, createWebHistory } from "vue-router";
import ComposeView from "./views/ComposeView.vue";
import SettingsView from "./views/SettingsView.vue";
import HistoryView from "./views/HistoryView.vue";

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", component: ComposeView },
    { path: "/settings", component: SettingsView },
    { path: "/history", component: HistoryView },
  ],
});
