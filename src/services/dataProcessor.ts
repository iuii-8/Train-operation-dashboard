import { parseTableFile, pickValue, toNumber } from './csvParser';
import type {
  AlignedPoint,
  BrakePoint,
  CivilSegment,
  Direction,
  KpiMetrics,
  ProcessedTrainData,
  RawAtoSpeedRow,
  RawBrakeRow,
  RawCivilSpeedRow,
  RawSimulationRow,
  RawTractionRow,
  TractionPoint,
  UploadedTrainFiles,
} from '../types/train';

const KMH_TO_MS = 1000 / 3600;
const MS_TO_KMH = 3600 / 1000;
const JERK_THRESHOLD = 0.5;
const ATP_MARGIN_THRESHOLD_KMH = 2;

const FIELD_KEYS = {
  stationName: ['车站名称', '车站', '站名', 'stationName', 'station'],
  startMileage: ['信号里程起点', '里程起点', '起点', 'startMileage', 'start'],
  endMileage: ['信号里程终点', '里程终点', '终点', 'endMileage', 'end'],
  civilSpeed: ['土建限速', '限速', '速度', 'speedLimit', 'speed'],
  distance: ['距离', '里程', '信号里程', 'distance', 'mileage'],
  targetSpeed: ['目标速度', 'ATO目标速度', '速度', 'targetSpeed'],
  time: ['仿真时间', '时间', 'time', 't'],
  position: ['列车位置', '位置', '绝对信号里程', '信号里程', 'position', 'mileage'],
  actualSpeed: ['实际列车速度', '实际速度', '列车速度', '速度', 'actualSpeed'],
  brakeSpeed: ['速度', 'speed'],
  brakeAcceleration: ['最大制动加速度', '制动加速度', '加速度', 'maxBrakeAcceleration', 'acceleration'],
  tractionSpeed: ['速度', 'speed'],
  tractionAcceleration: ['最大牵引加速度', '牵引加速度', '加速度', 'maxTractionAcceleration', 'acceleration'],
};

const sortByMileage = <T extends { mileage: number }>(rows: T[], direction: Direction) =>
  [...rows].sort((a, b) => (direction === 'up' ? a.mileage - b.mileage : b.mileage - a.mileage));

const buildTravelAxis = (rows: RawSimulationRow[]) => {
  const originMileage = rows[0].mileage;
  const lastMovingPoint = [...rows].reverse().find((row) => row.mileage !== originMileage);
  const mileageSign = !lastMovingPoint || lastMovingPoint.mileage >= originMileage ? 1 : -1;

  return {
    originMileage,
    mileageSign,
  };
};

const toRelativeDistance = (
  absoluteMileage: number,
  axis: {
    originMileage: number;
    mileageSign: number;
  },
) => (absoluteMileage - axis.originMileage) * axis.mileageSign;

const sanitizeRows = <T>(rows: T[], numericFields: (keyof T)[]) =>
  rows.filter((row) => numericFields.every((field) => Number.isFinite(Number(row[field]))));

const interpolateByDistance = (points: RawAtoSpeedRow[], distanceM: number) => {
  if (points.length === 0) return null;

  if (distanceM <= points[0].mileage) return points[0].targetSpeedKmh;
  if (distanceM >= points[points.length - 1].mileage) return points[points.length - 1].targetSpeedKmh;

  let left = 0;
  let right = points.length - 1;

  // 二分查找相邻采样点：找到第一个 mileage >= 当前距离的点，再与前一个点做线性插值。
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if (points[mid].mileage < distanceM) {
      left = mid + 1;
    } else {
      right = mid;
    }
  }

  const next = points[left];
  const prev = points[left - 1];
  const span = next.mileage - prev.mileage;
  if (span === 0) return next.targetSpeedKmh;

  const ratio = (distanceM - prev.mileage) / span;
  return prev.targetSpeedKmh + (next.targetSpeedKmh - prev.targetSpeedKmh) * ratio;
};

