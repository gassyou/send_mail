<script setup lang="ts">
import { ref } from "vue";
import { NForm, NFormItem, NInput, NButton, NUpload, NAlert, NSpace, useMessage, type UploadFileInfo } from "naive-ui";
import { QuillEditor } from "@vueup/vue-quill";
import "@vueup/vue-quill/dist/vue-quill.snow.css";
import { api } from "../lib/api.ts";

const message = useMessage();
const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024; // 20 MB per file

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
      if (!f.file) continue;
      if (f.file.size > MAX_ATTACHMENT_BYTES) {
        errorMsg.value = `附件 ${f.name} 超过 20MB 上限`;
        sending.value = false;
        return;
      }
      form.append("attachments", f.file);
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
      <QuillEditor
        v-model:content="html"
        content-type="html"
        theme="snow"
        :toolbar="[
          ['bold', 'italic', 'underline'],
          [{ list: 'ordered' }, { list: 'bullet' }],
          ['link', 'image'],
          [{ table: [] }],
          ['code-block'],
          ['clean'],
        ]"
        style="height: 320px;"
        class="quill-host"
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

<style>
/* NFormItem's .n-form-item-blank is `display: flex` by default, which clamps
   child width to intrinsic content size. The Quill editor (and any other
   block widget inside NFormItem) needs the blank to behave as a plain block
   so it fills the column. Scoped CSS doesn't reach this child of a child
   component, so the rule is intentionally unscoped. */
.n-form-item:has(.quill-host) .n-form-item-blank {
  display: block !important;
}
.quill-host {
  display: block !important;
  width: 100% !important;
  box-sizing: border-box !important;
}
.quill-host .ql-toolbar.ql-snow,
.quill-host .ql-container.ql-snow {
  display: block !important;
  width: 100% !important;
  box-sizing: border-box !important;
}
</style>
