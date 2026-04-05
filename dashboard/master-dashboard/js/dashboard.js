// File: master-dashboard/js/dashboard.js
import {
  DETAIL_YEARS,
  JURISDICTIONS,
  LINE_METRICS,
  TEST_TYPES,
  TREND_BAR_METRICS,
  YEAR_MODES,
} from "../../shared/js/utils/constants.js";
import {
  DASHBOARD_LOADING_FLOW_SOURCES,
  finalizeDashboardLoadingFlow,
  readDashboardLoadingFlow,
  startDashboardLoadingFlow,
} from "../../shared/js/utils/dashboardLoadingFlow.js";
import { loadRawData } from "../../shared/js/data/dataloader.js";
import {
  buildAgeDistribution,
  buildInsight,
  buildJurisdictionLineSeries,
  buildLocationDistribution,
  buildMapData,
  buildMatrixData,
  buildMethodSeries,
  buildMirrorSeries,
  buildModel,
  buildSelectionMetrics,
  buildTreemapData,
  buildTrendSeries,
  getFocusedJurisdictionSummary,
  getSelectedJurisdictionSummary,
  getSelectedYearContext,
} from "../../shared/js/data/dataprocessor.js";
import { initializeState, resetState, state } from "./state/dashboardState.js";
import { renderBarLineChart } from "./charts/barLineChart.js";
import { renderGeoMap } from "./charts/geoMap.js";
import { renderHeatmap } from "./charts/heatmap.js";
import { renderDonutChart } from "./charts/donutchart.js";
import { renderSideBySideBarChart } from "./charts/sidebysidebar.js";
import { renderTreemapChart } from "./charts/treemap.js";
import { renderMethodAreaChart } from "./charts/stackedbar.js";
import { renderMultiLineChart } from "./charts/multiLineChart.js";
import { renderKpiCards } from "./charts/kpiCards.js";
import { renderInsightCard } from "./charts/insightCard.js";
import {
  expandChartCard,
  initializeDashboardInteractions,
  syncExpandableCards,
  syncInteractionState,
} from "./interactions/dashboardInteractions.js";

let model = null;
let resizeTimer = null;
let isJurisdictionPanelOpen = false;
let guidedChartResetTimer = null;
let dashboardScrollObserver = null;

const GUIDED_CHART_CLASS = "chart-card-guided";
const GUIDED_CHART_RESET_MS = 2600;
const DASHBOARD_MOTION_SELECTOR =
  ".topbar, .filter-bar, .dashboard-section .section-heading, .chart-card";
const DASHBOARD_MOTION_ITEM_CLASS = "dashboard-motion-item";
const DASHBOARD_MOTION_VISIBLE_CLASS = "is-visible";
const DASHBOARD_MOTION_SOFTENED_CLASS = "is-softened";
const DASHBOARD_STAGGER_DELAY_MS = 70;
const DASHBOARD_REVEAL_THRESHOLD = 0;
const DASHBOARD_REVEAL_ROOT_MARGIN = "0px 0px -18% 0px";

const dashboardLoadingFlow = readDashboardLoadingFlow({
  acceptedSources: [
    DASHBOARD_LOADING_FLOW_SOURCES.FAQ_LINK,
    DASHBOARD_LOADING_FLOW_SOURCES.AUDIENCE_MASTER_LINK,
  ],
  shouldActivate: (flow) =>
    flow?.source === DASHBOARD_LOADING_FLOW_SOURCES.AUDIENCE_MASTER_LINK ||
    hasDashboardBootstrapState(),
});

startDashboardLoadingFlow(dashboardLoadingFlow, {
  text: "Opening chart view...",
});

init();

async function init() {
  try {
    const rawData = await loadRawData();
    model = buildModel(rawData);
    initializeState(model.years);
    applyDashboardPresetFromUrl(model.years);
    initializeDashboardInteractions({
      onFocusChange: (focusedJurisdictions) => {
        state.focusedJurisdictions = new Set(focusedJurisdictions);
        renderControls();
        renderDashboard();
      },
      onLayoutChange: (card) => renderDashboardCard(card),
    });

    bindStaticEvents();
    renderControls();
    renderDashboard();
    initDashboardScrollMotion();
    await bootstrapDashboardFromUrl();
    await waitForAnimationFrames(1);

    window.addEventListener("resize", onResize);
    document.addEventListener("click", handleClickOutside);
  } finally {
    finalizeDashboardLoadingFlow(dashboardLoadingFlow);
  }
}