const findCivilLimit = (segments: CivilSegment[], distanceM: number) => {
  let left = 0;
  let right = segments.length - 1;

  // 对土建限速区段做二分映射。区段是阶梯型数据，命中后直接返回该区段限速。
  while (left <= right) {
    const mid = Math.floor((left + right) / 2);
    const segment = segments[mid];

    if (distanceM < segment.startRel) {
      right = mid - 1;
    } else if (distanceM > segment.endRel) {
      left = mid + 1;
    } else {
      return segment.speedLimitKmh;
    }
  }

  return null;
};

const interpolateCurveValue = <T extends { speedMs: number }>(
  curve: T[],
  speedMs: number,
  valueSelector: (point: T) => number,
) => {
  if (curve.length === 0) return null;

  if (speedMs <= curve[0].speedMs) return valueSelector(curve[0]);
  if (speedMs >= curve[curve.length - 1].speedMs) {
    return valueSelector(curve[curve.length - 1]);
  }

  let left = 0;
  let right = curve.length - 1;

  // 特性曲线按速度升序排列，使用二分定位速度区间后进行线性插值。
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if (curve[mid].speedMs < speedMs) {
      left = mid + 1;
    } else {
      right = mid;
    }
  }

  const next = curve[left];
  const prev = curve[left - 1];
  const span = next.speedMs - prev.speedMs;
  if (span === 0) return valueSelector(next);

  const ratio = (speedMs - prev.speedMs) / span;
  return valueSelector(prev) + (valueSelector(next) - valueSelector(prev)) * ratio;
};

const interpolateBrakeAcceleration = (brakeCurve: BrakePoint[], speedMs: number) =>
  interpolateCurveValue(brakeCurve, speedMs, (point) => point.maxBrakeAcceleration);

const interpolateTractionAcceleration = (tractionCurve: TractionPoint[], speedMs: number) =>
  interpolateCurveValue(tractionCurve, speedMs, (point) => point.maxTractionAcceleration);

const computeFilteredAcceleration = (rows: RawSimulationRow[], windowSeconds = 0.5) => {
  const accelerations = rows.map((row, index) => {
    if (index === 0) return null;

    const prev = rows[index - 1];
    const dt = row.timeS - prev.timeS;
    if (dt <= 0) return null;

    return (row.actualSpeedKmh * KMH_TO_MS - prev.actualSpeedKmh * KMH_TO_MS) / dt;
  });

  return rows.map((row, index) => {
    let sum = 0;
    let count = 0;

    // 以当前点时间为中心，取前后 0.5s 内的瞬时加速度做移动平均，压低采样毛刺。
    for (let cursor = index; cursor >= 0; cursor -= 1) {
      if (row.timeS - rows[cursor].timeS > windowSeconds) break;
      const value = accelerations[cursor];
      if (value !== null && Number.isFinite(value)) {
        sum += value;
        count += 1;
      }
    }

    for (let cursor = index + 1; cursor < rows.length; cursor += 1) {
      if (rows[cursor].timeS - row.timeS > windowSeconds) break;
      const value = accelerations[cursor];
      if (value !== null && Number.isFinite(value)) {
        sum += value;
        count += 1;
      }
    }

    return count > 0 ? sum / count : null;
  });
};

const computeJerkValues = (rows: RawSimulationRow[], accelerations: Array<number | null>) =>
  accelerations.map((acceleration, index) => {
    if (index === 0 || acceleration === null) return null;

    const prevAcceleration = accelerations[index - 1];
    const dt = rows[index].timeS - rows[index - 1].timeS;
    if (prevAcceleration === null || dt <= 0) return null;

    // Jerk 是加速度对时间的导数 da/dt，单位 m/s³。
    // 这里使用已经经过滑动平均滤波的加速度，避免原始速度差分噪声被二次放大。
    return (acceleration - prevAcceleration) / dt;
  });

