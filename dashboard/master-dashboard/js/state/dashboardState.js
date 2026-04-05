// File: master-dashboard/js/state/dashboardState.js
import { DETAIL_YEARS, JURISDICTIONS } from "../../../shared/js/utils/constants.js";

export const state = {
  testType: "drug",
  selectedJurisdictions: new Set(JURISDICTIONS),
  focusedJurisdictions: new Set(),
  yearMode: "range",
  exactYear: null,
  startYear: null,
  endYear: null,
  detailYear: 2024,
  drugTypeYear: 2024,
  trendMetric: "tests",
  lineMetric: "count",
};

export function initializeState(years) {
  applyYearDefaults(years);
}

export function resetState(years) {
  state.testType = "drug";
  state.selectedJurisdictions = new Set(JURISDICTIONS);
  state.focusedJurisdictions = new Set();
  state.yearMode = "range";
  state.trendMetric = "tests";
  state.lineMetric = "count";
  applyYearDefaults(years);
}

function applyYearDefaults(years) {
  const minYear = d3.min(years);
  const maxYear = d3.max(years);
  const latestDetailYear =
    [...DETAIL_YEARS].reverse().find((year) => years.includes(year)) ?? maxYear;

  state.exactYear = maxYear;
  state.startYear = minYear;
  state.endYear = maxYear;
  state.detailYear = latestDetailYear;
  state.drugTypeYear = latestDetailYear;
}