function bindStaticEvents() {
  d3.select("#reset-filters").on("click", () => {
    resetState(model.years);
    closeJurisdictionPanel();
    renderControls();
    renderDashboard();
  });

  d3.select("#select-all-jurisdictions").on("click", () => {
    state.selectedJurisdictions = new Set(JURISDICTIONS);
    syncFocusedJurisdictions();
    renderControls();
    renderDashboard();
  });

  d3.select("#clear-jurisdictions").on("click", () => {
    state.selectedJurisdictions.clear();
    syncFocusedJurisdictions();
    renderControls();
    renderDashboard();
  });

  d3.select("#jurisdiction-trigger").on("click", (event) => {
    event.stopPropagation();
    isJurisdictionPanelOpen ? closeJurisdictionPanel() : openJurisdictionPanel();
  });
}

function renderControls() {
  renderTestTypeTabs();
  renderYearControls();
  renderJurisdictionDropdown();
  renderMiniTabs(
    "[data-trend-metric-tabs='trend']",
    TREND_BAR_METRICS,
    state.trendMetric,
    { semanticGroup: "trend-metric" },
    (key) => {
      if (key === state.trendMetric) {
        return;
      }

      state.trendMetric = key;
      renderControls();
      renderTrendSection();
      syncDashboardUi();
    }
  );
  renderMiniTabs(
    "[data-year-tabs='detail']",
    DETAIL_YEARS.map((year) => ({ key: String(year), label: String(year) })),
    String(state.detailYear),
    { semanticGroup: "year" },
    (key) => {
      if (+key === state.detailYear) {
        return;
      }

      state.detailYear = +key;
      renderControls();
      renderDetailSection();
      syncDashboardUi();
    }
  );
  renderMiniTabs(
    "[data-year-tabs='drugType']",
    DETAIL_YEARS.map((year) => ({ key: String(year), label: String(year) })),
    String(state.drugTypeYear),
    { semanticGroup: "year" },
    (key) => {
      if (+key === state.drugTypeYear) {
        return;
      }

      state.drugTypeYear = +key;
      renderControls();
      renderDrugTypeSection();
      syncDashboardUi();
    }
  );
  renderMiniTabs(
    "[data-line-metric-tabs='line']",
    LINE_METRICS,
    state.lineMetric,
    { semanticGroup: "line-metric" },
    (key) => {
      if (key === state.lineMetric) {
        return;
      }

      state.lineMetric = key;
      renderControls();
      renderJurisdictionLineSection();
      syncDashboardUi();
    }
  );

  d3.select("#filter-summary").text(
    `${getSelectedYearContext(model, state).summaryLabel} • ${getSelectedJurisdictionSummary(
      state
    )} • ${getFocusedJurisdictionSummary(state)}`
  );
}

function renderTestTypeTabs() {
  d3.select("#test-type-tabs")
    .selectAll("button")
    .data(TEST_TYPES)
    .join("button")
    .attr("class", (d) => (d.key === state.testType ? "tab-button active" : "tab-button"))
    .attr("data-test-type", (d) => d.key)
    .text((d) => d.label)
    .on("click", (_, d) => {
      if (d.key === state.testType) {
        return;
      }

      state.testType = d.key;
      state.focusedJurisdictions.clear();
      renderControls();
      renderDashboard();
    });
}

function renderYearControls() {
  renderSelect("#year-mode-select", YEAR_MODES, state.yearMode, (d) => d.label, (value) => {
    state.yearMode = value;
    renderControls();
    renderDashboard();
  });
  renderSelect("#exact-year-select", model.years, state.exactYear, (d) => d, (value) => {
    state.exactYear = +value;
    renderControls();
    renderDashboard();
  });
  renderSelect("#start-year-select", model.years, state.startYear, (d) => d, (value) => {
    state.startYear = +value;
    if (state.startYear > state.endYear) {
      state.endYear = state.startYear;
    }
    renderControls();
    renderDashboard();
  });
  renderSelect("#end-year-select", model.years, state.endYear, (d) => d, (value) => {
    state.endYear = +value;
    if (state.endYear < state.startYear) {
      state.startYear = state.endYear;
    }
    renderControls();
    renderDashboard();
  });

  d3.select("#exact-year-field").classed("hidden-field", state.yearMode !== "exact");
  d3.select("#start-year-field").classed("hidden-field", state.yearMode !== "range");
  d3.select("#end-year-field").classed("hidden-field", state.yearMode !== "range");
}

