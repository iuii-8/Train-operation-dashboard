<script setup lang="ts">
import { computed, ref } from 'vue';
import type { DataFileKind } from '../types/train';

const props = defineProps<{
  kind: DataFileKind;
  title: string;
  file?: File;
}>();

const emit = defineEmits<{
  fileSelected: [kind: DataFileKind, file: File];
}>();

const dragging = ref(false);
const inputId = computed(() => `file-${props.kind}`);

const selectFile = (fileList: FileList | null) => {
  const file = fileList?.[0];
  if (file) {
    emit('fileSelected', props.kind, file);
  }
};

const onDrop = (event: DragEvent) => {
  dragging.value = false;
  selectFile(event.dataTransfer?.files ?? null);
};
</script>

<template>
  <label
    class="drop-zone"
    :class="{ dragging, filled: Boolean(file) }"
    :for="inputId"
    @dragover.prevent="dragging = true"
    @dragleave.prevent="dragging = false"
    @drop.prevent="onDrop"
  >
    <input
      :id="inputId"
      type="file"
      accept=".csv,.xls,.xlsx,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      @change="selectFile(($event.target as HTMLInputElement).files)"
    />
    <span class="drop-title">{{ title }}</span>
    <span class="drop-file">{{ file?.name ?? '拖拽或点击上传 Excel/CSV' }}</span>
  </label>
</template>

<style scoped>
.drop-zone {
  min-height: 72px;
  display: grid;
  gap: 6px;
  align-content: center;
  padding: 12px;
  border: 1px dashed #bac7d3;
  border-radius: 8px;
  background: #fbfcfd;
  cursor: pointer;
  transition:
    border-color 0.16s ease,
    background 0.16s ease;
}

.drop-zone input {
  display: none;
}

.drop-zone.dragging,
.drop-zone.filled {
  border-color: #2f7dd1;
  background: #f2f8fd;
}

.drop-title {
  color: #203040;
  font-size: 13px;
  font-weight: 700;
}

.drop-file {
  overflow: hidden;
  color: #627385;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
