<script setup lang="ts">
import { onMounted, ref } from "vue";
import { NForm, NFormItem, NInput, NInputNumber, NSwitch, NButton, NSpace, NAlert, useMessage } from "naive-ui";
import { api, type PublicConfig } from "../lib/api.ts";

const message = useMessage();
const host = ref("");
const port = ref(465);
const secure = ref(true);
const username = ref("");
const password = ref("");
const fromName = ref("");
const configured = ref(false);

const saving = ref(false);
const testing = ref(false);
const feedback = ref<{ type: "success" | "error" | "info"; text: string } | null>(null);

onMounted(async () => {
  try {
    const c: PublicConfig = await api.getConfig();
    host.value = c.smtp.host;
    port.value = c.smtp.port;
    secure.value = c.smtp.secure;
    username.value = c.smtp.username;
    password.value = c.smtp.password; // "********" sentinel
    fromName.value = c.smtp.fromName;
    configured.value = c.configured;
  } catch (e) {
    feedback.value = { type: "error", text: (e as Error).message };
  }
});

async function save() {
  saving.value = true;
  feedback.value = null;
  try {
    const c = await api.putConfig({
      host: host.value,
      port: port.value,
      secure: secure.value,
      username: username.value,
      password: password.value, // server keeps existing if "********"
      fromName: fromName.value,
    });
    configured.value = c.configured;
    password.value = c.smtp.password; // reset to sentinel
    feedback.value = { type: "success", text: "已保存" };
    message.success("已保存");
  } catch (e) {
    feedback.value = { type: "error", text: (e as Error).message };
  } finally {
    saving.value = false;
  }
}

async function test() {
  testing.value = true;
  feedback.value = null;
  try {
    const r = await api.test();
    feedback.value = { type: "success", text: r.message };
    message.success(r.message);
  } catch (e) {
    feedback.value = { type: "error", text: (e as Error).message };
  } finally {
    testing.value = false;
  }
}
</script>

<template>
  <NForm label-placement="left" label-width="120" style="max-width: 720px;">
    <NFormItem label="SMTP Host">
      <NInput v-model:value="host" placeholder="smtp.qq.com" />
    </NFormItem>
    <NFormItem label="Port">
      <NInputNumber v-model:value="port" :min="1" :max="65535" />
    </NFormItem>
    <NFormItem label="SSL/TLS">
      <NSwitch v-model:value="secure" />
    </NFormItem>
    <NFormItem label="用户名">
      <NInput v-model:value="username" placeholder="xxx@qq.com" />
    </NFormItem>
    <NFormItem label="密码 / 授权码">
      <NInput v-model:value="password" type="password" show-password-on="click" placeholder="留空或 ****** 表示不修改" />
    </NFormItem>
    <NFormItem label="发件人显示名">
      <NInput v-model:value="fromName" placeholder="可选" />
    </NFormItem>

    <NAlert v-if="feedback" :type="feedback.type" :title="feedback.text" closable style="margin: 12px 0;" />
    <NAlert v-if="!configured" type="info" title="尚未配置 SMTP，发件功能将不可用" />

    <NSpace>
      <NButton type="primary" :loading="saving" @click="save">保存</NButton>
      <NButton :loading="testing" @click="test">测试连接</NButton>
    </NSpace>
  </NForm>
</template>
