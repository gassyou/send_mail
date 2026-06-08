<script setup lang="ts">
import { ref } from "vue";
import { NForm, NFormItem, NInput, NButton, NUpload, NAlert, NSpace, useMessage, type UploadFileInfo } from "naive-ui";
import Editor from "@tinymce/tinymce-vue";
import { api } from "../lib/api.ts";

const message = useMessage();

const to = ref("");
const subject = ref("");
const html = ref("<p></p>");
const files = ref<UploadFileInfo[]>([]);
const sending = ref(false);
const errorMsg = ref<string | null>(null);
const okMsg = ref<string | null>(null);

function onFileChange(options: { fileList: UploadFileInfo[] }) {
  files.value = options.fileList;
}

async function send() {
  errorMsg.value = null;
  okMsg.value = null;
  sending.value = true;
  try {
    const form = new FormData();
    form.append("to", to.value);
    form.append("subject", subject.value);
    form.append("html", html.value);
    for (const f of files.value) {
      if (f.file) form.append("attachments", f.file);
    }
    const r = await api.send(form);
    if (r.success) {
      okMsg.value = r.message ?? "发送成功";
      message.success(okMsg.value);
    } else {
      errorMsg.value = r.error ?? "发送失败";
    }
  } catch (e) {
    errorMsg.value = (e as Error).message;
  } finally {
    sending.value = false;
  }
}
</script>

<template>
  <NForm label-placement="top" style="max-width: 960px;">
    <NFormItem label="收件人（多个以 ; 分隔）">
      <NInput v-model:value="to" placeholder="a@x.com;b@y.com" />
    </NFormItem>
    <NFormItem label="主题">
      <NInput v-model:value="subject" placeholder="Subject" />
    </NFormItem>
    <NFormItem label="正文（HTML）">
      <Editor
        v-model="html"
        :init="{
          height: 400,
          menubar: false,
          plugins: 'lists link image code table',
          toolbar: 'undo redo | bold italic underline | bullist numlist | link image | table | code',
        }"
      />
    </NFormItem>
    <NFormItem label="附件">
      <NUpload multiple :max="10" @change="onFileChange" :default-upload="false">
        <NButton>选择文件</NButton>
      </NUpload>
    </NFormItem>

    <NAlert v-if="errorMsg" type="error" :title="errorMsg" closable style="margin-bottom: 12px;" />
    <NAlert v-if="okMsg" type="success" :title="okMsg" closable style="margin-bottom: 12px;" />

    <NSpace>
      <NButton type="primary" :loading="sending" @click="send">发送</NButton>
    </NSpace>
  </NForm>
</template>
