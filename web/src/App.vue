<script setup lang="ts">
import { computed, h, ref } from "vue";
import { NConfigProvider, NLayout, NLayoutHeader, NLayoutContent, NMenu, NMessageProvider, NDialogProvider, darkTheme } from "naive-ui";
import { RouterLink, RouterView, useRoute } from "vue-router";

const route = useRoute();
const activeKey = computed(() => route.path);

const menuOptions = [
  { label: () => h(RouterLink, { to: "/" }, () => "发件"), key: "/" },
  { label: () => h(RouterLink, { to: "/settings" }, () => "设置"), key: "/settings" },
  { label: () => h(RouterLink, { to: "/history" }, () => "历史"), key: "/history" },
];
</script>

<template>
  <NConfigProvider>
    <NMessageProvider>
      <NDialogProvider>
        <NLayout style="height: 100vh">
          <NLayoutHeader bordered style="padding: 12px 24px;">
            <strong>send_mail</strong>
            <span style="margin-left: 24px;">
              <NMenu mode="horizontal" :value="activeKey" :options="menuOptions" />
            </span>
          </NLayoutHeader>
          <NLayoutContent style="padding: 24px;">
            <RouterView />
          </NLayoutContent>
        </NLayout>
      </NDialogProvider>
    </NMessageProvider>
  </NConfigProvider>
</template>

<style>
html, body, #app { height: 100%; margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
</style>
