<script setup lang="ts">
import { h, onMounted, ref } from "vue";
import { NDataTable, NButton, NSpace, NRadioGroup, NRadio, NInput, NPagination, NPopconfirm, NTag, useMessage, type DataTableColumns } from "naive-ui";
import { api, type HistoryItem } from "../lib/api.ts";

const message = useMessage();
const items = ref<HistoryItem[]>([]);
const total = ref(0);
const page = ref(1);
const pageSize = ref(20);
const filterSuccess = ref<"all" | "0" | "1">("all");
const filterQ = ref("");
const loading = ref(false);

const columns: DataTableColumns<HistoryItem> = [
  { title: "时间", key: "createdAt", width: 170 },
  { title: "发件人", key: "fromAddr", width: 180 },
  { title: "收件人", key: "toAddrs" },
  { title: "主题", key: "subject", ellipsis: { tooltip: true } },
  { title: "附件", key: "attachmentCount", width: 60 },
  {
    title: "状态", key: "success", width: 90,
    render: (row) => h(NTag, { type: row.success ? "success" : "error", bordered: false },
      { default: () => (row.success ? "成功" : "失败") }),
  },
  {
    title: "错误", key: "errorMessage", width: 200, ellipsis: { tooltip: true },
    render: (row) => row.errorMessage ?? "",
  },
  {
    title: "操作", key: "actions", width: 100,
    render: (row) => h(NPopconfirm, { onPositiveClick: () => onDelete(row) }, {
      trigger: () => h(NButton, { size: "small", quaternary: true }, () => "删除"),
      default: () => "确认删除此条？",
    }),
  },
];

async function load() {
  loading.value = true;
  try {
    const r = await api.history({ page: page.value, pageSize: pageSize.value, success: filterSuccess.value, q: filterQ.value });
    items.value = r.items;
    total.value = r.total;
  } catch (e) {
    message.error((e as Error).message);
  } finally {
    loading.value = false;
  }
}

async function onDelete(row: HistoryItem) {
  await api.deleteHistory(row.id);
  message.success("已删除");
  await load();
}

async function onClear() {
  await api.clearHistory();
  message.success("已清空");
  await load();
}

onMounted(load);
</script>

<template>
  <div>
    <NSpace align="center" style="margin-bottom: 12px;">
      <NRadioGroup v-model:value="filterSuccess" @update:value="() => { page = 1; load(); }">
        <NRadio value="all">全部</NRadio>
        <NRadio value="1">成功</NRadio>
        <NRadio value="0">失败</NRadio>
      </NRadioGroup>
      <NInput v-model:value="filterQ" placeholder="搜索主题/收件人" clearable style="width: 240px;" @keyup.enter="() => { page = 1; load(); }" />
      <NButton @click="() => { page = 1; load(); }">搜索</NButton>
      <NPopconfirm @positive-click="onClear">
        <template #trigger><NButton type="error" ghost>清空全部</NButton></template>
        确认清空所有历史？此操作不可恢复。
      </NPopconfirm>
    </NSpace>

    <NDataTable
      :columns="columns"
      :data="items"
      :loading="loading"
      :bordered="false"
      :pagination="false"
      :row-key="(r: HistoryItem) => r.id"
    />
    <NPagination
      style="margin-top: 12px;"
      v-model:page="page"
      :page-size="pageSize"
      :item-count="total"
      @update:page="load"
    />
  </div>
</template>
