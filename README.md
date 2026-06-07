# Train Operation Data Analysis and Visualization Dashboard

## 1. Project Overview

This project is a front-end visualization and analysis system for rail transit train operation simulation data. Built with Vue 3, TypeScript, and Apache ECharts, it reads Excel/CSV data files directly in the browser and processes track speed limits, ATO target speed, actual train speed, traction characteristics, and braking characteristics. All results are aligned and displayed together for operation quality assessment.

The main goal is to unify data from different sources and sampling methods into a single “relative cumulative distance” coordinate system, helping analyze speed control performance, traction/braking utilization, ride smoothness, and ATP speed margin.

## 2. Tech Stack

| Category | Technology |
| --- | --- |
| Front-end framework | Vue 3 |
| Language | TypeScript |
| Build tool | Vite |
| State management | Pinia |
| Charting library | Apache ECharts, vue-echarts |
| Data parsing | xlsx, PapaParse |
| Styling | Native CSS |

## 3. Project Structure

```text
train-dashboard/
  index.html
  package.json
  vite.config.ts
  tsconfig.json
  README.md
  src/
    App.vue
    main.ts
    components/
      ChartComponent.vue
      FileDropZone.vue
    services/
      chartOptions.ts
      csvParser.ts
      dataProcessor.ts
    stores/
      trainDataStore.ts
    styles/
      global.css
    types/
      train.ts
```

Key files:

| File | Purpose |
| --- | --- |
| `src/App.vue` | Main page layout with direction toggle, file upload, KPI display, and chart area. |
| `src/components/FileDropZone.vue` | File upload component supporting drag-and-drop and click-to-select for Excel/CSV files. |
| `src/components/ChartComponent.vue` | ECharts chart component for rendering speed curves, efficiency curves, and station sections. |
| `src/services/csvParser.ts` | Table parsing module supporting `.xls`, `.xlsx`, and `.csv` file reading. |
| `src/services/dataProcessor.ts` | Core data processing module, including coordinate alignment, interpolation, acceleration, jerk, traction/braking efficiency, and KPI calculations. |
| `src/services/chartOptions.ts` | ECharts configuration module for axes, series, DataZoom, and markArea settings. |
| `src/stores/trainDataStore.ts` | Pinia store managing uploaded files, current direction, parsed results, loading state, and errors. |
| `src/types/train.ts` | TypeScript type definitions. |
| `src/styles/global.css` | Global page styles. |

## 4. Data File Description

The system supports uploading four types of data files in either Excel or CSV format.

| Upload input | File example | Description |
| --- | --- | --- |
| ATP speed ceiling | `ATP顶棚速度数据.xls` | Workbook contains sheets like `土建上行`, `土建下行`, `ATO目标速度上行`, and `ATO目标速度下行`. |
| Actual simulation curve | `列车目标速度曲线.xlsx` | Contains simulation time, train position, and actual train speed. |
| Braking characteristic | `制动特性曲线.xls` | Contains speed vs. maximum braking acceleration. |
| Traction characteristic | `牵引特性曲线.xls` | Contains speed vs. maximum traction acceleration. |

Only the ATP speed ceiling file is split by direction. The direction toggle selects the corresponding sheet:

- Up direction: reads `土建上行` and `ATO目标速度上行`. 
- Down direction: reads `土建下行` and `ATO目标速度下行`.

The actual simulation curve is not forcibly inverted by the direction buttons. It automatically builds the relative distance axis based on the direction of position change over time.

## 5. Core Data Processing Flow

### 1. Table parsing

The system selects the parsing method based on the file extension:

- `.xls` and `.xlsx` files are parsed with `xlsx`.
- `.csv` files are parsed with `PapaParse`.

After parsing, the headers are normalized by removing spaces, parentheses, and case differences to improve compatibility with different header formats.

### 2. Relative distance coordinate alignment

Since different files have different starting points and sampling methods, the system uses the actual simulation curve to establish a unified X axis.

Processing steps:

1. Sort the actual simulation curve by simulation time.
2. Use the first valid position in the actual simulation curve as the reference zero point `X0`.
3. Automatically determine the forward mileage direction from the position change direction over time.
4. Convert all data to relative cumulative distance:

```text
relative distance = (current absolute position - reference zero point) × direction sign
```

This avoids negative distances and disappearing curves caused by forced inversion when analyzing the down direction.

### 3. Track speed limit section mapping

The track speed limit is section-based, while the actual simulation curve is high-frequency sample data. The system maps each simulation distance point to the corresponding track speed limit section using binary search.

This method is efficient and suitable for processing tens of thousands of sample points.

### 4. ATO target speed interpolation

ATO target speed is usually discrete. The system finds the two adjacent ATO target speed points for the current relative distance and linearly interpolates to obtain the target speed at the same sample points as the actual simulation curve.

### 5. Acceleration and jerk calculation

The system first converts all speeds to the SI unit `m/s`, then computes actual acceleration between adjacent points:

```text
acceleration a = Δv / Δt
```

To reduce noise from speed measurement spikes, acceleration is smoothed using a moving average filter. Jerk is then calculated from the filtered acceleration:

```text
jerk = Δa / Δt
```

Jerk is measured in `m/s³` and is used to evaluate ride smoothness.