function renderSelect(selector, options, value, labelAccessor, onChange) {
  d3.select(selector)
    .selectAll("option")
    .data(options)
    .join("option")
    .attr("value", (d) => (typeof d === "object" ? d.key : d))
    .text((d) => labelAccessor(d));

  d3.select(selector)
    .property("value", value)
    .on("change", (event) => onChange(event.target.value));
}

function renderJurisdictionDropdown() {
  d3.select("#jurisdiction-trigger")
    .text(getSelectedJurisdictionSummary(state))
    .attr("aria-expanded", String(isJurisdictionPanelOpen))
    .classed("is-open", isJurisdictionPanelOpen);

  d3.select("#jurisdiction-panel").attr("hidden", isJurisdictionPanelOpen ? null : true);

  const rows = d3
    .select("#jurisdiction-filters")
    .selectAll("label")
    .data(JURISDICTIONS)
    .join("label")
    .attr("class", (d) =>
      state.selectedJurisdictions.has(d) ? "dropdown-option active" : "dropdown-option"
    );

  rows.each(function (jurisdiction) {
    const label = d3.select(this);
    label.selectAll("*").remove();
    label
      .append("input")
      .attr("type", "checkbox")
      .property("checked", state.selectedJurisdictions.has(jurisdiction))
      .on("change", (event) => {
        if (event.target.checked) {
          state.selectedJurisdictions.add(jurisdiction);
        } else {
          state.selectedJurisdictions.delete(jurisdiction);
        }
        syncFocusedJurisdictions();
        renderControls();
        renderDashboard();
      });
    label.append("span").text(jurisdiction);
  });
}

function renderMiniTabs(selector, items, activeKey, optionsOrOnClick, maybeOnClick) {
  const options =
    typeof optionsOrOnClick === "function" ? {} : optionsOrOnClick || {};
  const onClick =
    typeof optionsOrOnClick === "function" ? optionsOrOnClick : maybeOnClick;

  const semanticGroup = options.semanticGroup || "default";

  d3.selectAll(selector)
    .selectAll("button")
    .data(items)
    .join("button")
    .attr("class", (d) => {
      const baseClass = "mini-tab-button";
      const stateClass = d.key === activeKey ? " active" : "";
      const groupClass = ` mini-tab-button--${semanticGroup}`;
      const toneClass = ` mini-tab-button--${getMiniTabTone(semanticGroup, d.key)}`;
      return `${baseClass}${groupClass}${toneClass}${stateClass}`;
    })
    .attr("data-toggle-group", semanticGroup)
    .attr("data-toggle-tone", (d) => getMiniTabTone(semanticGroup, d.key))
    .text((d) => d.label)
    .on("click", (_, d) => {
      if (d.key === activeKey) {
        return;
      }

      onClick(d.key);
    });
}

function getMiniTabTone(semanticGroup, key) {
  if (semanticGroup === "year") {
    return "year";
  }

  if (semanticGroup === "trend-metric") {
    return key === "positive" ? "positive" : "count";
  }

  if (semanticGroup === "line-metric") {
    return key === "rate" ? "positive" : "count";
  }

  return "count";
}

function renderDashboard() {
  d3.selectAll(".drug-only").classed("section-hidden", state.testType !== "drug");

  renderTrendSection();
  renderKpiSection();
  renderInsightSection();
  renderComparisonSection();
  renderJurisdictionLineSection();
  renderMapSection();
  renderDetailSection();
  renderDrugTypeSection();
  renderDetectionMethodSection();
  syncDashboardUi();
}

