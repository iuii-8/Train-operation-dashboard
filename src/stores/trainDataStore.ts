import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { processUploadedFiles } from '../services/dataProcessor';
import type { Direction, ProcessedTrainData, UploadedTrainFiles } from '../types/train';

export const useTrainDataStore = defineStore('trainData', () => {
  const direction = ref<Direction>('up');
  const files = ref<UploadedTrainFiles>({});
  const processedData = ref<ProcessedTrainData | null>(null);
  const loading = ref(false);
  const errorMessage = ref('');

  const hasAllFiles = computed(() =>
    Boolean(files.value.atp && files.value.simulation && files.value.brake && files.value.traction),
  );

  const setFile = (kind: keyof UploadedTrainFiles, file: File) => {
    files.value = {
      ...files.value,
      [kind]: file,
    };
  };

  const setDirection = async (nextDirection: Direction) => {
    direction.value = nextDirection;
    if (hasAllFiles.value) {
      await analyze();
    }
  };

  const analyze = async () => {
    loading.value = true;
    errorMessage.value = '';

    try {
      processedData.value = await processUploadedFiles(files.value, direction.value);
    } catch (error) {
      processedData.value = null;
      errorMessage.value = error instanceof Error ? error.message : '数据解析失败，请检查 Excel/CSV 表头和数值格式。';
    } finally {
      loading.value = false;
    }
  };

  const reset = () => {
    files.value = {};
    processedData.value = null;
    errorMessage.value = '';
  };

  return {
    direction,
    files,
    processedData,
    loading,
    errorMessage,
    hasAllFiles,
    setFile,
    setDirection,
    analyze,
    reset,
  };
});
