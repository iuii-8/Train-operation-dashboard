import type { EChartsOption, SeriesOption } from 'echarts';
import type { ProcessedTrainData } from '../types/train';

const formatNumber = (value: number, digits = 1) =>
  Number.isFinite(value) ? value.toFixed(digits) : '-';

const buildSeries = (data: ProcessedTrainData): SeriesOption[] => {
  const xAxis = data.alignedPoints.map((point) => Number(point.distanceM.toFixed(2)));

  return [
    {
      name: '土建限速',
      type: 'line',
      step: 'end',
      large: true,
      sampling: 'lttb',
      showSymbol: false,
      lineStyle: {
        width: 2,
        color: '#7a8a99',
      },
      emphasis: {
        focus: 'series',
      },
      data: data.alignedPoints.map((point, index) => [xAxis[index], point.civilLimitKmh]),
      markArea: {
        silent: true,
        itemStyle: {
          color: 'rgba(45, 125, 210, 0.08)',
        },
        label: {
          color: '#58718a',
          fontSize: 11,
        },
        data: data.civilSegments
          .filter((segment) => segment.endRel > 0 && segment.stationName)
          .map((segment) => [
            {
              name: segment.stationName,
              xAxis: Math.max(0, Number(segment.startRel.toFixed(2))),
            },
            {
              xAxis: Number(segment.endRel.toFixed(2)),
            },
          ]),
      },
    },
    {
      name: 'ATO目标速度',
      type: 'line',
      smooth: true,
      large: true,
      sampling: 'lttb',
      showSymbol: false,
      connectNulls: false,
      lineStyle: {
        width: 2,
        color: '#2f7dd1',
      },
      data: data.alignedPoints.map((point, index) => [xAxis[index], point.atoTargetKmh]),
    },
    {
      name: '实际速度',
      type: 'line',
      smooth: true,
      large: true,
      sampling: 'lttb',
      showSymbol: false,
      connectNulls: false,
      lineStyle: {
        width: 2.4,
        color: '#16a085',
      },
      areaStyle: {
        color: 'rgba(22, 160, 133, 0.08)',
      },
      data: data.alignedPoints.map((point, index) => [xAxis[index], point.actualSpeedKmh]),
    },
    {
      name: '动态牵引效率',
      type: 'line',
      yAxisIndex: 1,
      smooth: true,
      large: true,
      sampling: 'lttb',
      showSymbol: false,
      connectNulls: false,
      lineStyle: {
        width: 2,
        color: '#8e6bd8',
      },
      data: data.alignedPoints.map((point, index) => [
        xAxis[index],
        point.tractionEfficiency === null ? null : Number(point.tractionEfficiency.toFixed(2)),
      ]),
    },
    {
      name: '动态制动效率',
      type: 'line',
      yAxisIndex: 1,
      smooth: true,
      large: true,
      sampling: 'lttb',
      showSymbol: false,
      connectNulls: false,
      lineStyle: {
        width: 2,
        color: '#d85b4a',
      },
      data: data.alignedPoints.map((point, index) => [
        xAxis[index],
        point.brakeEfficiency === null ? null : Number(point.brakeEfficiency.toFixed(2)),
      ]),
    },
  ];
};

export const createTrainChartOption = (data: ProcessedTrainData): EChartsOption => ({
  backgroundColor: '#ffffff',
  animation: false,
  color: ['#7a8a99', '#2f7dd1', '#16a085', '#8e6bd8', '#d85b4a'],
  grid: {
    left: 62,
    right: 72,
    top: 58,
    bottom: 72,
    containLabel: false,
  },
  legend: {
    top: 14,
    right: 16,
    itemWidth: 18,
    itemHeight: 8,
    textStyle: {
      color: '#34495e',
      fontSize: 12,
    },
  },
  tooltip: {
    trigger: 'axis',
    axisPointer: {
      type: 'cross',
      snap: false,
    },
    valueFormatter: (value) => {
      if (typeof value !== 'number') return '-';
      return formatNumber(value, 2);
    },
  },
  toolbox: {
    right: 16,
    top: 42,
    feature: {
      dataZoom: {
        yAxisIndex: 'none',
      },
      restore: {},
      saveAsImage: {
        pixelRatio: 2,
      },
    },
  },
  xAxis: {
    type: 'value',
    name: '相对累积距离 (m)',
    nameGap: 28,
    min: 0,
    axisLine: {
      lineStyle: {
        color: '#9ca8b3',
      },
    },
    splitLine: {
      lineStyle: {
        color: '#eef2f5',
      },
    },
    axisLabel: {
      color: '#5f6f7f',
    },
  },
  yAxis: [
    {
      type: 'value',
      name: '速度 (km/h)',
      min: 0,
      axisLine: {
        show: true,
        lineStyle: {
          color: '#8b99a6',
        },
      },
      splitLine: {
        lineStyle: {
          color: '#edf1f4',
        },
      },
      axisLabel: {
        color: '#5f6f7f',
      },
    },
    {
      type: 'value',
      name: '牵引/制动效率 (%)',
      min: 0,
      max: 120,
      axisLine: {
        show: true,
        lineStyle: {
          color: '#d85b4a',
        },
      },
      splitLine: {
        show: false,
      },
      axisLabel: {
        color: '#9f4d43',
        formatter: '{value}%',
      },
    },
  ],
  dataZoom: [
    {
      type: 'inside',
      xAxisIndex: 0,
      filterMode: 'none',
      throttle: 16,
    },
    {
      type: 'slider',
      xAxisIndex: 0,
      height: 24,
      bottom: 24,
      filterMode: 'none',
      brushSelect: true,
      borderColor: '#d8e0e7',
      fillerColor: 'rgba(47, 125, 209, 0.14)',
      handleStyle: {
        color: '#2f7dd1',
      },
    },
  ],
  series: buildSeries(data),
});