const buildKpi = (points: AlignedPoint[]): KpiMetrics => {
  if (points.length === 0) {
    return {
      totalDistanceM: 0,
      totalTimeS: 0,
      maxSpeedKmh: 0,
      averageSpeedKmh: 0,
      jerkThreshold: JERK_THRESHOLD,
      jerkExceedCount: 0,
      jerkExceedTimeRatio: 0,
      atpMarginThresholdKmh: ATP_MARGIN_THRESHOLD_KMH,
      minAtpSpeedMarginKmh: null,
      atpTightMarginTimeRatio: 0,
    };
  }

  const first = points[0];
  const last = points[points.length - 1];
  const totalTimeS = Math.max(0, last.timeS - first.timeS);
  const totalDistanceM = Math.max(0, last.distanceM - first.distanceM);
  const maxSpeedKmh = Math.max(...points.map((point) => point.actualSpeedKmh));
  const atpMargins = points
    .filter((point) => point.civilLimitKmh !== null)
    .map((point) => (point.civilLimitKmh ?? 0) - point.actualSpeedKmh);
  const minAtpSpeedMarginKmh = atpMargins.length > 0 ? Math.min(...atpMargins) : null;

  let jerkExceedCount = 0;
  let jerkExceedTimeS = 0;
  let atpTightMarginTimeS = 0;

  for (let index = 1; index < points.length; index += 1) {
    const jerk = points[index].jerk;
    const dt = Math.max(0, points[index].timeS - points[index - 1].timeS);

    if (jerk !== null && Math.abs(jerk) > JERK_THRESHOLD) {
      jerkExceedCount += 1;
      jerkExceedTimeS += dt;
    }

    if (points[index].civilLimitKmh !== null) {
      const marginKmh = points[index].civilLimitKmh - points[index].actualSpeedKmh;

      // ATP 贴近度：裕量越小，说明实际速度越贴近 ATP 顶棚速度。
      // 这里用 2 km/h 作为“贴边”阈值，统计贴边运行的累计时间占比。
      if (marginKmh >= 0 && marginKmh <= ATP_MARGIN_THRESHOLD_KMH) {
        atpTightMarginTimeS += dt;
      }
    }
  }

  return {
    totalDistanceM,
    totalTimeS,
    maxSpeedKmh,
    averageSpeedKmh: totalTimeS > 0 ? (totalDistanceM / totalTimeS) * MS_TO_KMH : 0,
    jerkThreshold: JERK_THRESHOLD,
    jerkExceedCount,
    jerkExceedTimeRatio: totalTimeS > 0 ? jerkExceedTimeS / totalTimeS : 0,
    atpMarginThresholdKmh: ATP_MARGIN_THRESHOLD_KMH,
    minAtpSpeedMarginKmh,
    atpTightMarginTimeRatio: totalTimeS > 0 ? atpTightMarginTimeS / totalTimeS : 0,
  };
};

export const parseCivilRows = (records: Record<string, string>[]): RawCivilSpeedRow[] =>
  sanitizeRows(
    records.map((record) => ({
      stationName: pickValue(record, FIELD_KEYS.stationName),
      startMileage: toNumber(pickValue(record, FIELD_KEYS.startMileage)),
      endMileage: toNumber(pickValue(record, FIELD_KEYS.endMileage)),
      speedLimitKmh: toNumber(pickValue(record, FIELD_KEYS.civilSpeed)),
    })),
    ['startMileage', 'endMileage', 'speedLimitKmh'],
  );

export const parseAtoRows = (records: Record<string, string>[]): RawAtoSpeedRow[] =>
  sanitizeRows(
    records.map((record) => ({
      mileage: toNumber(pickValue(record, FIELD_KEYS.distance)),
      targetSpeedKmh: toNumber(pickValue(record, FIELD_KEYS.targetSpeed)),
    })),
    ['mileage', 'targetSpeedKmh'],
  );

