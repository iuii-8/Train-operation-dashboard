<script setup lang="ts">
import { storeToRefs } from 'pinia';
import ChartComponent from './components/ChartComponent.vue';
import FileDropZone from './components/FileDropZone.vue';
import { useTrainDataStore } from './stores/trainDataStore';
import type { DataFileKind, Direction } from './types/train';

const store = useTrainDataStore();
const { direction, files, processedData, loading, errorMessage, hasAllFiles } = storeToRefs(store);

const fileLabels: Array<{ kind: DataFileKind; title: string }> = [
  { kind: 'atp', title: 'ATP顶棚速度' },
  { kind: 'simulation', title: '实际仿真曲线' },
  { kind: 'brake', title: '制动特性' },
  { kind: 'traction', title: '牵引特性' },
];

const formatDistance = (meters: number) => `${(meters / 1000).toFixed(2)} km`;
const formatTime = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  const restSeconds = Math.round(seconds % 60);
  return `${minutes}分 ${restSeconds}秒`;
};
const formatSpeed = (speed: number) => `${speed.toFixed(1)} km/h`;
const formatNullableMargin = (value: number | null) => (value === null ? '-' : `${value.toFixed(2)} km/h`);
const formatRatio = (ratio: number) => `${(ratio * 100).toFixed(1)}%`;

const handleFileSelected = (kind: DataFileKind, file: File) => {
  store.setFile(kind, file);
  if (hasAllFiles.value) {
    void store.analyze();
  }
};

const changeDirection = (nextDirection: Direction) => {
  void store.setDirection(nextDirection);
};
</script>

<template>
  <main class="app-layout">
    <aside class="control-panel">
      <header class="panel-header">
        <span class="eyebrow">Train Analytics</span>
        <h1>列车运行数据分析</h1>
      </header>

      <section class="panel-section">
        <div class="section-title">方向</div>
        <div class="direction-toggle" role="group" aria-label="运行方向">
          <button :class="{ active: direction === 'up' }" type="button" @click="changeDirection('up')">上行</button>
          <button :class="{ active: direction === 'down' }" type="button" @click="changeDirection('down')">下行</button>
        </div>
      </section>

      <section class="panel-section file-grid">
        <div class="section-title">Excel/CSV 数据</div>
        <FileDropZone
          v-for="item in fileLabels"
          :key="item.kind"
          :kind="item.kind"
          :title="item.title"
          :file="files[item.kind]"
          @file-selected="handleFileSelected"
        />
        <button class="primary-action" type="button" :disabled="!hasAllFiles || loading" @click="store.analyze">
          {{ loading ? '解析中...' : '解析并生成图表' }}
        </button>
        <button class="ghost-action" type="button" @click="store.reset">清空</button>
      </section>

      <section class="panel-section">
        <div class="section-title">KPI</div>
        <div class="kpi-grid">
          <div class="kpi-card">
            <span>总里程</span>
            <strong>{{ processedData ? formatDistance(processedData.kpi.totalDistanceM) : '-' }}</strong>
          </div>
          <div class="kpi-card">
            <span>总耗时</span>
            <strong>{{ processedData ? formatTime(processedData.kpi.totalTimeS) : '-' }}</strong>
          </div>
          <div class="kpi-card">
            <span>最高速度</span>
            <strong>{{ processedData ? formatSpeed(processedData.kpi.maxSpeedKmh) : '-' }}</strong>
          </div>
          <div class="kpi-card">
            <span>平均速度</span>
            <strong>{{ processedData ? formatSpeed(processedData.kpi.averageSpeedKmh) : '-' }}</strong>
          </div>
          <div class="kpi-card">
            <span>Jerk超限次数</span>
            <strong>{{ processedData ? processedData.kpi.jerkExceedCount : '-' }}</strong>
            <small v-if="processedData">阈值 {{ processedData.kpi.jerkThreshold.toFixed(1) }} m/s³</small>
          </div>
          <div class="kpi-card">
            <span>Jerk超限占比</span>
            <strong>{{ processedData ? formatRatio(processedData.kpi.jerkExceedTimeRatio) : '-' }}</strong>
          </div>
          <div class="kpi-card">
            <span>ATP最小裕量</span>
            <strong>{{ processedData ? formatNullableMargin(processedData.kpi.minAtpSpeedMarginKmh) : '-' }}</strong>
          </div>
          <div class="kpi-card">
            <span>ATP贴边占比</span>
            <strong>{{ processedData ? formatRatio(processedData.kpi.atpTightMarginTimeRatio) : '-' }}</strong>
            <small v-if="processedData">裕量 ≤ {{ processedData.kpi.atpMarginThresholdKmh.toFixed(0) }} km/h</small>
          </div>
        </div>
      </section>

      <p v-if="errorMessage" class="error-message">{{ errorMessage }}</p>
    </aside>

    <section class="workspace">
      <div class="workspace-toolbar">
        <div>
          <strong>统一相对距离坐标</strong>
          <span v-if="processedData">基准零点：{{ processedData.originMileage.toFixed(2) }} m</span>
          <span v-else>等待上传数据建立 X 轴</span>
        </div>
        <span class="point-count">{{ processedData?.alignedPoints.length ?? 0 }} 点</span>
      </div>
      <ChartComponent :data="processedData" />
    </section>
  </main>
</template>