function renderDashboardCard(card) {
  if (!card) {
    renderDashboard();
    return;
  }

  if (card.querySelector("#trend-chart")) {
    renderTrendSection();
  }

  if (card.querySelector("#kpi-grid")) {
    renderKpiSection();
  }

  if (card.querySelector("#insight-panel")) {
    renderInsightSection();
  }

  if (card.querySelector("#rate-bar")) {
    renderComparisonSection();
  }

  if (card.querySelector("#jurisdiction-lines")) {
    renderJurisdictionLineSection();
  }

  if (card.querySelector("#geo-map")) {
    renderMapSection();
  }

  if (card.querySelector("#heatmap")) {
    renderDetailSection();
  }

  if (card.querySelector("#treemap")) {
    renderDrugTypeSection();
  }

  if (card.querySelector("#method-area")) {
    renderDetectionMethodSection();
  }

  syncDashboardUi();
}

function renderTrendSection() {
  renderBarLineChart("#trend-chart", buildTrendSeries(model, state), {
    barMetric: state.trendMetric,
    emptyMessage: "Select a year and at least one jurisdiction to populate the yearly trend.",
  });
}

function renderKpiSection() {
  renderKpiCards("#kpi-grid", buildSelectionMetrics(model, state), {
    emptyMessage: "Select at least one jurisdiction to populate KPI values.",
  });
}

function renderInsightSection() {
  const yearContext = getSelectedYearContext(model, state);

  renderInsightCard("#insight-panel", buildInsight(model, state), {
    yearSummary: yearContext.summaryLabel,
    emptyMessage:
      "Select at least one jurisdiction to generate a dashboard insight.",
  });
}

function renderComparisonSection() {
  renderSideBySideBarChart("#rate-bar", buildMirrorSeries(model, state), {
    maxDomain: state.testType === "drug" ? 120 : null,
    emptyMessage: "Select at least one jurisdiction to compare 2023 and 2024 rates.",
  });
}

function renderJurisdictionLineSection() {
  renderMultiLineChart("#jurisdiction-lines", buildJurisdictionLineSeries(model, state), {
    metric: state.lineMetric,
    emptyMessage:
      "Pick a year selection and at least one jurisdiction to show the line chart.",
  });
}

function renderMapSection() {
  const mapData = buildMapData(model, state);
  d3.select("#map-filter-label").text(
    state.focusedJurisdictions.size
      ? getFocusedJurisdictionSummary(state)
      : `${mapData.summaryLabel} • Click a jurisdiction to focus charts`
  );
  renderGeoMap("#geo-map", model.geoJson, mapData, {
    emptyMessage: "Use the filters above to populate the jurisdiction map.",
  });
}

function renderDetailSection() {
  renderDonutChart("#age-donut", buildAgeDistribution(model, state), {
    centerLabel: "Age mix",
    emptyMessage: "No detailed records for the current filter.",
  });

  renderDonutChart("#location-donut", buildLocationDistribution(model, state), {
    centerLabel: "Location mix",
    emptyMessage: "No detailed records for the current filter.",
  });

  renderHeatmap("#heatmap", buildMatrixData(model, state), {
    year: state.detailYear,
    emptyMessage:
      "No detailed positive-test records are available for the selected jurisdiction filter.",
  });
}

function renderDrugTypeSection() {
  if (state.testType !== "drug") {
    return;
  }

  renderTreemapChart("#treemap", buildTreemapData(model, state), {
    year: state.drugTypeYear,
    emptyMessage:
      "No drug detection detail is available for this year and jurisdiction selection.",
  });
}

function renderDetectionMethodSection() {
  if (state.testType !== "drug") {
    return;
  }

  renderMethodAreaChart("#method-area", buildMethodSeries(model, state), {
    emptyMessage: "Detection method data is unavailable for 2020-2024.",
  });
}

function syncDashboardUi() {
  syncInteractionState(state);
  syncExpandableCards();
}

function openJurisdictionPanel() {
  isJurisdictionPanelOpen = true;
  renderControls();
}

function closeJurisdictionPanel() {
  isJurisdictionPanelOpen = false;
  renderControls();
}

function handleClickOutside(event) {
  const trigger = document.getElementById("jurisdiction-trigger");
  const panel = document.getElementById("jurisdiction-panel");
  if (!isJurisdictionPanelOpen) {
    return;
  }
  if (!trigger.contains(event.target) && !panel.contains(event.target)) {
    closeJurisdictionPanel();
  }
}

