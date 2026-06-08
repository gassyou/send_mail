import { createApp } from "vue";
import naive from "naive-ui";
import App from "./App.vue";
import { router } from "./router.ts";

const app = createApp(App);
app.use(naive);
app.use(router);
app.mount("#app");