### 6. Dynamic traction efficiency calculation

When the train is accelerating (`a > 0` after filtering), the system looks up the maximum traction acceleration at the current speed from the traction characteristic curve and linearly interpolates the theoretical limit.

The dynamic traction efficiency is calculated as:

```text
dynamic traction efficiency = |actual acceleration| / |maximum traction acceleration| × 100%
```

During non-acceleration phases, traction efficiency is set to `null` and not drawn in the chart.

### 7. Dynamic braking efficiency calculation

When the train is decelerating (`a < 0` after filtering), the system looks up the maximum braking acceleration at the current speed from the braking characteristic curve and linearly interpolates the theoretical limit.

The dynamic braking efficiency is calculated as:

```text
dynamic braking efficiency = |actual acceleration| / |maximum braking acceleration| × 100%
```

During non-deceleration phases, braking efficiency is set to `null` and not drawn in the chart.

## 6. Chart Design

The main chart uses Apache ECharts with relative cumulative distance on the X axis.

| Chart element | Description |
| --- | --- |
| X axis | Relative cumulative distance in meters (`m`). |
| Left Y axis | Speed in kilometers per hour (`km/h`). |
| Right Y axis | Dynamic traction/braking efficiency in percent (`%`). |
| Track speed limit | Step line showing the ATP speed ceiling. |
| ATO target speed | Smooth line showing the target speed curve. |
| Actual speed | Smooth line showing actual train speed. |
| Dynamic traction efficiency | Right-axis curve shown only during acceleration. |
| Dynamic braking efficiency | Right-axis curve shown only during braking. |
| Station sections | Background shading drawn using `markArea`. |

To ensure performance with large datasets, the chart uses:

- `large: true`
- `sampling: 'lttb'`
- `DataZoom` for range zooming
- `showSymbol: false`

## 7. KPI Metric System

The control panel displays several performance evaluation indicators.

### 1. Total distance

Represents the relative cumulative distance of the current simulation run.

```text
total distance = end relative distance - start relative distance
```

### 2. Total duration

Represents the time difference between the first and last sample in the actual simulation curve.

```text
total duration = final simulation time - initial simulation time
```

### 3. Maximum speed

The maximum speed in the actual speed curve.

```text
maximum speed = max(actual speed)
```

### 4. Average speed

The average speed over the entire run.

```text
average speed = total distance / total duration
```

The system calculates internally in `m/s` and displays values converted to `km/h`.

### 5. Jerk exceedance count

Jerk is the time derivative of acceleration and is an important metric for ride smoothness. The system currently uses the threshold:

```text
0.5 m/s³
```

A point is counted as a jerk exceedance if:

```text
|jerk| > 0.5 m/s³
```

A higher count indicates more frequent acceleration changes and poorer ride smoothness.

### 6. Jerk exceedance ratio

Represents the portion of total run time during which jerk exceedances occur.

```text
jerk exceedance ratio = jerk exceedance duration / total duration
```

This metric measures how long unstable operation persists during the entire run.

### 7. Minimum ATP margin

ATP speed margin measures the safety buffer between actual speed and the track speed limit.

```text
ATP margin = track speed limit - actual speed
```

The minimum ATP margin is the smallest margin during the run:

```text
minimum ATP margin = min(track speed limit - actual speed)
```

A negative value means the actual speed exceeds the track limit. A value near zero means the train frequently runs close to the ATP ceiling, leaving little safety margin.

### 8. ATP boundary ratio

The system currently defines ATP boundary status when the speed margin is less than or equal to `2 km/h` and does not exceed the limit:

```text
0 ≤ track speed limit - actual speed ≤ 2 km/h
```

ATP boundary ratio is calculated as:

```text
ATP boundary ratio = ATP boundary duration / total duration
```

A higher ratio indicates the train spends more time running close to the ATP limit.

## 8. Page Interaction

1. Select the running direction by clicking the “Up” or “Down” button.
2. Upload the four Excel/CSV data files.
3. Click “Parse and Generate Chart.”
4. View speed curves, traction/braking efficiency curves, and station sections in the chart area.
5. View performance metrics in the KPI panel.
6. Use the DataZoom controls below the chart to zoom and inspect local sections.

## 9. Run Instructions

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Build for production:

```bash
npm run build
```

Preview the production build:

```bash
npm run preview
```

## 10. Project Features

1. Pure front-end parsing of Excel/CSV files without backend dependency.
2. Supports aligning multiple data sources, solving inconsistent start points and sampling rates.
3. Uses binary search and linear interpolation for efficient large-scale data processing.
4. Supports chart rendering and zooming with tens of thousands of sample points.
5. Evaluates operational efficiency, ride smoothness, and ATP safety margin simultaneously.
6. Uses a modular structure that separates data parsing, business logic, state management, and chart rendering for easier maintenance and extension.

## 11. Future Extensions

1. Add energy metrics such as traction energy consumption and electric braking recovery rate.
2. Add a separate jerk chart to locate unstable segments.
3. Add ATP margin curves or envelope area metrics to further quantify proximity to speed limits.
4. Support exporting KPI reports and chart screenshots.
5. Add a data validation panel to flag missing fields, abnormal speeds, and limit violations.