function onResize() {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (model) {
      renderDashboard();
    }
  }, 120);
}

function syncFocusedJurisdictions() {
  state.focusedJurisdictions = new Set(
    Array.from(state.focusedJurisdictions).filter((jurisdiction) =>
      state.selectedJurisdictions.has(jurisdiction)
    )
  );
}

function applyDashboardPresetFromUrl(years) {
  const params = new URLSearchParams(window.location.search);

  const testType = params.get("testType");
  if (TEST_TYPES.some((entry) => entry.key === testType)) {
    state.testType = testType;
  }

  const yearMode = params.get("yearMode");
  if (YEAR_MODES.some((entry) => entry.key === yearMode)) {
    state.yearMode = yearMode;
  }

  const trendMetric = params.get("trendMetric");
  if (TREND_BAR_METRICS.some((entry) => entry.key === trendMetric)) {
    state.trendMetric = trendMetric;
  }

  const lineMetric = params.get("lineMetric");
  if (LINE_METRICS.some((entry) => entry.key === lineMetric)) {
    state.lineMetric = lineMetric;
  }

  const exactYear = parseAllowedYear(params.get("exactYear"), years);
  if (exactYear !== null) {
    state.exactYear = exactYear;
  }

  const startYear = parseAllowedYear(params.get("startYear"), years);
  if (startYear !== null) {
    state.startYear = startYear;
  }

  const endYear = parseAllowedYear(params.get("endYear"), years);
  if (endYear !== null) {
    state.endYear = endYear;
  }

  if (state.startYear > state.endYear) {
    [state.startYear, state.endYear] = [state.endYear, state.startYear];
  }

  const detailYear = parseAllowedYear(params.get("detailYear"), DETAIL_YEARS);
  if (detailYear !== null) {
    state.detailYear = detailYear;
  }

  const drugTypeYear = parseAllowedYear(params.get("drugTypeYear"), DETAIL_YEARS);
  if (drugTypeYear !== null) {
    state.drugTypeYear = drugTypeYear;
  }

  const focusedJurisdiction = params.get("focusedJurisdiction");
  if (JURISDICTIONS.includes(focusedJurisdiction || "")) {
    state.focusedJurisdictions = new Set([focusedJurisdiction]);
  }
}

function parseAllowedYear(value, allowedYears) {
  if (!value) {
    return null;
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) {
    return null;
  }

  return allowedYears.includes(parsed) ? parsed : null;
}

async function bootstrapDashboardFromUrl() {
  const targetIds = getRequestedTargetIds();
  const hasBootstrapState = hasDashboardBootstrapState();

  if (!targetIds.length) {
    if (hasBootstrapState) {
      cleanupBootstrapUrl([]);
    }
    return;
  }

  await waitForAnimationFrames(2);
  await focusDashboardTargets(targetIds, shouldExpandTargetFromUrl());

  if (hasBootstrapState) {
    cleanupBootstrapUrl(targetIds);
  }
}

function shouldExpandTargetFromUrl() {
  const expand = new URLSearchParams(window.location.search).get("expand");
  return expand === "1" || expand === "true" || expand === "yes";
}

function getRequestedTargetIds() {
  const params = new URLSearchParams(window.location.search);
  const focusIds = (params.get("focus") || "")
    .split(",")
    .map(normalizeTargetId)
    .filter(Boolean);
  const hashId = normalizeTargetId(window.location.hash);

  return Array.from(new Set(hashId ? [...focusIds, hashId] : focusIds));
}

