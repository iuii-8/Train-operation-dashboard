<script setup lang="ts">
import { computed } from 'vue';
import VChart from 'vue-echarts';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { LineChart } from 'echarts/charts';
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkAreaComponent,
  ToolboxComponent,
  TooltipComponent,
} from 'echarts/components';
import { createTrainChartOption } from '../services/chartOptions';
import type { ProcessedTrainData } from '../types/train';

const props = defineProps<{
  data: ProcessedTrainData | null;
}>();

use([
  CanvasRenderer,
  LineChart,
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkAreaComponent,
  ToolboxComponent,
  TooltipComponent,
]);

const option = computed(() => (props.data ? createTrainChartOption(props.data) : null));
</script>

<template>
  <section class="chart-shell">
    <VChart v-if="option" class="chart" :option="option" autoresize />
    <div v-else class="empty-state">
      <strong>等待数据</strong>
      <span>上传四类 Excel/CSV 文件后生成运行曲线、限速曲线与牵引/制动效率分析。</span>
    </div>
  </section>
</template>

<style scoped>
.chart-shell {
  min-height: 0;
  height: 100%;
  background: #fff;
  border: 1px solid #d9e1e8;
  border-radius: 8px;
  overflow: hidden;
}

.chart {
  width: 100%;
  height: 100%;
}

.empty-state {
  height: 100%;
  min-height: 420px;
  display: grid;
  place-items: center;
  align-content: center;
  gap: 8px;
  color: #6b7c8f;
  background: linear-gradient(180deg, #ffffff 0%, #f8fafb 100%);
}

.empty-state strong {
  font-size: 18px;
  color: #203040;
}

.empty-state span {
  max-width: 420px;
  text-align: center;
  line-height: 1.7;
}
</style>
