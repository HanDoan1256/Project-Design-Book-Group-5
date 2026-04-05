// File: shared/js/utils/constants.js
export const TEST_TYPES = [
  { key: "drug", label: "Drug Test" },
  { key: "breath", label: "Breath Test" },
];

export const YEAR_MODES = [
  { key: "exact", label: "Exact year" },
  { key: "range", label: "Year range" },
];

export const DETAIL_YEARS = [2023, 2024];

export const LINE_METRICS = [
  { key: "count", label: "Count" },
  { key: "rate", label: "Positive Rate" },
];

export const TREND_BAR_METRICS = [
  { key: "tests", label: "Total Tests" },
  { key: "positive", label: "Positive Cases" },
];

export const JURISDICTIONS = ["ACT", "NSW", "NT", "QLD", "SA", "TAS", "VIC", "WA"];

export const AGE_ORDER = [
  "0-16",
  "17-25",
  "26-39",
  "40-64",
  "65 and over",
  "Unknown",
];

export const LOCATION_ORDER = [
  "Major Cities of Australia",
  "Inner Regional Australia",
  "Outer Regional Australia",
  "Remote Australia",
  "Very Remote Australia",
  "Unknown",
];

export const METHOD_ORDER = [
  "Indicator (Stage 1)",
  "Secondary Confirmatory (Stage 2)",
  "Laboratory or Toxicology (Stage 3)",
];

export const DRUG_KEYS = [
  "AMPHETAMINE",
  "CANNABIS",
  "COCAINE",
  "ECSTASY",
  "METHYLAMPHETAMINE",
  "OTHER",
];

export const STATE_NAME_TO_CODE = {
  "New South Wales": "NSW",
  Victoria: "VIC",
  Queensland: "QLD",
  "South Australia": "SA",
  "Western Australia": "WA",
  Tasmania: "TAS",
  "Northern Territory": "NT",
  "Australian Capital Territory": "ACT",
};

export const UI_COLORS = {
  bgPage: "#050816",
  bgCardLeft: "#0B1630",
  bgCardRight: "#1A1033",
  borderCard: "#1D3D6B",
  textPrimary: "#EAF2FF",
  textSecondary: "#9FB4D9",
  textMuted: "#6E83A8",
};

export const ACCENT_COLORS = {
  cyan: "#53D7FF",
  blue: "#5D84FF",
  violet: "#A16CFF",
};

export const DATA_COLORS = {
  blue: "#5D84FF",
  cyan: "#53D7FF",
  violet: "#A16CFF",
  teal: "#63D5C4",
  magenta: "#D65BAA",
  orange: "#F29A4A",
  gold: "#F2C14E",
  muted: "#8EA4C8",
};

export const COLORS = {
  tests: DATA_COLORS.blue,
  positive: DATA_COLORS.violet,
  rate: DATA_COLORS.cyan,
  mirrorLeft: "#70cefe",
  mirrorRight: "#f075c5",
  muted: UI_COLORS.textSecondary,
  grid: "rgba(142, 164, 200, 0.16)",
  text: UI_COLORS.textPrimary,
  lineGlow: "drop-shadow(0 0 10px rgba(83, 215, 255, 0.42))",
  axisLine: "rgba(234, 242, 255, 0.28)",
  surfaceStroke: "#050816",
  mapInactiveFill: "rgba(142, 164, 200, 0.08)",
  mapInactiveStroke: "rgba(158, 177, 214, 0.24)",
  mapActiveStroke: "rgba(236, 243, 255, 0.4)",
  mapFocus: ACCENT_COLORS.violet,
  fallbackSeries: ACCENT_COLORS.cyan,
  fallbackText: DATA_COLORS.muted,
  fallbackTile: ACCENT_COLORS.violet,
};

export const JURISDICTION_COLORS = {
  ACT: DATA_COLORS.muted,
  NSW: DATA_COLORS.blue,
  NT: DATA_COLORS.cyan,
  QLD: DATA_COLORS.orange,
  SA: DATA_COLORS.magenta,
  TAS: DATA_COLORS.gold,
  VIC: DATA_COLORS.violet,
  WA: DATA_COLORS.teal,
};

export const DRUG_COLORS = {
  AMPHETAMINE: "#67CBE3",
  CANNABIS: DATA_COLORS.blue,
  COCAINE: "#9A73F6",
  ECSTASY: DATA_COLORS.magenta,
  METHYLAMPHETAMINE: "#76CFA8",
  OTHER: "#76CFA8",
};


export const MAP_CHOROPLETH_RANGE = [
  "#312251",
  "#3A2A68",
  "#5A47A3",
  "#8576EA",
  "#C7C0FF",
];



export const HEATMAP_COLORS = [
  "#0D1735",
  "#1E3366",
  "#355FA8",
  "#4E8EE6",
  "#73D2FF",
  DATA_COLORS.magenta,
];

export const DONUT_COLORS = [
  DATA_COLORS.cyan,
  DATA_COLORS.blue,
  "#8D6BFF",
  DATA_COLORS.magenta,
  DATA_COLORS.teal,
  "#F2B85B",
];

export const METHOD_COLORS = [
  "#355FA8",
  DATA_COLORS.blue,
  DATA_COLORS.teal,
  DATA_COLORS.magenta,
];