export const parseSimulationRows = (records: Record<string, string>[]): RawSimulationRow[] =>
  sanitizeRows(
    records.map((record) => ({
      timeS: toNumber(pickValue(record, FIELD_KEYS.time)),
      mileage: toNumber(pickValue(record, FIELD_KEYS.position)),
      actualSpeedKmh: toNumber(pickValue(record, FIELD_KEYS.actualSpeed)),
    })),
    ['timeS', 'mileage', 'actualSpeedKmh'],
  ).sort((a, b) => a.timeS - b.timeS);

export const parseBrakeRows = (records: Record<string, string>[]): RawBrakeRow[] =>
  sanitizeRows(
    records.map((record) => ({
      speedKmh: toNumber(pickValue(record, FIELD_KEYS.brakeSpeed)),
      maxBrakeAcceleration: toNumber(pickValue(record, FIELD_KEYS.brakeAcceleration)),
    })),
    ['speedKmh', 'maxBrakeAcceleration'],
  );

export const parseTractionRows = (records: Record<string, string>[]): RawTractionRow[] =>
  sanitizeRows(
    records.map((record) => ({
      speedKmh: toNumber(pickValue(record, FIELD_KEYS.tractionSpeed)),
      maxTractionAcceleration: toNumber(pickValue(record, FIELD_KEYS.tractionAcceleration)),
    })),
    ['speedKmh', 'maxTractionAcceleration'],
  );

export const processTrainData = ({
  direction,
  civilRows,
  atoRows,
  simulationRows,
  brakeRows,
  tractionRows,
}: {
  direction: Direction;
  civilRows: RawCivilSpeedRow[];
  atoRows: RawAtoSpeedRow[];
  simulationRows: RawSimulationRow[];
  brakeRows: RawBrakeRow[];
  tractionRows: RawTractionRow[];
}): ProcessedTrainData => {
  if (simulationRows.length === 0) {
    throw new Error('缺少有效的列车实际仿真曲线数据，无法建立统一 X 轴。');
  }

  const sortedSimulation = [...simulationRows].sort((a, b) => a.timeS - b.timeS);
  const travelAxis = buildTravelAxis(sortedSimulation);
  const originMileage = travelAxis.originMileage;

  const civilSegments = civilRows
    .map<CivilSegment>((row) => {
      const startRel = toRelativeDistance(row.startMileage, travelAxis);
      const endRel = toRelativeDistance(row.endMileage, travelAxis);

      return {
        stationName: row.stationName,
        startAbs: row.startMileage,
        endAbs: row.endMileage,
        startRel: Math.min(startRel, endRel),
        endRel: Math.max(startRel, endRel),
        speedLimitKmh: row.speedLimitKmh,
      };
    })
    .filter((segment) => segment.endRel >= 0)
    .sort((a, b) => a.startRel - b.startRel);

  const atoRelative = sortByMileage(atoRows, direction)
    .map((row) => ({
      mileage: toRelativeDistance(row.mileage, travelAxis),
      targetSpeedKmh: row.targetSpeedKmh,
    }))
    .filter((row) => row.mileage >= 0)
    .sort((a, b) => a.mileage - b.mileage);

  const brakeCurve = brakeRows
    .map<BrakePoint>((row) => ({
      speedMs: row.speedKmh * KMH_TO_MS,
      maxBrakeAcceleration: row.maxBrakeAcceleration,
    }))
    .sort((a, b) => a.speedMs - b.speedMs);

  const tractionCurve = tractionRows
    .map<TractionPoint>((row) => ({
      speedMs: row.speedKmh * KMH_TO_MS,
      maxTractionAcceleration: row.maxTractionAcceleration,
    }))
    .sort((a, b) => a.speedMs - b.speedMs);

  const filteredAccelerations = computeFilteredAcceleration(sortedSimulation);
  const jerkValues = computeJerkValues(sortedSimulation, filteredAccelerations);

  const alignedPoints = sortedSimulation
    .map<AlignedPoint>((row, index) => {
      const distanceM = toRelativeDistance(row.mileage, travelAxis);
      const actualSpeedMs = row.actualSpeedKmh * KMH_TO_MS;
      const filteredAcceleration = filteredAccelerations[index];
      const jerk = jerkValues[index];
      let brakeEfficiency: number | null = null;
      let tractionEfficiency: number | null = null;

      if (filteredAcceleration !== null && filteredAcceleration < 0) {
        const maxBrakeAcceleration = interpolateBrakeAcceleration(brakeCurve, actualSpeedMs);

        if (maxBrakeAcceleration !== null && maxBrakeAcceleration !== 0) {
          brakeEfficiency = (Math.abs(filteredAcceleration) / Math.abs(maxBrakeAcceleration)) * 100;
        }
      }

      if (filteredAcceleration !== null && filteredAcceleration > 0) {
        const maxTractionAcceleration = interpolateTractionAcceleration(tractionCurve, actualSpeedMs);

        // 牵引效率只在加速工况显示：当前实际加速度 / 当前速度下最大牵引加速度。
        // 和制动效率一样，速度先统一为 m/s，加速度统一为 m/s²，再输出百分比到右侧 Y 轴。
        if (maxTractionAcceleration !== null && maxTractionAcceleration !== 0) {
          tractionEfficiency =
            (Math.abs(filteredAcceleration) / Math.abs(maxTractionAcceleration)) * 100;
        }
      }

      return {
        timeS: row.timeS,
        distanceM,
        actualSpeedKmh: row.actualSpeedKmh,
        actualSpeedMs,
        atoTargetKmh: interpolateByDistance(atoRelative, distanceM),
        civilLimitKmh: findCivilLimit(civilSegments, distanceM),
        filteredAcceleration,
        jerk,
        brakeEfficiency,
        tractionEfficiency,
      };
    })
    .filter((point) => point.distanceM >= 0)
    .sort((a, b) => a.distanceM - b.distanceM);

  return {
    direction,
    originMileage,
    civilSegments,
    alignedPoints,
    kpi: buildKpi(alignedPoints),
  };
};

