export type Direction = 'up' | 'down';

export type DataFileKind = 'atp' | 'simulation' | 'brake' | 'traction';

export interface RawCivilSpeedRow {
  stationName: string;
  startMileage: number;
  endMileage: number;
  speedLimitKmh: number;
}

export interface RawAtoSpeedRow {
  mileage: number;
  targetSpeedKmh: number;
}

export interface RawSimulationRow {
  timeS: number;
  mileage: number;
  actualSpeedKmh: number;
}

export interface RawBrakeRow {
  speedKmh: number;
  maxBrakeAcceleration: number;
}

export interface RawTractionRow {
  speedKmh: number;
  maxTractionAcceleration: number;
}

export interface CivilSegment {
  stationName: string;
  startAbs: number;
  endAbs: number;
  startRel: number;
  endRel: number;
  speedLimitKmh: number;
}

export interface BrakePoint {
  speedMs: number;
  maxBrakeAcceleration: number;
}

export interface TractionPoint {
  speedMs: number;
  maxTractionAcceleration: number;
}

export interface AlignedPoint {
  timeS: number;
  distanceM: number;
  actualSpeedKmh: number;
  actualSpeedMs: number;
  atoTargetKmh: number | null;
  civilLimitKmh: number | null;
  filteredAcceleration: number | null;
  jerk: number | null;
  brakeEfficiency: number | null;
  tractionEfficiency: number | null;
}

export interface KpiMetrics {
  totalDistanceM: number;
  totalTimeS: number;
  maxSpeedKmh: number;
  averageSpeedKmh: number;
  jerkThreshold: number;
  jerkExceedCount: number;
  jerkExceedTimeRatio: number;
  atpMarginThresholdKmh: number;
  minAtpSpeedMarginKmh: number | null;
  atpTightMarginTimeRatio: number;
}

export interface ProcessedTrainData {
  direction: Direction;
  originMileage: number;
  civilSegments: CivilSegment[];
  alignedPoints: AlignedPoint[];
  kpi: KpiMetrics;
}

export interface UploadedTrainFiles {
  atp?: File;
  simulation?: File;
  brake?: File;
  traction?: File;
}