function normalizeTargetId(value) {
  if (!value) {
    return null;
  }

  const normalized = value.replace(/^#/, "").trim();
  return normalized || null;
}

async function focusDashboardTargets(targetIds, shouldExpand = false) {
  const targets = targetIds.map((id) => document.getElementById(id)).filter(Boolean);
  if (!targets.length) {
    return;
  }

  const cards = Array.from(
    new Set(targets.map((target) => target.closest(".chart-card")).filter(Boolean))
  );
  if (!cards.length) {
    return;
  }

  if (shouldExpand) {
    const primaryCard = cards[0];
    const settledLayout = waitForCardLayoutSettled(primaryCard);

    if (expandChartCard(primaryCard)) {
      await settledLayout;
      renderDashboardCard(primaryCard);
      return;
    }

    primaryCard.dispatchEvent(
      new CustomEvent("dashboard:layout-settled", {
        detail: { card: primaryCard },
      })
    );
    return;
  }

  window.clearTimeout(guidedChartResetTimer);
  document
    .querySelectorAll(`.${GUIDED_CHART_CLASS}`)
    .forEach((card) => card.classList.remove(GUIDED_CHART_CLASS));

  cards.forEach((card) => card.classList.add(GUIDED_CHART_CLASS));
  cards[0].scrollIntoView({ behavior: "smooth", block: "center" });

  guidedChartResetTimer = window.setTimeout(() => {
    cards.forEach((card) => card.classList.remove(GUIDED_CHART_CLASS));
  }, GUIDED_CHART_RESET_MS);
}

function hasDashboardBootstrapState() {
  const params = new URLSearchParams(window.location.search);
  return [
    "testType",
    "yearMode",
    "trendMetric",
    "lineMetric",
    "exactYear",
    "startYear",
    "endYear",
    "detailYear",
    "drugTypeYear",
    "focusedJurisdiction",
    "focus",
    "expand",
  ].some((key) => params.has(key));
}

function cleanupBootstrapUrl(targetIds) {
  const primaryHash = targetIds.length ? `#${targetIds[0]}` : "";
  const cleanUrl = `${window.location.pathname}${primaryHash}`;
  window.history.replaceState(window.history.state, "", cleanUrl);
}

function waitForAnimationFrames(count = 1) {
  return new Promise((resolve) => {
    const step = (remaining) => {
      if (remaining <= 0) {
        resolve();
        return;
      }

      window.requestAnimationFrame(() => step(remaining - 1));
    };

    step(count);
  });
}

function waitForCardLayoutSettled(card) {
  return new Promise((resolve) => {
    let isResolved = false;

    const finish = () => {
      if (isResolved) {
        return;
      }

      isResolved = true;
      card.removeEventListener("dashboard:layout-settled", handleSettled);
      resolve();
    };

    const handleSettled = (event) => {
      if (event.detail?.card === card) {
        finish();
      }
    };

    card.addEventListener("dashboard:layout-settled", handleSettled);
  });
}

function initDashboardScrollMotion() {
  if (dashboardScrollObserver) {
    dashboardScrollObserver.disconnect();
  }

  const motionItems = Array.from(document.querySelectorAll(DASHBOARD_MOTION_SELECTOR));
  if (!motionItems.length) {
    return;
  }

  motionItems.forEach((item, index) => {
    item.classList.add(DASHBOARD_MOTION_ITEM_CLASS);
    item.style.setProperty(
      "--dashboard-motion-delay",
      `${(index % 4) * DASHBOARD_STAGGER_DELAY_MS}ms`
    );
  });

  if (!window.IntersectionObserver) {
    motionItems.forEach((item) => item.classList.add(DASHBOARD_MOTION_VISIBLE_CLASS));
    return;
  }

  const revealedItems = new WeakSet();

  dashboardScrollObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          revealedItems.add(entry.target);
          entry.target.classList.add(DASHBOARD_MOTION_VISIBLE_CLASS);
          entry.target.classList.remove(DASHBOARD_MOTION_SOFTENED_CLASS);
          return;
        }

        if (revealedItems.has(entry.target)) {
          syncDashboardMotionExitState(entry.target, entry);
        }
      });
    },
    {
      threshold: DASHBOARD_REVEAL_THRESHOLD,
      rootMargin: DASHBOARD_REVEAL_ROOT_MARGIN,
    }
  );

  motionItems.forEach((item) => dashboardScrollObserver.observe(item));
}

function syncDashboardMotionExitState(target, entry) {
  if (isDashboardMotionTargetBelowViewport(entry)) {
    target.classList.add(DASHBOARD_MOTION_SOFTENED_CLASS);
    return;
  }

  target.classList.remove(DASHBOARD_MOTION_SOFTENED_CLASS);
}

function isDashboardMotionTargetBelowViewport(entry) {
  const viewportBottom = entry.rootBounds?.bottom ?? window.innerHeight;
  return entry.boundingClientRect.top >= viewportBottom;
}