export const processUploadedFiles = async (
  files: UploadedTrainFiles,
  direction: Direction,
): Promise<ProcessedTrainData> => {
  if (!files.atp || !files.simulation || !files.brake || !files.traction) {
    throw new Error('请上传ATP顶棚速度、实际仿真曲线、制动特性、牵引特性四类 Excel/CSV 文件。');
  }

  const directionName = direction === 'up' ? '上行' : '下行';
  const civilSheetNames =
    direction === 'up' ? ['土建上行', '土建(上)行', '土建（上）行'] : ['土建下行', '土建(下)行', '土建（下）行'];
  const atoSheetNames =
    direction === 'up'
      ? ['ATO目标速度上行', 'ATO目标速度(上)行', 'ATO目标速度（上）行']
      : ['ATO目标速度下行', 'ATO目标速度(下)行', 'ATO目标速度（下）行'];

  const [civilRecords, atoRecords, simulationRecords, brakeRecords, tractionRecords] = await Promise.all([
    parseTableFile(files.atp, {
      label: `土建${directionName}`,
      exactNames: civilSheetNames,
      includes: ['土建', directionName],
    }),
    parseTableFile(files.atp, {
      label: `ATO目标速度${directionName}`,
      exactNames: atoSheetNames,
      includes: ['ATO目标速度', directionName],
    }),
    parseTableFile(files.simulation),
    parseTableFile(files.brake),
    parseTableFile(files.traction),
  ]);

  return processTrainData({
    direction,
    civilRows: parseCivilRows(civilRecords),
    atoRows: parseAtoRows(atoRecords),
    simulationRows: parseSimulationRows(simulationRecords),
    brakeRows: parseBrakeRows(brakeRecords),
    tractionRows: parseTractionRows(tractionRecords),
  });
};
