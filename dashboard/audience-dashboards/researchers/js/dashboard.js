// File: audience-dashboards/js/dashboard.js
import { loadRawData } from "../../../shared/js/data/dataloader.js";
import {
  AGE_ORDER,
  DRUG_KEYS,
  JURISDICTIONS,
  LOCATION_ORDER,
  METHOD_ORDER,
} from "../../../shared/js/utils/constants.js";
import {
  DASHBOARD_LOADING_FLOW_SOURCES,
  finalizeDashboardLoadingFlow,
  persistDashboardLoadingFlow,
  readDashboardLoadingFlow,
  shouldSkipDashboardLoadingHandoff,
  startDashboardLoadingFlow,
  waitForDashboardLoadingFrames,
} from "../../../shared/js/utils/dashboardLoadingFlow.js";

const APP_SELECTOR = "#audience-app";
const AUDIENCE_MASTER_LINK_SELECTOR =
  ".audience-link-button[href*='dashboard.html'], .audience-inline-link[href*='dashboard.html']";
const DEFAULT_YEAR = 2024;
const DEFAULT_COMPARE_YEAR = 2023;
const AUDIENCE_TOOLTIP_ID = "audience-dashboard-tooltip";
const AUDIENCE_MOTION_ITEM_CLASS = "audience-motion-item";
const AUDIENCE_MOTION_VISIBLE_CLASS = "is-visible";
const AUDIENCE_MOTION_SOFTENED_CLASS = "is-softened";
const AUDIENCE_MOTION_SELECTOR = [
  ".audience-hero",
  ".audience-priority-strip",
  ".audience-takeaway-strip",
  ".audience-stat-card",
  ".audience-panel-card",
].join(",");
const AUDIENCE_REVEAL_THRESHOLD = 0;
const AUDIENCE_REVEAL_ROOT_MARGIN = "0px 0px -10% 0px";
const AUDIENCE_STAGGER_DELAY_MS = 10;
const MAIN_DRUG_KEYS = DRUG_KEYS.filter((drug) => drug !== "OTHER");
const CHART_COLORS = {
  cyan: "#53d7ff",
  blue: "#5d84ff",
  violet: "#a16cff",
  teal: "#63d5c4",
  orange: "#f29a4a",
  gold: "#f2c14e",
  magenta: "#d65baa",
  muted: "#8ea4c8",
  grid: "rgba(154, 176, 214, 0.18)",
  axis: "rgba(240, 246, 255, 0.9)",
  surface: "rgba(24, 34, 68, 0.76)",
};

// Shared page state.
const uiState = {
  mediaDrugYear: DEFAULT_YEAR,
  citizenJurisdiction: "NSW",
  citizenValueMode: "simple",
  citizenLearnMore: new Set(),
  policyJurisdiction: "QLD",
  motionObserver: null,
};

// Role-level content map.
const ROLE_CONFIG = {
  policymakers: {
    label: "Government Policy Makers",
    kicker: "Policy Signals",
    description:
      "A chart-first policy dashboard for comparing enforcement scale, efficiency, and where the strongest year-on-year shifts are emerging.",
    priorities: [
      "Compare jurisdictions on scale and efficiency",
      "See how detections convert into enforcement action",
      "Spot changes that may justify intervention or budget shifts",
    ],
    buildStats: buildPolicyStats,
    buildPanels: buildPolicyPanels,
  },
  researchers: {
    label: "Researchers and Analysts",
    kicker: "Analytical Detail",
    description:
      "A compact analytical workspace focused on anomalies, hot spots, co-detection patterns, and structural outliers worth deeper follow-up.",
    priorities: [
      "Read the full time series, not just the latest year",
      "Interrogate age-location structure and co-detections",
      "Find jurisdiction outliers quickly",
    ],
    buildStats: buildResearchStats,
    buildPanels: buildResearchPanels,
  },
  media: {
    label: "Journalists and Media",
    kicker: "Story Angles",
    description:
      "A story-ready dashboard that leads with striking comparisons and keeps the visuals simple enough to screenshot, quote, and localise fast.",
    priorities: [
      "Start from the clearest story angle",
      "Use simple charts that read in seconds",
      "Localise the national picture for a chosen state",
    ],
    buildStats: buildMediaStats,
    buildPanels: buildMediaPanels,
  },
  citizens: {
    label: "General Public",
    kicker: "Public Summary",
    description:
      "A softer public-facing dashboard that explains scale, risk, and outcomes with plain visuals instead of technical chart reading.",
    priorities: [
      "Show the big picture first",
      "Keep comparisons informative, not judgmental",
      "Explain outcomes in everyday language",
    ],
    buildStats: buildCitizenStats,
    buildPanels: buildCitizenPanels,
  },
};

// Keep the home-to-dashboard loading handoff smooth.
const audienceLoadingFlow = readDashboardLoadingFlow({
  acceptedSources: [DASHBOARD_LOADING_FLOW_SOURCES.HOME_AUDIENCE_LINK],
});

startDashboardLoadingFlow(audienceLoadingFlow, {
  text: "Opening dashboard...",
});

initAudienceDashboard();

// Boot the audience page.
async function initAudienceDashboard() {
  const app = document.querySelector(APP_SELECTOR);
  const role = document.body.dataset.role;
  const config = ROLE_CONFIG[role];

  if (!app || !config) {
    return;
  }

  try {
    const rawData = await loadRawData("../../");
    const dataset = buildDataset(rawData);

    uiState.citizenJurisdiction = dataset.availableJurisdictions.includes(uiState.citizenJurisdiction)
      ? uiState.citizenJurisdiction
      : dataset.availableJurisdictions[0] || "NSW";
    uiState.policyJurisdiction = dataset.availableJurisdictions.includes(uiState.policyJurisdiction)
      ? uiState.policyJurisdiction
      : getEnforcementIntensityRows(dataset, "breath")[0]?.label ||
        dataset.availableJurisdictions[0] ||
        "QLD";

    renderAudiencePage(app, role, config, dataset);
    bindAudienceEvents(app, role, config, dataset);
    await waitForDashboardLoadingFrames(1);
  } catch (error) {
    console.error(`Failed to load ${role} dashboard`, error);
    app.innerHTML = `
      <section class="audience-empty-state">
        <h1>Unable to load this audience dashboard.</h1>
        <p>Please return to the home page and try again.</p>
        ${renderBackHomeLink("../../index.html")}
      </section>
    `;
  } finally {
    finalizeDashboardLoadingFlow(audienceLoadingFlow);
  }
}

// Normalize CSV rows into one reusable model.
function buildDataset(rawData) {
  const tests = rawData.tests.map((row) => ({
    year: +row.YEAR,
    jurisdiction: row.JURISDICTION,
    type: String(row.METRIC).includes("drug") ? "drug" : "breath",
    count: +row.COUNT || 0,
  }));

  const positives = {
    breath: rawData.breathPositive.map((row) => normalizePositiveRow(row, "breath")),
    drug: rawData.drugPositive.map((row) => normalizePositiveRow(row, "drug")),
  };

  const testLookup = new Map();
  tests.forEach((row) => {
    testLookup.set(makeKey(row.type, row.year, row.jurisdiction), row.count);
  });

  const positiveGroups = {
    breath: d3.group(positives.breath, (row) => row.year, (row) => row.jurisdiction),
    drug: d3.group(positives.drug, (row) => row.year, (row) => row.jurisdiction),
  };

  const populationLookup = new Map(
    rawData.population.map((row) => [
      row.State,
      {
        2023: toNumber(row["Population(2023)"]),
        2024: toNumber(row["Population(2024)"]),
      },
    ])
  );

  return {
    years: Array.from(new Set(tests.map((row) => row.year))).sort(d3.ascending),
    tests,
    positiveGroups,
    testLookup,
    populationLookup,
    availableJurisdictions: JURISDICTIONS.filter((jurisdiction) => populationLookup.has(jurisdiction)),
    methodRows: rawData.drugDetectionMethod.map((row) => ({
      year: +row.YEAR,
      method: row.DETECTION_METHOD,
      count: +row["Sum(COUNT)"] || 0,
    })),
  };
}

// Standardize positive-test records.
function normalizePositiveRow(row, type) {
  const normalized = {
    type,
    year: +row.YEAR,
    jurisdiction: row.JURISDICTION,
    count: +row.COUNT || 0,
    location: row.LOCATION || "Unknown",
    ageGroup: row.AGE_GROUP || "Unknown",
    fines: +row.FINES || 0,
    arrests: +row.ARRESTS || 0,
    charges: +row.CHARGES || 0,
  };

  if (type === "drug") {
    normalized.drugFlags = Object.fromEntries(
      DRUG_KEYS.map((drug) => [drug, row[drug] === "Yes"])
    );
  }

  return normalized;
}

// Delegate page interactions from one root.
function bindAudienceEvents(app, role, config, dataset) {
  app.addEventListener("click", (event) => {
    const masterLink = event.target.closest(AUDIENCE_MASTER_LINK_SELECTOR);
    if (masterLink && !shouldSkipDashboardLoadingHandoff(event, masterLink)) {
      persistDashboardLoadingFlow(
        masterLink.href,
        DASHBOARD_LOADING_FLOW_SOURCES.AUDIENCE_MASTER_LINK
      );
    }

    const valueModeButton = event.target.closest("[data-citizen-value-mode]");
    if (valueModeButton) {
      uiState.citizenValueMode = valueModeButton.dataset.citizenValueMode;
      renderAudiencePage(app, role, config, dataset);
      return;
    }

    const learnMoreButton = event.target.closest("[data-citizen-learn-more]");
    if (learnMoreButton) {
      const panelId = learnMoreButton.dataset.citizenLearnMore;
      if (uiState.citizenLearnMore.has(panelId)) {
        uiState.citizenLearnMore.delete(panelId);
      } else {
        uiState.citizenLearnMore.add(panelId);
      }
      renderAudiencePage(app, role, config, dataset);
      return;
    }

    const yearButton = event.target.closest("[data-media-year]");
    if (yearButton) {
      uiState.mediaDrugYear = +yearButton.dataset.mediaYear;
      renderAudiencePage(app, role, config, dataset);
    }
  });

  app.addEventListener("change", (event) => {
    if (event.target.matches("[data-citizen-state-select]")) {
      uiState.citizenJurisdiction = event.target.value;
      renderAudiencePage(app, role, config, dataset);
      return;
    }

    if (event.target.matches("[data-policy-jurisdiction-select]")) {
      uiState.policyJurisdiction = event.target.value;
      renderAudiencePage(app, role, config, dataset);
    }
  });
}

// Render the whole page and then draw charts.
function renderAudiencePage(app, role, config, dataset) {
  hideAudienceTooltip();
  const stats = config.buildStats(dataset);
  const panels = config.buildPanels(dataset).map((panel, index) => ({
    ...panel,
    chartId: `${role}-chart-${index + 1}`,
  }));

  app.innerHTML = `
    <section class="audience-shell audience-shell--${role}">
      <header class="audience-hero glass-card">
        <div class="audience-hero-copy">
          ${renderBackHomeLink("../../index.html")}
          <p class="audience-eyebrow">${config.kicker}</p>
          <h1>${config.label}</h1>
          <p class="audience-hero-text">${config.description}</p>
        </div>
        <div class="audience-hero-actions">
          ${role === "citizens" ? renderCitizenValueModeToggle() : ""}
          <a
            class="audience-link-button audience-link-button--master"
            href="../../dashboard.html"
          >
            Open Master Dashboard
          </a>
        </div>
      </header>

      <section class="audience-stats-grid">
        ${stats.map(renderStatCard).join("")}
      </section>

      <section class="audience-panel-grid">
        ${panels.map(renderPanelCard).join("")}
      </section>
    </section>
  `;

  initAudienceScrollReveal(app);
  renderAudienceCharts(app, panels);
}

function initAudienceScrollReveal(app) {
  const motionItems = Array.from(app.querySelectorAll(AUDIENCE_MOTION_SELECTOR));
  if (!motionItems.length) {
    return;
  }

  if (uiState.motionObserver) {
    uiState.motionObserver.disconnect();
    uiState.motionObserver = null;
  }

  const revealedItems = new WeakSet();

  motionItems.forEach((item) => {
    item.classList.add(AUDIENCE_MOTION_ITEM_CLASS);
    item.style.removeProperty("--audience-motion-delay");
  });

  motionItems.forEach((item, index) => {
    if (item.matches(".audience-stat-card, .audience-panel-card")) {
      item.style.setProperty("--audience-motion-delay", `${index * AUDIENCE_STAGGER_DELAY_MS}ms`);
    }
  });

  if (!window.IntersectionObserver) {
    motionItems.forEach((item) => item.classList.add(AUDIENCE_MOTION_VISIBLE_CLASS));
    return;
  }

  uiState.motionObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          revealedItems.add(entry.target);
          entry.target.classList.add(AUDIENCE_MOTION_VISIBLE_CLASS);
          entry.target.classList.remove(AUDIENCE_MOTION_SOFTENED_CLASS);
          return;
        }

        if (revealedItems.has(entry.target)) {
          syncAudienceMotionExitState(entry.target, entry);
        }
      });
    },
    {
      threshold: AUDIENCE_REVEAL_THRESHOLD,
      rootMargin: AUDIENCE_REVEAL_ROOT_MARGIN,
    }
  );

  motionItems.forEach((item) => uiState.motionObserver.observe(item));
}

function syncAudienceMotionExitState(target, entry) {
  if (isAudienceMotionTargetBelowViewport(entry)) {
    target.classList.add(AUDIENCE_MOTION_SOFTENED_CLASS);
    return;
  }

  target.classList.remove(AUDIENCE_MOTION_SOFTENED_CLASS);
}

function isAudienceMotionTargetBelowViewport(entry) {
  const viewportBottom = entry.rootBounds?.bottom ?? window.innerHeight;
  return entry.boundingClientRect.top >= viewportBottom;
}

// Shared home link.
function renderBackHomeLink(href) {
  return `
    <a class="dashboard-home-link" href="${href}" aria-label="Back to home page">
      <svg
        class="dashboard-home-link-icon"
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M10.4 5.2 4.2 11.4a.85.85 0 0 0 0 1.2l6.2 6.2 1.2-1.2-4.75-4.75H20v-1.7H6.85l4.75-4.75-1.2-1.2Z"
          fill="currentColor"
        />
      </svg>
      <span>Back to Home</span>
    </a>
  `;
}

// Compact stat cards.
function renderStatCard(stat) {
  return `
    <article class="audience-stat-card glass-card">
      <p class="audience-section-kicker">${stat.kicker}</p>
      <h2>${stat.value}</h2>
      <p class="audience-stat-title">${stat.title}</p>
      <p class="audience-stat-copy">${stat.copy}</p>
    </article>
  `;
}

function renderCitizenValueModeToggle() {
  return `
    <div class="audience-value-mode">
      <span class="audience-value-mode-label">Display</span>
      <div class="audience-mini-toggle">
        ${["simple", "exact"]
          .map(
            (mode) => `
              <button
                class="audience-toggle-button audience-toggle-button--display ${
                  uiState.citizenValueMode === mode ? "is-active" : ""
                }"
                type="button"
                data-citizen-value-mode="${mode}"
              >
                ${mode === "simple" ? "Simple" : "Exact"}
              </button>
            `
          )
          .join("")}
      </div>
    </div>
  `;
}

// Chart-first panel shell.
function renderPanelCard(panel) {
  const isExpanded = panel.learnMore && uiState.citizenLearnMore.has(panel.id);
  return `
    <article class="audience-panel-card glass-card ${panel.panelClassName || ""}">
      <div class="audience-panel-header">
        <div>
          <p class="audience-section-kicker">${panel.kicker}</p>
          <h2>${panel.title}</h2>
        </div>
        ${panel.controls || ""}
      </div>
      <p class="audience-panel-copy">${panel.copy}</p>
      <div
        class="audience-chart-frame"
        style="--audience-chart-height: ${panel.chart.height || 280}px"
        data-chart-id="${panel.chartId}"
      ></div>
      ${
        panel.summary
          ? `
            <div class="audience-panel-annotation">
              <span class="audience-panel-annotation-label">${panel.summaryLabel || "Key takeaway"}</span>
              <p class="audience-panel-summary">${panel.summary}</p>
            </div>
          `
          : ""
      }
      ${
        panel.learnMore
          ? `
            <button
              class="audience-learn-more-button"
              type="button"
              data-citizen-learn-more="${panel.id}"
              aria-expanded="${isExpanded ? "true" : "false"}"
            >
              ${isExpanded ? "Show less" : "Learn more"}
            </button>
            <div class="audience-learn-more-copy ${isExpanded ? "is-expanded" : ""}">
              <p>${panel.learnMore}</p>
            </div>
          `
          : ""
      }
      ${
        panel.highlights?.length
          ? `<div class="audience-highlight-row">${panel.highlights
              .map((highlight) => `<span class="audience-highlight-chip">${highlight}</span>`)
              .join("")}</div>`
          : ""
      }
      ${
        panel.actions?.length
          ? `<div class="audience-panel-actions">${panel.actions
              .map(
                (action) =>
                  `<a class="audience-inline-link audience-inline-link--master" href="${action.href}">${action.label}</a>`
              )
              .join("")}</div>`
          : ""
      }
    </article>
  `;
}

// Draw every chart after the HTML exists.
function renderAudienceCharts(app, panels) {
  panels.forEach((panel) => {
    const container = app.querySelector(`[data-chart-id="${panel.chartId}"]`);
    if (!container || !panel.chart) {
      return;
    }

    switch (panel.chart.type) {
      case "combo-bar-line":
        renderComboBarLineChart(
          container,
          panel.chart.data,
          panel.chart.tooltipFormatter
        );
        break;
      case "stacked-horizontal":
        renderStackedHorizontalChart(
          container,
          panel.chart.data,
          panel.chart.tooltipFormatter
        );
        break;
      case "dumbbell":
        renderDumbbellChart(
          container,
          panel.chart.data,
          panel.chart.tooltipFormatter
        );
        break;
      case "change-bars":
        renderChangeBarChart(
          container,
          panel.chart.data,
          panel.chart.valueFormatter,
          panel.chart.tooltipFormatter
        );
        break;
      case "indexed-lines":
        renderIndexedLineChart(container, panel.chart.data, panel.chart.tooltipFormatter);
        break;
      case "heatmap":
        renderAudienceHeatmap(container, panel.chart.data, panel.chart.tooltipFormatter);
        break;
      case "bubble-matrix":
        renderBubbleMatrix(container, panel.chart.data, panel.chart.tooltipFormatter);
        break;
      case "scatter":
        renderScatterChart(container, panel.chart.data, panel.chart.tooltipFormatter);
        break;
      case "horizontal-bars":
        renderHorizontalBarChart(
          container,
          panel.chart.data,
          panel.chart.valueFormatter,
          panel.chart.highlightAccessor,
          panel.chart.tooltipFormatter
        );
        break;
      case "donut":
        renderDonutChart(
          container,
          panel.chart.data,
          panel.chart.centerLabel,
          panel.chart.tooltipFormatter
        );
        break;
      case "waffle-rows":
        renderWaffleRows(container, panel.chart.data, panel.chart.tooltipFormatter);
        break;
      case "outcome-flow":
        renderOutcomeFlowChart(container, panel.chart.data, panel.chart.tooltipFormatter);
        break;
      default:
        container.innerHTML = "<p class='audience-chart-empty'>Chart unavailable.</p>";
    }
  });
}

// Policy dashboard content.
function buildPolicyStats(dataset) {
  const catchRows = getEnforcementIntensityRows(dataset, "breath");
  const perCapitaRows = getPerCapitaShiftRows(dataset, "drug");
  const growthRows = getDrugGrowthRows(dataset);
  const stageThreeShare = getMethodShare(dataset, DEFAULT_YEAR, "Laboratory or Toxicology (Stage 3)");

  return [
    {
      kicker: "Highest Catch Rate",
      value: formatPercent(catchRows[0]?.catchRate || 0),
      title: catchRows[0] ? `${catchRows[0].label} leads breath efficiency` : "No signal available",
      copy: "Efficiency matters more than raw test volume when comparing jurisdictions.",
    },
    {
      kicker: "Largest Rate Shift",
      value: formatSignedNumber(perCapitaRows[0]?.delta || 0, 1),
      title: perCapitaRows[0]
        ? `${perCapitaRows[0].label} changed most per 10k residents`
        : "No shift available",
      copy: "This isolates where the year-on-year burden moved fastest.",
    },
    {
      kicker: "Fastest Drug Growth",
      value: growthRows[0]?.growthLabel || "0%",
      title: growthRows[0] ? `${growthRows[0].label} moved the most` : "No growth available",
      copy: "A fast mover can signal a policy or enforcement change before totals dominate.",
    },
    {
      kicker: "Detection Maturity",
      value: formatPercent(stageThreeShare),
      title: "Stage 3 share of 2024 detections",
      copy: "A larger laboratory share points to a more mature, more expensive pipeline.",
    },
  ];
}

function buildPolicyPanels(dataset) {
  const selectedJurisdiction = uiState.policyJurisdiction;
  const intensityRows = getEnforcementIntensityRows(dataset, "breath").map((row, index) => ({
    ...row,
    isSelected: row.label === selectedJurisdiction,
    isSignal: index === 0,
  }));
  const outcomeRows = getOutcomeMixRows(dataset, "breath").map((row) => ({
    ...row,
    isSelected: row.label === selectedJurisdiction,
  }));
  const shiftRows = getPerCapitaShiftRows(dataset, "breath").map((row, index) => ({
    ...row,
    isSelected: row.label === selectedJurisdiction,
    isSignal: index === 0,
  }));
  const growthRows = getDrugGrowthRows(dataset).map((row, index) => ({
    ...row,
    isSignal: index === 0,
  }));
  const jurisdictionSelect = renderStateSelect(dataset.availableJurisdictions, selectedJurisdiction, {
    label: "Jurisdiction focus",
    dataAttribute: "data-policy-jurisdiction-select",
  });

  return [
    {
      kicker: "Efficiency Panel",
      title: "Testing scale vs catch rate by jurisdiction",
      copy: "Bars show 2024 breath-test volume while the line shows how often those tests returned a positive result.",
      controls: jurisdictionSelect,
      summaryLabel: "Decision signal",
      summary: getPolicyEfficiencySummary(intensityRows, selectedJurisdiction),
      chart: {
        type: "combo-bar-line",
        height: 320,
        data: intensityRows,
        tooltipFormatter: (row, series) => getPolicyEfficiencyTooltip(row, series),
      },
      highlights: [
        `${intensityRows[0].label} has the highest catch rate`,
        `${intensityRows[0].tests > intensityRows[intensityRows.length - 1].tests ? "Scale and efficiency diverge across jurisdictions" : "Testing volume stays relatively even"}`,
      ],
      actions: [
        {
          label: `Open ${selectedJurisdiction} in jurisdiction comparison`,
          href: buildMasterDashboardHref({
            testType: "breath",
            focus: "rate-bar",
            expand: 1,
            focusedJurisdiction: selectedJurisdiction,
            hash: "rate-bar",
          }),
        },
      ],
    },
    {
      kicker: "Outcome Breakdown",
      title: "How positive breath detections convert into action",
      copy: "Each bar shows the internal mix of fines, arrests, and charges for one jurisdiction in 2024.",
      summaryLabel: "Decision signal",
      summary: getPolicyOutcomeSummary(outcomeRows, selectedJurisdiction),
      chart: {
        type: "stacked-horizontal",
        height: 320,
        data: outcomeRows,
        tooltipFormatter: (segment) => getPolicyOutcomeTooltip(segment),
      },
      highlights: [
        "Look for jurisdictions with large detection volume but weaker enforcement follow-through",
      ],
      actions: [
        {
          label: `Open ${selectedJurisdiction} in the main breath dashboard`,
          href: buildMasterDashboardHref({
            testType: "breath",
            focus: "trend-chart",
            expand: 1,
            focusedJurisdiction: selectedJurisdiction,
            hash: "trend-chart",
          }),
        },
      ],
    },
    {
      kicker: "Per-Capita Shift",
      title: "2023 to 2024 burden change per 10,000 residents",
      copy: "The connector shows the direction and magnitude of change, not just the latest absolute rate.",
      summaryLabel: "Decision signal",
      summary: getPolicyShiftSummary(shiftRows, selectedJurisdiction),
      chart: {
        type: "dumbbell",
        height: 320,
        data: shiftRows,
        tooltipFormatter: (row) => getPolicyShiftTooltip(row),
      },
      highlights: [
        `${shiftRows[0].label} records the largest swing`,
      ],
      actions: [
        {
          label: `Open ${selectedJurisdiction} in the per-capita rate chart`,
          href: buildMasterDashboardHref({
            testType: "breath",
            focus: "rate-bar",
            expand: 1,
            focusedJurisdiction: selectedJurisdiction,
            hash: "rate-bar",
          }),
        },
      ],
    },
    {
      kicker: "Drug Growth",
      title: "Drug types with the sharpest year-on-year change",
      copy: "This compresses the growth story into one fast chart, making emerging signals easier to compare than a treemap alone.",
      summaryLabel: "Decision signal",
      summary: getPolicyDrugGrowthSummary(growthRows),
      chart: {
        type: "change-bars",
        height: 300,
        data: growthRows,
        valueFormatter: (value) => formatSignedPercent(value / 100),
        tooltipFormatter: (row) => getPolicyDrugGrowthTooltip(row),
      },
      highlights: [
        `${growthRows[0].label} has the strongest momentum`,
      ],
      actions: [
        {
          label: "Open drug-type chart",
          href: buildMasterDashboardHref({
            testType: "drug",
            focus: "treemap",
            expand: 1,
            hash: "treemap",
          }),
        },
      ],
    },
  ];
}

// Research dashboard content.
function buildResearchStats(dataset) {
  const indexedRows = getIndexedTrendRows(dataset, "drug");
  const latestIndexedRow = indexedRows[indexedRows.length - 1];
  const hotspotRows = getHeatmapRows(dataset, "drug");
  const pairRows = getDrugPairMatrixRows(dataset);
  const divergenceRows = getDivergenceRows(dataset);

  return [
    {
      kicker: "Recovery Gap",
      value: `${formatSignedPercent(((latestIndexedRow?.testsIndex || 100) / 100) - 1)}`,
      title: "Drug-testing volume versus the 2008 baseline",
      copy: "A quick way to see whether the system has fully returned to its earlier scale.",
    },
    {
      kicker: "Strongest Hotspot",
      value: hotspotRows[0]?.ageGroup || "Unknown",
      title: hotspotRows[0]
        ? `${hotspotRows[0].locationShort} is the most intense cell`
        : "No hotspot available",
      copy: "This identifies the highest detailed age-location combination in 2024.",
    },
    {
      kicker: "Top Pair",
      value: pairRows[0]?.shortLabel || "No pair",
      title: pairRows[0] ? `${formatNumber(pairRows[0].value)} linked detections` : "No pair available",
      copy: "Co-detection strength is often more interesting than the single-drug totals alone.",
    },
    {
      kicker: "Outlier",
      value: divergenceRows[0]?.label || "No outlier",
      title: divergenceRows[0]
        ? `${formatNumber(divergenceRows[0].positiveBurdenPer10k, 1)} positive cases per 10k in 2024`
        : "No divergence available",
      copy: "This is the jurisdiction furthest toward the high-testing, high-burden corner.",
    },
  ];
}

function buildResearchPanels(dataset) {
  const indexedRows = getIndexedTrendRows(dataset, "drug");
  const indexedSignalYear = [...indexedRows].sort(
    (a, b) => d3.descending(Math.abs(a.testsIndex - a.positivesIndex), Math.abs(b.testsIndex - b.positivesIndex))
  )[0]?.year;
  const indexedRowsWithSignal = indexedRows.map((row) => ({
    ...row,
    isSignal: row.year === indexedSignalYear,
  }));
  const heatmapRows = getHeatmapRows(dataset, "drug").map((row, index) => ({
    ...row,
    isSignal: index === 0,
  }));
  const pairRows = getDrugPairMatrixRows(dataset).map((row, index) => ({
    ...row,
    isSignal: index === 0,
  }));

  return [
    {
      kicker: "Temporal Explorer",
      title: "Indexed national drug-testing trend, 2008 to 2024",
      copy: "Both lines use the same index base so recovery shape and divergence stay readable even when raw scales differ.",
      summaryLabel: "Analytical signal",
      summary: getResearchTrendSummary(indexedRowsWithSignal),
      chart: {
        type: "indexed-lines",
        height: 347,
        data: indexedRowsWithSignal,
        tooltipFormatter: (row) => getResearchIndexedTooltip(row),
      },
      actions: [
        {
          label: "Open full temporal chart",
          href: "../../dashboard.html?testType=drug&focus=trend-chart&expand=1#trend-chart",
        },
      ],
    },
    {
      kicker: "Age x Location",
      title: "2024 positive detections across age and remoteness",
      copy: "The heatmap surfaces structural hotspots faster than a list, especially when age and geography interact unevenly.",
      summaryLabel: "Analytical signal",
      summary: getResearchHotspotSummary(heatmapRows),
      chart: {
        type: "heatmap",
        height: 340,
        data: heatmapRows,
        tooltipFormatter: (row) => getResearchHeatmapTooltip(row),
      },
      actions: [
        {
          label: "Open demographic breakdown",
          href: "../../dashboard.html?testType=drug&detailYear=2024&focus=heatmap&expand=1#heatmap",
        },
      ],
    },
    {
      kicker: "Co-Detection Matrix",
      title: "Drug pairs appearing together in 2024",
      copy: "Bubble size shows how often a pair appears together, making co-use structure readable at a glance.",
      panelClassName: "audience-panel-card--full",
      summaryLabel: "Analytical signal",
      summary: getResearchPairSummary(pairRows),
      chart: {
        type: "bubble-matrix",
        height: 330,
        data: pairRows,
        tooltipFormatter: (row) => getResearchPairTooltip(row),
      },
    },
  ];
}

// Media dashboard content.
function buildMediaStats(dataset) {
  const rankingRows = getPerCapitaRankingRows(dataset, "drug");
  const drugRows = getDrugTypeRows(dataset, DEFAULT_YEAR);
  const ageRows = getAgeShareRows(dataset, "drug", DEFAULT_YEAR);
  const shift = getNationalTestShift(dataset, "breath");

  return [
    {
      kicker: "Top Story Angle",
      value: rankingRows[0]?.label || "Unknown",
      title: rankingRows[0]
        ? `${formatNumber(rankingRows[0].value, 1)} positive cases per 10k residents`
        : "No ranking available",
      copy: "A fast headline usually starts with the clearest high-low state contrast.",
    },
    {
      kicker: "Drug Mix Leader",
      value: drugRows[0]?.label || "Unknown",
      title: drugRows[0] ? `${drugRows[0].shareLabel} of 2024 detections` : "No mix available",
      copy: "This is the most screenshot-friendly answer to ‘what drug shows up most?’",
    },
    {
      kicker: "Before vs After",
      value: formatSignedPercent(shift),
      title: "National breath tests changed from 2023 to 2024",
      copy: "A simple direction-of-travel frame is usually easier to publish quickly.",
    },
    {
      kicker: "Age Spotlight",
      value: ageRows[0]?.label || "Unknown",
      title: ageRows[0] ? `${ageRows[0].shareLabel} of drug detections` : "No age split available",
      copy: "This highlights the age group most likely to anchor a human-readable story angle.",
    },
  ];
}

function buildMediaPanels(dataset) {
  const rankingRows = getPerCapitaRankingRows(dataset, "drug");
  const drugRows = getDrugTypeRows(dataset, uiState.mediaDrugYear);
  const ageRows = getAgeShareRows(dataset, "drug", DEFAULT_YEAR);
  const localRows = getAgeShareRowsForJurisdiction(dataset, "drug", DEFAULT_YEAR, uiState.citizenJurisdiction);

  return [
    {
      kicker: "State Comparison",
      title: "Positive rate per 10,000 residents, sorted for the clearest story",
      copy: "The chart is intentionally direct: rank, label, and compare without needing deeper setup.",
      chart: {
        type: "horizontal-bars",
        height: 320,
        data: rankingRows,
        valueFormatter: (value) => `${formatNumber(value, 1)} per 10k`,
      },
      actions: [
        {
          label: "Open the state comparison chart",
          href: "../../dashboard.html?testType=drug&focus=rate-bar&expand=1#rate-bar",
        },
      ],
    },
    {
      kicker: "Drug Mix",
      title: "What the detected-drug mix looks like this year",
      copy: "The donut answers the ‘what does this look like right now?’ question faster than a multi-chart breakdown.",
      controls: renderYearToggle(uiState.mediaDrugYear),
      chart: {
        type: "donut",
        height: 320,
        data: drugRows,
        centerLabel: `${uiState.mediaDrugYear} mix`,
      },
      actions: [
        {
          label: "Open drug-type detail",
          href: "../../dashboard.html?testType=drug&focus=treemap&expand=1#treemap",
        },
      ],
    },
    {
      kicker: "Age Spotlight",
      title: "Share of 2024 drug detections by age group",
      copy: "This keeps the framing visual and honest: it shows whether the intuitive younger-driver story really dominates.",
      chart: {
        type: "horizontal-bars",
        height: 300,
        data: ageRows,
        valueFormatter: (_, row) => row.shareLabel,
      },
      actions: [
        {
          label: "Open age breakdown",
          href: "../../dashboard.html?testType=drug&detailYear=2024&focus=age-donut&expand=1#age-donut",
        },
      ],
    },
    {
      kicker: "Your State",
      title: `${uiState.citizenJurisdiction}: local age profile in 2024`,
      copy: "This mini chart helps local outlets personalise the national story without jumping straight into the full dashboard.",
      controls: renderStateSelect(dataset.availableJurisdictions, uiState.citizenJurisdiction),
      chart: {
        type: "horizontal-bars",
        height: 300,
        data: localRows,
        valueFormatter: (_, row) => row.shareLabel,
      },
      highlights: [
        `${uiState.citizenJurisdiction} rank: #${getJurisdictionRank(dataset, "drug", uiState.citizenJurisdiction)}`,
      ],
      actions: [
        {
          label: "Open this state in the master dashboard",
          href: "../../dashboard.html?testType=drug&yearMode=exact&exactYear=2024&focus=geo-map&expand=1#geo-map",
        },
      ],
    },
  ];
}

// Citizen dashboard content.
function buildCitizenStats(dataset) {
  const positiveRate =
    getNationalPositiveTotal(dataset, "breath", DEFAULT_YEAR) /
    Math.max(getNationalTestTotal(dataset, "breath", DEFAULT_YEAR), 1);
  const drugRows = getDrugTypeRows(dataset, DEFAULT_YEAR);
  const selectedRate = getPerCapitaRate(dataset, "breath", DEFAULT_YEAR, uiState.citizenJurisdiction);

  return [
    {
      kicker: "National Scale",
      value: formatCitizenCountValue(getNationalTestTotal(dataset, "breath", DEFAULT_YEAR)),
      title: "Breath tests conducted across Australia in 2024",
      copy: "A big number first makes the whole dashboard easier to anchor in real life.",
    },
    {
      kicker: "Positive Share",
      value: formatCitizenPositiveRateValue(positiveRate),
      title: "Of breath tests returned a positive result",
      copy: "This keeps the public message simple before any deeper breakdown.",
    },
    {
      kicker: "Most Common Drug",
      value: drugRows[0]?.label || "Unknown",
      title: drugRows[0] ? `${drugRows[0].shareLabel} of drug detections` : "No mix available",
      copy: "A plain summary beats a technical category list for most readers.",
    },
    {
      kicker: "Your State",
      value: formatCitizenComparisonValue(selectedRate),
      title: `${uiState.citizenJurisdiction} positive cases`,
      copy: "This keeps the local question visible without turning the dashboard into a league table.",
    },
  ];
}

function buildCitizenPanels(dataset) {
  const positive = getNationalPositiveTotal(dataset, "breath", DEFAULT_YEAR);
  const total = getNationalTestTotal(dataset, "breath", DEFAULT_YEAR);
  const comparisonRows = getCitizenComparisonRows(dataset, uiState.citizenJurisdiction);
  const waffleRows = getDrugWaffleRows(dataset);
  const outcomeRows = getNationalOutcomeRows(dataset, "breath");
  const positiveRate = positive / Math.max(total, 1);

  return [
    {
      id: "citizen-positive-share",
      kicker: "Positive Share",
      title: "What proportion of breath tests were positive?",
      copy: "One simple donut keeps the message accessible without needing to parse axes, filters, or smaller categories first.",
      summary: getCitizenPositiveShareAnnotation(positiveRate),
      learnMore:
        "A positive result means alcohol was detected in a breath test. This chart compares positive breath tests with all other breath tests recorded across Australia in 2024.",
      chart: {
        type: "donut",
        height: 300,
        data: [
          { label: "Positive", value: positive },
          { label: "Other tests", value: Math.max(total - positive, 0) },
        ],
        centerLabel: formatCitizenPositiveRateValue(positiveRate),
        tooltipFormatter: (row) =>
          row.label === "Positive"
            ? getCitizenPositiveTooltip(row.value, total)
            : getCitizenOtherTestsTooltip(row.value, total),
      },
      actions: [
        {
          label: "Open the national trend chart",
          href: "../../dashboard.html?testType=breath&focus=trend-chart&expand=1#trend-chart",
        },
      ],
    },
    {
      id: "citizen-state-comparison",
      kicker: "My State",
      title: "How does my state compare?",
      copy: "Every bar stays neutral except the selected state, so the chart informs without feeling like a public ranking table.",
      controls: renderStateSelect(dataset.availableJurisdictions, uiState.citizenJurisdiction),
      summary: getCitizenComparisonSummary(comparisonRows, uiState.citizenJurisdiction),
      learnMore:
        "The selected state is highlighted so you can quickly spot it. The other states stay muted to keep the chart informative without feeling like a public leaderboard.",
      chart: {
        type: "horizontal-bars",
        height: 320,
        data: comparisonRows,
        valueFormatter: (value) => formatCitizenComparisonValue(value),
        highlightAccessor: (row) => row.isSelected,
        tooltipFormatter: (row) =>
          getCitizenComparisonTooltip(row),
      },
      actions: [
        {
          label: "Open the state comparison view",
          href: "../../dashboard.html?testType=breath&focus=rate-bar&expand=1#rate-bar",
        },
      ],
    },
    {
      id: "citizen-drug-breakdown",
      kicker: "Drug Breakdown",
      title: "For every 10 detected drug flags, what was involved?",
      copy: "The ten-block layout turns abstract percentages into something more tangible and easier to compare.",
      summary: getCitizenDrugBreakdownSummary(waffleRows),
      learnMore:
        "Each row shows 10 blocks. More filled blocks means that drug appeared more often among detected drug flags, so the comparison feels closer to everyday counting.",
      chart: {
        type: "waffle-rows",
        height: 270,
        data: waffleRows,
        tooltipFormatter: (row) =>
          getCitizenDrugTooltip(row),
      },
      actions: [
        {
          label: "Open the drug detail chart",
          href: "../../dashboard.html?testType=drug&focus=treemap&expand=1#treemap",
        },
      ],
    },
    {
      id: "citizen-outcomes",
      kicker: "What Happens Next?",
      title: "Recorded outcomes after positive breath detections",
      copy: "This flow keeps the consequence question concrete, using the actual national mix of fines, arrests, and charges.",
      summary: getCitizenOutcomeSummary(outcomeRows),
      learnMore:
        "Fines are immediate penalties, arrests involve being taken into custody, and charges are formal offences recorded for legal action. This card shows which of those outcomes happened most often.",
      chart: {
        type: "outcome-flow",
        height: 250,
        data: outcomeRows,
        tooltipFormatter: (row) =>
          getCitizenOutcomeTooltip(
            row,
            d3.sum(outcomeRows, (entry) => entry.value) || 1
          ),
      },
    },
  ];
}

// Shared rollups.
function getTestTotal(dataset, type, year, jurisdiction) {
  return dataset.testLookup.get(makeKey(type, year, jurisdiction)) || 0;
}

function getResolvedRows(dataset, type, year, jurisdiction) {
  const rows = dataset.positiveGroups[type].get(year)?.get(jurisdiction) || [];
  return resolveGroupRows(rows);
}

function getPositiveTotal(dataset, type, year, jurisdiction) {
  return d3.sum(getResolvedRows(dataset, type, year, jurisdiction), (row) => row.count);
}

function getNationalTestTotal(dataset, type, year) {
  return d3.sum(dataset.availableJurisdictions, (jurisdiction) =>
    getTestTotal(dataset, type, year, jurisdiction)
  );
}

function getNationalPositiveTotal(dataset, type, year) {
  return d3.sum(dataset.availableJurisdictions, (jurisdiction) =>
    getPositiveTotal(dataset, type, year, jurisdiction)
  );
}

function getPerCapitaRate(dataset, type, year, jurisdiction) {
  const population = dataset.populationLookup.get(jurisdiction)?.[year] || 0;
  const positives = getPositiveTotal(dataset, type, year, jurisdiction);
  return population ? (positives / population) * 10000 : 0;
}

function getOutcomeTotals(dataset, type, year, jurisdiction) {
  return getResolvedRows(dataset, type, year, jurisdiction).reduce(
    (accumulator, row) => {
      accumulator.fines += row.fines || 0;
      accumulator.arrests += row.arrests || 0;
      accumulator.charges += row.charges || 0;
      return accumulator;
    },
    { fines: 0, arrests: 0, charges: 0 }
  );
}

function getMethodShare(dataset, year, method) {
  const total = d3.sum(
    dataset.methodRows.filter((row) => row.year === year),
    (row) => row.count
  );
  const methodTotal = d3.sum(
    dataset.methodRows.filter((row) => row.year === year && row.method === method),
    (row) => row.count
  );
  return total ? methodTotal / total : 0;
}

function getScopeRows(dataset, type, year) {
  return dataset.availableJurisdictions.flatMap((jurisdiction) =>
    getResolvedRows(dataset, type, year, jurisdiction)
  );
}

function getDrugTypeRows(dataset, year) {
  const rows = getScopeRows(dataset, "drug", year);
  const total = d3.sum(
    rows,
    (row) => d3.sum(MAIN_DRUG_KEYS, (drug) => (row.drugFlags?.[drug] ? row.count : 0))
  );

  return MAIN_DRUG_KEYS.map((drug) => {
    const value = d3.sum(rows, (row) => (row.drugFlags?.[drug] ? row.count : 0));
    const share = total ? value / total : 0;
    return {
      key: drug,
      label: labelCase(drug),
      value,
      share,
      shareLabel: formatPercent(share),
    };
  })
    .filter((row) => row.value > 0)
    .sort((a, b) => d3.descending(a.value, b.value));
}

function getDrugGrowthRows(dataset) {
  const currentMap = new Map(getDrugTypeRows(dataset, DEFAULT_YEAR).map((row) => [row.key, row]));
  const previousMap = new Map(
    getDrugTypeRows(dataset, DEFAULT_COMPARE_YEAR).map((row) => [row.key, row.value])
  );

  return MAIN_DRUG_KEYS.map((drug) => {
    const current = currentMap.get(drug)?.value || 0;
    const previous = previousMap.get(drug) || 0;
    const growth = previous ? (current - previous) / previous : current > 0 ? 1 : 0;
    return {
      key: drug,
      label: labelCase(drug),
      current,
      previous,
      value: growth * 100,
      growth,
      growthLabel: formatSignedPercent(growth),
    };
  }).sort((a, b) => d3.descending(a.value, b.value));
}

function getAgeShareRows(dataset, type, year) {
  const grouped = d3.rollup(
    getScopeRows(dataset, type, year).filter((row) => row.ageGroup !== "All ages"),
    (rows) => d3.sum(rows, (row) => row.count),
    (row) => row.ageGroup
  );
  const total = d3.sum(Array.from(grouped.values()));

  return AGE_ORDER.map((ageGroup) => {
    const value = grouped.get(ageGroup) || 0;
    const share = total ? value / total : 0;
    return {
      label: ageGroup,
      value,
      share,
      shareLabel: formatPercent(share),
    };
  })
    .filter((row) => row.value > 0)
    .sort((a, b) => d3.descending(a.value, b.value));
}

function getAgeShareRowsForJurisdiction(dataset, type, year, jurisdiction) {
  const grouped = d3.rollup(
    getResolvedRows(dataset, type, year, jurisdiction).filter((row) => row.ageGroup !== "All ages"),
    (rows) => d3.sum(rows, (row) => row.count),
    (row) => row.ageGroup
  );
  const total = d3.sum(Array.from(grouped.values()));

  return AGE_ORDER.map((ageGroup) => {
    const value = grouped.get(ageGroup) || 0;
    const share = total ? value / total : 0;
    return {
      label: ageGroup,
      value,
      share,
      shareLabel: formatPercent(share),
    };
  }).filter((row) => row.value > 0);
}

function getEnforcementIntensityRows(dataset, type) {
  return dataset.availableJurisdictions
    .map((jurisdiction) => {
      const tests = getTestTotal(dataset, type, DEFAULT_YEAR, jurisdiction);
      const positives = getPositiveTotal(dataset, type, DEFAULT_YEAR, jurisdiction);
      return {
        label: jurisdiction,
        tests,
        positives,
        catchRate: tests ? positives / tests : 0,
      };
    })
    .sort((a, b) => d3.descending(a.tests, b.tests));
}

function getOutcomeMixRows(dataset, type) {
  return dataset.availableJurisdictions
    .map((jurisdiction) => {
      const totals = getOutcomeTotals(dataset, type, DEFAULT_YEAR, jurisdiction);
      return {
        label: jurisdiction,
        total: totals.fines + totals.arrests + totals.charges,
        segments: [
          { label: "Fines", value: totals.fines, color: CHART_COLORS.cyan },
          { label: "Arrests", value: totals.arrests, color: CHART_COLORS.gold },
          { label: "Charges", value: totals.charges, color: CHART_COLORS.violet },
        ],
      };
    })
    .filter((row) => row.total > 0)
    .sort((a, b) => d3.descending(a.total, b.total));
}

function getPerCapitaShiftRows(dataset, type) {
  return dataset.availableJurisdictions
    .map((jurisdiction) => {
      const start = getPerCapitaRate(dataset, type, DEFAULT_COMPARE_YEAR, jurisdiction);
      const end = getPerCapitaRate(dataset, type, DEFAULT_YEAR, jurisdiction);
      return {
        label: jurisdiction,
        start,
        end,
        delta: end - start,
      };
    })
    .sort((a, b) => d3.descending(Math.abs(a.delta), Math.abs(b.delta)));
}

function getIndexedTrendRows(dataset, type) {
  const baseYear = dataset.years[0];
  const baseTests = Math.max(getNationalTestTotal(dataset, type, baseYear), 1);
  const basePositives = Math.max(getNationalPositiveTotal(dataset, type, baseYear), 1);

  return dataset.years.map((year) => ({
    year,
    testsIndex: (getNationalTestTotal(dataset, type, year) / baseTests) * 100,
    positivesIndex: (getNationalPositiveTotal(dataset, type, year) / basePositives) * 100,
  }));
}

function getHeatmapRows(dataset, type) {
  const grouped = d3.rollup(
    getScopeRows(dataset, type, DEFAULT_YEAR).filter((row) => row.ageGroup !== "All ages"),
    (rows) => d3.sum(rows, (row) => row.count),
    (row) => normalizeAge(row.ageGroup),
    (row) => normalizeLocation(row.location)
  );

  return AGE_ORDER.flatMap((ageGroup) =>
    LOCATION_ORDER.map((location) => ({
      ageGroup,
      location,
      locationShort: location.replace(" Australia", ""),
      value: grouped.get(ageGroup)?.get(location) || 0,
    }))
  ).sort((a, b) => d3.descending(a.value, b.value));
}

function getDrugPairMatrixRows(dataset) {
  const rows = getScopeRows(dataset, "drug", DEFAULT_YEAR);
  const totals = new Map();

  MAIN_DRUG_KEYS.forEach((source) => {
    MAIN_DRUG_KEYS.forEach((target) => {
      const key = makeKey(source, target);
      totals.set(key, 0);
    });
  });

  rows.forEach((row) => {
    MAIN_DRUG_KEYS.forEach((source, sourceIndex) => {
      MAIN_DRUG_KEYS.forEach((target, targetIndex) => {
        if (targetIndex < sourceIndex) {
          return;
        }

        const isMatch =
          source === target
            ? row.drugFlags?.[source]
            : row.drugFlags?.[source] && row.drugFlags?.[target];

        if (isMatch) {
          const pairValue = totals.get(makeKey(source, target)) || 0;
          totals.set(makeKey(source, target), pairValue + row.count);
        }
      });
    });
  });

  return Array.from(totals.entries())
    .map(([key, value]) => {
      const [source, target] = key.split("|");
      return {
        x: labelCase(source),
        y: labelCase(target),
        value,
        shortLabel: `${labelCase(source)} + ${labelCase(target)}`,
      };
    })
    .filter((row) => row.value > 0)
    .sort((a, b) => d3.descending(a.value, b.value));
}

function getDivergenceRows(dataset) {
  const rows = dataset.availableJurisdictions
    .map((jurisdiction) => {
      const tests = getTestTotal(dataset, "drug", DEFAULT_YEAR, jurisdiction);
      const positives = getPositiveTotal(dataset, "drug", DEFAULT_YEAR, jurisdiction);
      const population = dataset.populationLookup.get(jurisdiction)?.[DEFAULT_YEAR] || 0;

      return {
        label: jurisdiction,
        tests,
        positives,
        testsPer10k: population ? (tests / population) * 10000 : 0,
        positiveBurdenPer10k: population ? (positives / population) * 10000 : 0,
        catchRate: tests ? positives / tests : 0,
      };
    })
    .sort((a, b) =>
      d3.descending(
        a.testsPer10k * Math.max(a.positiveBurdenPer10k, 0),
        b.testsPer10k * Math.max(b.positiveBurdenPer10k, 0)
      )
    );

  const maxTestsPer10k = d3.max(rows, (row) => row.testsPer10k) || 0;
  const maxBurdenPer10k = d3.max(rows, (row) => row.positiveBurdenPer10k) || 0;

  return rows.map((row, index) => ({
    ...row,
    isSignal: index === 0,
    isHighTesting: row.testsPer10k === maxTestsPer10k,
    isHighBurden: row.positiveBurdenPer10k === maxBurdenPer10k,
  }));
}

function getPerCapitaRankingRows(dataset, type) {
  return dataset.availableJurisdictions
    .map((jurisdiction) => ({
      label: jurisdiction,
      value: getPerCapitaRate(dataset, type, DEFAULT_YEAR, jurisdiction),
    }))
    .sort((a, b) => d3.descending(a.value, b.value));
}

function getCitizenComparisonRows(dataset, selectedJurisdiction) {
  return dataset.availableJurisdictions
    .map((jurisdiction) => ({
      label: jurisdiction,
      value: getPerCapitaRate(dataset, "breath", DEFAULT_YEAR, jurisdiction),
      isSelected: jurisdiction === selectedJurisdiction,
    }))
    .sort((a, b) => d3.descending(a.value, b.value));
}

function getDrugWaffleRows(dataset) {
  return getDrugTypeRows(dataset, DEFAULT_YEAR).map((row) => ({
    ...row,
    blocks: Math.max(1, Math.round(row.share * 10)),
  }));
}

function getNationalOutcomeRows(dataset, type) {
  const totals = dataset.availableJurisdictions.reduce(
    (accumulator, jurisdiction) => {
      const rowTotals = getOutcomeTotals(dataset, type, DEFAULT_YEAR, jurisdiction);
      accumulator.fines += rowTotals.fines;
      accumulator.arrests += rowTotals.arrests;
      accumulator.charges += rowTotals.charges;
      return accumulator;
    },
    { fines: 0, arrests: 0, charges: 0 }
  );

  return [
    { label: "Fines", value: totals.fines, color: CHART_COLORS.cyan },
    { label: "Arrests", value: totals.arrests, color: CHART_COLORS.gold },
    { label: "Charges", value: totals.charges, color: CHART_COLORS.violet },
  ].filter((row) => row.value > 0);
}

function getNationalTestShift(dataset, type) {
  const start = getNationalTestTotal(dataset, type, DEFAULT_COMPARE_YEAR);
  const end = getNationalTestTotal(dataset, type, DEFAULT_YEAR);
  return start ? (end - start) / start : 0;
}

function getJurisdictionRank(dataset, type, jurisdiction) {
  return (
    getPerCapitaRankingRows(dataset, type).findIndex((row) => row.label === jurisdiction) + 1
  );
}

function getCitizenComparisonSummary(rows, selectedJurisdiction) {
  const rankedRows = [...rows].sort((a, b) => d3.descending(a.value, b.value));
  const selectedIndex = rankedRows.findIndex((row) => row.label === selectedJurisdiction);
  if (selectedIndex === -1) {
    return "";
  }

  const above = rankedRows[selectedIndex - 1];
  const below = rankedRows[selectedIndex + 1];
  const rankText = `${selectedJurisdiction} sits ${ordinal(selectedIndex + 1)} out of ${rankedRows.length} states in this view.`;

  if (above && below) {
    return `${rankText} It is below ${above.label} and above ${below.label}.`;
  }

  if (above) {
    return `${rankText} Only ${above.label} is higher in this comparison.`;
  }

  if (below) {
    return `${rankText} It is currently ahead of every other state in this comparison.`;
  }

  return rankText;
}

function getCitizenDrugBreakdownSummary(rows) {
  const topRows = rows.slice(0, 2);
  if (!topRows.length) {
    return "";
  }

  if (topRows.length === 1) {
    return `Most detected drug flags involved ${topRows[0].label.toLowerCase()}.`;
  }

  return `Most detected drug flags involved ${topRows[0].label.toLowerCase()} or ${topRows[1].label.toLowerCase()}.`;
}

function getCitizenOutcomeSummary(rows) {
  const leadRow = [...rows].sort((a, b) => d3.descending(a.value, b.value))[0];
  if (!leadRow) {
    return "";
  }

  return `Most positive breath detections resulted in ${leadRow.label.toLowerCase()}.`;
}

function getPolicyEfficiencySummary(rows, selectedJurisdiction) {
  const leadRow = rows[0];
  const selectedRow = rows.find((row) => row.label === selectedJurisdiction);
  if (!leadRow || !selectedRow) {
    return "";
  }

  if (selectedRow.label === leadRow.label) {
    return `${selectedJurisdiction} combines strong testing scale with the highest catch rate in this view.`;
  }

  if (selectedRow.catchRate >= leadRow.catchRate * 0.85) {
    return `${selectedJurisdiction} sits close to the strongest catch-rate signal and may deserve continued monitoring.`;
  }

  return `${leadRow.label} currently leads on catch rate, while ${selectedJurisdiction} anchors the comparison for local planning.`;
}

function getPolicyOutcomeSummary(rows, selectedJurisdiction) {
  const selectedRow = rows.find((row) => row.label === selectedJurisdiction);
  if (!selectedRow?.segments?.length) {
    return "Outcome mix differs across jurisdictions and can change the policy response.";
  }

  const leadSegment = [...selectedRow.segments].sort((a, b) => d3.descending(a.value, b.value))[0];
  if (!leadSegment) {
    return "Outcome mix differs across jurisdictions and can change the policy response.";
  }

  return `In ${selectedJurisdiction}, ${leadSegment.label.toLowerCase()} make up the largest recorded follow-through after positive detections.`;
}

function getPolicyShiftSummary(rows, selectedJurisdiction) {
  const leadRow = rows[0];
  const selectedRow = rows.find((row) => row.label === selectedJurisdiction);
  if (!leadRow || !selectedRow) {
    return "";
  }

  if (selectedRow.label === leadRow.label) {
    return `${selectedJurisdiction} shows the largest year-on-year shift, suggesting a sharper local burden change than elsewhere.`;
  }

  const direction = selectedRow.delta >= 0 ? "upward" : "downward";
  return `${leadRow.label} records the biggest swing overall, while ${selectedJurisdiction} still points ${direction} from 2023 to 2024.`;
}

function getPolicyDrugGrowthSummary(rows) {
  const leadRow = rows[0];
  if (!leadRow) {
    return "";
  }

  return `${leadRow.label} shows the fastest year-on-year growth and may merit closer monitoring.`;
}

function getResearchTrendSummary(rows) {
  const signalRow = rows.find((row) => row.isSignal) || rows[rows.length - 1];
  if (!signalRow) {
    return "";
  }

  return `${signalRow.year} shows the widest gap between indexed testing volume and indexed positives.`;
}

function getResearchHotspotSummary(rows) {
  const hotspot = rows.find((row) => row.isSignal) || rows[0];
  if (!hotspot) {
    return "";
  }

  return `${hotspot.ageGroup} in ${hotspot.locationShort} is the strongest observed hotspot in 2024.`;
}

function getResearchPairSummary(rows) {
  const topPair = rows.find((row) => row.isSignal) || rows[0];
  if (!topPair) {
    return "";
  }

  return `${topPair.shortLabel} is the strongest linked pair in the 2024 co-detection matrix.`;
}

function getResearchScatterSummary(rows) {
  const outlier = rows.find((row) => row.isSignal) || rows[0];
  if (!outlier) {
    return "";
  }

  return `${outlier.label} combines unusually heavy positive burden per resident with a distinct testing footprint in this view.`;
}

function getResearchIndexedTooltip(row) {
  return `${row.year} — Tests index: ${formatNumber(row.testsIndex, 0)}; Positives index: ${formatNumber(row.positivesIndex, 0)}`;
}

function getResearchHeatmapTooltip(row) {
  return `${row.ageGroup}, ${row.locationShort} — ${formatNumber(row.value)} positive detections in 2024.`;
}

function getResearchPairTooltip(row) {
  return `${row.shortLabel} — ${formatNumber(row.value)} linked detections in 2024.`;
}

function getResearchScatterTooltip(row) {
  return `${row.label} — ${formatNumber(row.testsPer10k, 1)} tests per 10k; ${formatNumber(row.positiveBurdenPer10k, 1)} positive cases per 10k; ${formatNumber(row.tests)} total tests; ${formatPercent(row.catchRate)} catch rate.`;
}

function getPolicyEfficiencyTooltip(row, series) {
  if (series === "rate") {
    return `${row.label} catch rate: ${formatPercent(row.catchRate)} of breath tests returned positive in 2024.`;
  }

  return `${row.label} conducted ${formatNumber(row.tests)} breath tests in 2024.`;
}

function getPolicyOutcomeTooltip(segment) {
  const share = segment.rowTotal ? segment.value / segment.rowTotal : 0;
  return `${segment.rowLabel}: ${segment.label} recorded ${formatNumber(segment.value)} outcomes, or ${formatPercent(share)} of that jurisdiction's total.`;
}

function getPolicyShiftTooltip(row) {
  const direction = row.delta >= 0 ? "increased" : "decreased";
  return `${row.label} ${direction} by ${formatNumber(Math.abs(row.delta), 1)} positive cases per 10k residents from 2023 to 2024.`;
}

function getPolicyDrugGrowthTooltip(row) {
  return `${row.label} detections changed by ${row.growthLabel} year on year, from ${formatNumber(row.previous)} to ${formatNumber(row.current)} detections.`;
}

function formatCitizenCountValue(value) {
  if (uiState.citizenValueMode === "exact") {
    return formatNumber(value);
  }

  return `about ${formatCompact(value)}`;
}

function formatCitizenPositiveRateValue(rate) {
  if (uiState.citizenValueMode === "exact") {
    return formatPercent(rate);
  }

  return `${formatNumber(Math.round(rate * 100))} in 100`;
}

function formatCitizenComparisonValue(value) {
  const rounded = Math.round(value);
  if (uiState.citizenValueMode === "exact") {
    return formatNumber(rounded);
  }

  return `about ${formatNumber(rounded)}`;
}

function getCitizenPositiveShareAnnotation(rate) {
  if (uiState.citizenValueMode === "exact") {
    return `${formatPercent(rate)} of breath tests were positive in ${DEFAULT_YEAR}.`;
  }

  return `This means about ${formatNumber(Math.round(rate * 100))} in every 100 breath tests were positive in ${DEFAULT_YEAR}.`;
}

function getCitizenPositiveTooltip(positiveCount, totalCount) {
  const rate = positiveCount / Math.max(totalCount, 1);
  if (uiState.citizenValueMode === "exact") {
    return `${formatPercent(rate)} of breath tests were positive in ${DEFAULT_YEAR} (${formatNumber(positiveCount)} tests).`;
  }

  return `About ${formatNumber(Math.round(rate * 100))} in every 100 breath tests were positive in ${DEFAULT_YEAR}.`;
}

function getCitizenOtherTestsTooltip(otherCount, totalCount) {
  const share = otherCount / Math.max(totalCount, 1);
  if (uiState.citizenValueMode === "exact") {
    return `${formatPercent(share)} of breath tests did not return a positive result in ${DEFAULT_YEAR} (${formatNumber(otherCount)} tests).`;
  }

  return `About ${formatNumber(Math.round(share * 100))} in every 100 breath tests did not return a positive result in ${DEFAULT_YEAR}.`;
}

function getCitizenComparisonTooltip(row) {
  if (uiState.citizenValueMode === "exact") {
    return `${row.label} is shown at ${formatNumber(Math.round(row.value))} in this state comparison.`;
  }

  return `${row.label} is shown at about ${formatNumber(Math.round(row.value))} in this state comparison.`;
}

function getCitizenDrugTooltip(row) {
  if (uiState.citizenValueMode === "exact") {
    return `${row.label} accounts for ${row.shareLabel} of detected drug flags (${formatNumber(row.value)} flags).`;
  }

  return `About ${formatNumber(Math.round(row.share * 100))} in every 100 detected drug flags involved ${row.label.toLowerCase()}.`;
}

function getCitizenOutcomeTooltip(row, totalOutcomes) {
  const share = row.value / Math.max(totalOutcomes, 1);
  if (uiState.citizenValueMode === "exact") {
    return `${row.label} made up ${formatPercent(share)} of recorded outcomes after positive breath detections (${formatNumber(row.value)} outcomes).`;
  }

  return `About ${formatNumber(Math.round(share * 100))} in every 100 recorded outcomes were ${row.label.toLowerCase()}.`;
}

// Simple header controls.
function renderYearToggle(activeYear) {
  return `
    <div class="audience-mini-toggle">
      ${[2023, 2024]
        .map(
          (year) => `
            <button
              class="audience-toggle-button audience-toggle-button--year ${
                year === activeYear ? "is-active" : ""
              }"
              type="button"
              data-media-year="${year}"
            >
              ${year}
            </button>
          `
        )
        .join("")}
    </div>
  `;
}

function renderStateSelect(
  options,
  selected,
  { label = "State", dataAttribute = "data-citizen-state-select" } = {}
) {
  return `
    <label class="audience-select-field audience-select-field--compact">
      <span>${label}</span>
      <select ${dataAttribute}>
        ${options
          .map(
            (jurisdiction) =>
              `<option value="${jurisdiction}" ${
                jurisdiction === selected ? "selected" : ""
              }>${jurisdiction}</option>`
          )
          .join("")}
      </select>
    </label>
  `;
}

function buildMasterDashboardHref({ hash, focusedJurisdiction, ...params }) {
  const search = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") {
      return;
    }

    search.set(key, String(value));
  });

  if (focusedJurisdiction) {
    search.set("focusedJurisdiction", focusedJurisdiction);
  }

  return `../../dashboard.html${search.size ? `?${search.toString()}` : ""}${hash ? `#${hash}` : ""}`;
}

// Shared SVG frame.
function createChartSvg(container, height, margin) {
  const width = Math.max(container.clientWidth || 0, 320);
  const svg = d3
    .select(container)
    .html("")
    .append("svg")
    .attr("class", "audience-svg-chart")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("preserveAspectRatio", "xMidYMid meet");
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  return { svg, g, width, height, innerWidth, innerHeight };
}

// Shared axis style.
function styleAxis(selection) {
  selection.selectAll("text").attr("fill", "rgba(234, 242, 255, 0.92)").attr("font-size", 13);
  selection.selectAll("path,line").attr("stroke", CHART_COLORS.grid);
}

function bindAudienceTooltip(selection, formatter) {
  if (typeof formatter !== "function") {
    return;
  }

  selection
    .style("cursor", "pointer")
    .on("mouseenter.audience-tooltip", function (event, datum) {
      showAudienceTooltip(formatter(datum), event);
      d3.select(this).classed("is-hovered", true);
    })
    .on("mousemove.audience-tooltip", function (event, datum) {
      moveAudienceTooltip(event);
      if (!event.buttons) {
        d3.select(this).classed("is-hovered", true);
      }
    })
    .on("mouseleave.audience-tooltip", function () {
      hideAudienceTooltip();
      d3.select(this).classed("is-hovered", false);
    });
}

function bindAudienceTooltipNodes(nodes, formatter, rows) {
  if (typeof formatter !== "function") {
    return;
  }

  nodes.forEach((node, index) => {
    const row = rows[index];
    if (!row) {
      return;
    }

    node.addEventListener("mouseenter", (event) => {
      node.classList.add("is-hovered");
      showAudienceTooltip(formatter(row), event);
    });
    node.addEventListener("mousemove", moveAudienceTooltip);
    node.addEventListener("mouseleave", () => {
      node.classList.remove("is-hovered");
      hideAudienceTooltip();
    });
  });
}

function bindAudienceGroupedHover(container, triggerSelector, targetSelector = triggerSelector) {
  const triggerNodes = Array.from(container.querySelectorAll(triggerSelector));
  const targetNodes = Array.from(container.querySelectorAll(targetSelector));
  if (!triggerNodes.length || !targetNodes.length) {
    return;
  }

  const clearHoverState = () => {
    targetNodes.forEach((node) => {
      node.classList.remove("is-hovered");
      node.classList.remove("is-dimmed");
    });
  };

  triggerNodes.forEach((node) => {
    node.addEventListener("mouseenter", () => {
      const hoverKey = node.dataset.hoverKey;
      targetNodes.forEach((candidate) => {
        const isMatch = candidate.dataset.hoverKey === hoverKey;
        candidate.classList.toggle("is-hovered", isMatch);
        candidate.classList.toggle("is-dimmed", !isMatch);
      });
    });
    node.addEventListener("mouseleave", clearHoverState);
  });
}

function showAudienceTooltip(content, event) {
  if (!content) {
    return;
  }

  const tooltip = getAudienceTooltipNode();
  tooltip.innerHTML = content;
  tooltip.hidden = false;
  tooltip.classList.add("is-visible");
  moveAudienceTooltip(event);
}

function moveAudienceTooltip(event) {
  const tooltip = getAudienceTooltipNode();
  if (tooltip.hidden) {
    return;
  }

  const offsetX = 16;
  const offsetY = 16;
  const tooltipWidth = tooltip.offsetWidth || 220;
  const tooltipHeight = tooltip.offsetHeight || 80;
  const maxLeft = window.innerWidth - tooltipWidth - 16;
  const maxTop = window.innerHeight - tooltipHeight - 16;
  const left = Math.min((event.clientX || 0) + offsetX, maxLeft);
  const top = Math.min((event.clientY || 0) + offsetY, maxTop);

  tooltip.style.left = `${Math.max(16, left)}px`;
  tooltip.style.top = `${Math.max(16, top)}px`;
}

function hideAudienceTooltip() {
  const tooltip = document.getElementById(AUDIENCE_TOOLTIP_ID);
  if (!tooltip) {
    return;
  }

  tooltip.classList.remove("is-visible");
  tooltip.hidden = true;
}

function getAudienceTooltipNode() {
  let tooltip = document.getElementById(AUDIENCE_TOOLTIP_ID);
  if (tooltip) {
    return tooltip;
  }

  tooltip = document.createElement("div");
  tooltip.id = AUDIENCE_TOOLTIP_ID;
  tooltip.className = "audience-tooltip";
  tooltip.hidden = true;
  document.body.append(tooltip);
  return tooltip;
}

// Dual-axis scale + efficiency chart.
function renderComboBarLineChart(container, rows, tooltipFormatter) {
  const { g, innerWidth, innerHeight, svg } = createChartSvg(container, 320, {
    top: 26,
    right: 52,
    bottom: 46,
    left: 52,
  });
  const x = d3.scaleBand().domain(rows.map((row) => row.label)).range([0, innerWidth]).padding(0.28);
  const yTests = d3
    .scaleLinear()
    .domain([0, d3.max(rows, (row) => row.tests) || 1])
    .nice()
    .range([innerHeight, 0]);
  const yRate = d3
    .scaleLinear()
    .domain([0, d3.max(rows, (row) => row.catchRate) || 0.01])
    .nice()
    .range([innerHeight, 0]);

  g.append("g")
    .attr("class", "audience-grid")
    .call(d3.axisLeft(yTests).ticks(4).tickSize(-innerWidth).tickFormat(""))
    .call(styleAxis);

  const hitboxes = g
    .selectAll(".audience-column-hitbox")
    .data(rows)
    .join("rect")
    .attr("class", "audience-column-hitbox")
    .attr("data-hover-key", (row) => row.label)
    .attr("x", (row) => x(row.label))
    .attr("y", 0)
    .attr("width", x.bandwidth())
    .attr("height", innerHeight)
    .attr("fill", "transparent");
  bindAudienceTooltip(
    hitboxes,
    (row) =>
      `${tooltipFormatter?.(row, "tests")}<br>${tooltipFormatter?.(row, "rate")}`
  );

  const bars = g.selectAll(".audience-bar")
    .data(rows)
    .join("path")
    .attr("class", (row) =>
      `audience-bar audience-policy-mark ${row.isSelected ? "is-selected" : ""}`.trim()
    )
    .attr("data-hover-key", (row) => row.label)
    .attr("d", (row) =>
      buildTopRoundedBarPath(
        x(row.label),
        yTests(row.tests),
        x.bandwidth(),
        innerHeight - yTests(row.tests),
        12
      )
    )
    .attr("fill", CHART_COLORS.blue)
    .attr("opacity", 0.82);
  bindAudienceTooltip(
    bars,
    (row) =>
      `${tooltipFormatter?.(row, "tests")}<br>${tooltipFormatter?.(row, "rate")}`
  );

  const line = d3
    .line()
    .x((row) => x(row.label) + x.bandwidth() / 2)
    .y((row) => yRate(row.catchRate))
    .curve(d3.curveMonotoneX);

  g.append("path")
    .datum(rows)
    .attr("fill", "none")
    .attr("stroke", CHART_COLORS.cyan)
    .attr("stroke-width", 3)
    .attr("d", line);

  const dots = g.selectAll(".audience-line-dot")
    .data(rows)
    .join("circle")
    .attr("class", (row) =>
      `audience-line-dot audience-policy-mark ${row.isSelected ? "is-selected" : ""}`.trim()
    )
    .attr("data-hover-key", (row) => row.label)
    .attr("cx", (row) => x(row.label) + x.bandwidth() / 2)
    .attr("cy", (row) => yRate(row.catchRate))
    .attr("r", 4)
    .attr("fill", CHART_COLORS.cyan);
  bindAudienceTooltip(
    dots,
    (row) =>
      `${tooltipFormatter?.(row, "tests")}<br>${tooltipFormatter?.(row, "rate")}`
  );
  bindAudienceGroupedHover(
    container,
    ".audience-column-hitbox, .audience-policy-mark",
    ".audience-policy-mark"
  );

  styleAxis(
    g.append("g")
      .attr("transform", `translate(0,${innerHeight})`)
      .call(d3.axisBottom(x))
  );
  styleAxis(g.append("g").call(d3.axisLeft(yTests).ticks(4).tickFormat((value) => formatCompact(value))));
  styleAxis(
    g.append("g")
      .attr("transform", `translate(${innerWidth},0)`)
      .call(d3.axisRight(yRate).ticks(4).tickFormat((value) => d3.format(".1%")(value)))
  );

  svg.append("text").attr("class", "audience-chart-label").attr("x", 16).attr("y", 16).text("Tests");
  svg
    .append("text")
    .attr("class", "audience-chart-label")
    .attr("x", innerWidth + 40)
    .attr("y", 16)
    .attr("text-anchor", "end")
    .text("Catch rate");
}

function buildTopRoundedBarPath(x, y, width, height, radius) {
  const safeWidth = Math.max(0, width);
  const safeHeight = Math.max(0, height);
  const safeRadius = Math.max(
    0,
    Math.min(radius, safeWidth / 2, safeHeight)
  );
  const rightX = x + safeWidth;
  const bottomY = y + safeHeight;

  if (safeWidth <= 0 || safeHeight <= 0) {
    return `M ${x} ${bottomY} Z`;
  }

  if (safeRadius <= 0) {
    return `M ${x} ${bottomY} V ${y} H ${rightX} V ${bottomY} Z`;
  }

  return [
    `M ${x} ${bottomY}`,
    `V ${y + safeRadius}`,
    `Q ${x} ${y} ${x + safeRadius} ${y}`,
    `H ${rightX - safeRadius}`,
    `Q ${rightX} ${y} ${rightX} ${y + safeRadius}`,
    `V ${bottomY}`,
    "Z",
  ].join(" ");
}

// Stacked proportion bars by jurisdiction.
function renderStackedHorizontalChart(container, rows, tooltipFormatter) {
  const { g, innerWidth, innerHeight, svg } = createChartSvg(container, 320, {
    top: 24,
    right: 24,
    bottom: 26,
    left: 86,
  });
  const x = d3.scaleLinear().domain([0, 1]).range([0, innerWidth]);
  const y = d3.scaleBand().domain(rows.map((row) => row.label)).range([0, innerHeight]).padding(0.24);
  const rowRadius = Math.min(12, y.bandwidth() / 2);
  const clipIdPrefix = `audience-stack-clip-${Math.random().toString(36).slice(2, 9)}`;
  const defs = svg.append("defs");

  rows.forEach((row) => {
    let offset = 0;
    row.segments = row.segments.map((segment) => {
      const start = offset;
      offset += segment.value / Math.max(row.total, 1);
      return { ...segment, start, end: offset };
    });
  });

  g.selectAll(".audience-stack-row")
    .data(rows)
    .join("g")
    .attr("transform", (row) => `translate(0,${y(row.label)})`)
    .each(function (row) {
      const rowGroup = d3.select(this);
      const clipId = `${clipIdPrefix}-${row.label.toLowerCase()}`;

      defs
        .append("clipPath")
        .attr("id", clipId)
        .append("rect")
        .attr("width", innerWidth)
        .attr("height", y.bandwidth())
        .attr("rx", rowRadius)
        .attr("ry", rowRadius);

      rowGroup
        .append("rect")
        .attr("class", "audience-stack-track")
        .attr("width", innerWidth)
        .attr("height", y.bandwidth())
        .attr("rx", rowRadius)
        .attr("ry", rowRadius)
        .attr("fill", "rgba(17, 26, 56, 0.56)");

      rowGroup
        .append("g")
        .attr("clip-path", `url(#${clipId})`)
        .selectAll("rect")
        .data(
          row.segments.map((segment) => ({
            ...segment,
            rowLabel: row.label,
            rowTotal: row.total,
            rowIsSelected: row.isSelected,
          }))
        )
        .join("rect")
        .attr("class", (segment) =>
          `audience-stack-segment audience-policy-stack ${segment.rowIsSelected ? "is-selected" : ""}`.trim()
        )
        .attr("data-hover-key", (segment) => segment.rowLabel)
        .attr("x", (segment) => x(segment.start))
        .attr("y", 0)
        .attr("width", (segment) => Math.max(1, x(segment.end) - x(segment.start)))
        .attr("height", y.bandwidth())
        .attr("fill", (segment) => segment.color);
    });

  styleAxis(g.append("g").call(d3.axisLeft(y).tickSize(0)));
  bindAudienceTooltip(g.selectAll(".audience-stack-segment"), tooltipFormatter);
  bindAudienceGroupedHover(container, ".audience-policy-stack");
}

// Paired-year comparison chart.
function renderDumbbellChart(container, rows, tooltipFormatter) {
  const { g, innerWidth, innerHeight } = createChartSvg(container, 320, {
    top: 24,
    right: 30,
    bottom: 30,
    left: 76,
  });
  const extent = d3.extent(rows.flatMap((row) => [row.start, row.end]));
  const x = d3.scaleLinear().domain([Math.min(0, extent[0] || 0), extent[1] || 1]).nice().range([0, innerWidth]);
  const y = d3.scaleBand().domain(rows.map((row) => row.label)).range([0, innerHeight]).padding(0.32);

  const lines = g.selectAll(".audience-dumbbell-line")
    .data(rows)
    .join("line")
    .attr("class", (row) =>
      `audience-dumbbell-line audience-policy-dumbbell ${row.isSelected || row.isSignal ? "is-selected" : ""}`.trim()
    )
    .attr("data-hover-key", (row) => row.label)
    .attr("x1", (row) => x(row.start))
    .attr("x2", (row) => x(row.end))
    .attr("y1", (row) => y(row.label) + y.bandwidth() / 2)
    .attr("y2", (row) => y(row.label) + y.bandwidth() / 2)
    .attr("stroke", CHART_COLORS.muted)
    .attr("stroke-width", 2);

  const starts = g.selectAll(".audience-dumbbell-start")
    .data(rows)
    .join("circle")
    .attr("class", (row) =>
      `audience-dumbbell-start audience-policy-dumbbell ${row.isSelected ? "is-selected" : ""}`.trim()
    )
    .attr("data-hover-key", (row) => row.label)
    .attr("cx", (row) => x(row.start))
    .attr("cy", (row) => y(row.label) + y.bandwidth() / 2)
    .attr("r", 5)
    .attr("fill", CHART_COLORS.muted);

  const ends = g.selectAll(".audience-dumbbell-end")
    .data(rows)
    .join("circle")
    .attr("class", (row) =>
      `audience-dumbbell-end audience-policy-dumbbell ${row.isSelected || row.isSignal ? "is-selected" : ""}`.trim()
    )
    .attr("data-hover-key", (row) => row.label)
    .attr("cx", (row) => x(row.end))
    .attr("cy", (row) => y(row.label) + y.bandwidth() / 2)
    .attr("r", 5.5)
    .attr("fill", CHART_COLORS.cyan);

  bindAudienceTooltip(lines, tooltipFormatter);
  bindAudienceTooltip(starts, tooltipFormatter);
  bindAudienceTooltip(ends, tooltipFormatter);
  bindAudienceGroupedHover(container, ".audience-policy-dumbbell");

  styleAxis(
    g.append("g")
      .attr("transform", `translate(0,${innerHeight})`)
      .call(d3.axisBottom(x).ticks(5))
  );
  styleAxis(g.append("g").call(d3.axisLeft(y).tickSize(0)));
}

// Signed growth bars.
function renderChangeBarChart(container, rows, valueFormatter, tooltipFormatter) {
  const { g, innerWidth, innerHeight } = createChartSvg(container, 300, {
    top: 24,
    right: 36,
    bottom: 26,
    left: 112,
  });
  const extent = d3.extent(rows, (row) => row.value);
  const x = d3.scaleLinear().domain([Math.min(0, extent[0] || 0), extent[1] || 1]).nice().range([0, innerWidth]);
  const y = d3.scaleBand().domain(rows.map((row) => row.label)).range([0, innerHeight]).padding(0.22);

  g.append("line")
    .attr("x1", x(0))
    .attr("x2", x(0))
    .attr("y1", 0)
    .attr("y2", innerHeight)
    .attr("stroke", CHART_COLORS.grid);

  const bars = g.selectAll(".audience-change-bar")
    .data(rows)
    .join("rect")
    .attr("class", (row) =>
      `audience-change-bar ${row.isSignal ? "is-selected" : ""}`.trim()
    )
    .attr("x", (row) => Math.min(x(0), x(row.value)))
    .attr("y", (row) => y(row.label))
    .attr("width", (row) => Math.abs(x(row.value) - x(0)))
    .attr("height", y.bandwidth())
    .attr("rx", 9)
    .attr("fill", (row) => (row.value >= 0 ? CHART_COLORS.cyan : CHART_COLORS.orange));
  bindAudienceTooltip(bars, tooltipFormatter);

  g.selectAll(".audience-change-label")
    .data(rows)
    .join("text")
    .attr("x", (row) => x(row.value) + (row.value >= 0 ? 8 : -8))
    .attr("y", (row) => y(row.label) + y.bandwidth() / 2 + 4)
    .attr("text-anchor", (row) => (row.value >= 0 ? "start" : "end"))
    .attr("fill", "rgba(234, 242, 255, 0.92)")
    .attr("font-size", 13)
    .text((row) =>
      typeof valueFormatter === "function" ? valueFormatter(row.value, row) : `${row.value.toFixed(0)}`
    );

  styleAxis(g.append("g").call(d3.axisLeft(y).tickSize(0)));
}

// Indexed dual-line chart.
function renderIndexedLineChart(container, rows, tooltipFormatter) {
  const { g, innerWidth, innerHeight, svg } = createChartSvg(container, 320, {
    top: 24,
    right: 20,
    bottom: 36,
    left: 48,
  });
  const x = d3.scaleLinear().domain(d3.extent(rows, (row) => row.year)).range([0, innerWidth]);
  const y = d3
    .scaleLinear()
    .domain([0, d3.max(rows.flatMap((row) => [row.testsIndex, row.positivesIndex])) || 100])
    .nice()
    .range([innerHeight, 0]);

  const line = (accessor) =>
    d3
      .line()
      .x((row) => x(row.year))
      .y((row) => y(accessor(row)))
      .curve(d3.curveMonotoneX);

  g.append("g")
    .call(d3.axisLeft(y).ticks(5).tickSize(-innerWidth))
    .call(styleAxis);

  g.append("path")
    .datum(rows)
    .attr("class", "audience-index-line audience-index-line--tests")
    .attr("fill", "none")
    .attr("stroke", CHART_COLORS.blue)
    .attr("stroke-width", 3)
    .attr("d", line((row) => row.testsIndex));

  g.append("path")
    .datum(rows)
    .attr("class", "audience-index-line audience-index-line--positives")
    .attr("fill", "none")
    .attr("stroke", CHART_COLORS.cyan)
    .attr("stroke-width", 3)
    .attr("d", line((row) => row.positivesIndex));

  const pointGroups = g
    .selectAll(".audience-index-point-group")
    .data(rows)
    .join("g")
    .attr("class", (row) =>
      `audience-index-point-group ${row.isSignal ? "is-selected" : ""}`.trim()
    );

  pointGroups
    .append("circle")
    .attr("class", "audience-index-point audience-index-point--tests")
    .attr("cx", (row) => x(row.year))
    .attr("cy", (row) => y(row.testsIndex))
    .attr("r", (row) => (row.isSignal ? 5.2 : 4))
    .attr("fill", CHART_COLORS.blue);

  pointGroups
    .append("circle")
    .attr("class", "audience-index-point audience-index-point--positives")
    .attr("cx", (row) => x(row.year))
    .attr("cy", (row) => y(row.positivesIndex))
    .attr("r", (row) => (row.isSignal ? 5.2 : 4))
    .attr("fill", CHART_COLORS.cyan);

  pointGroups
    .append("circle")
    .attr("class", "audience-index-hit")
    .attr("cx", (row) => x(row.year))
    .attr("cy", (row) => (y(row.testsIndex) + y(row.positivesIndex)) / 2)
    .attr("r", 18)
    .attr("fill", "transparent");

  bindAudienceTooltip(pointGroups.selectAll(".audience-index-hit"), tooltipFormatter);
  bindAudienceGroupedHover(container, ".audience-index-hit", ".audience-index-point-group");

  styleAxis(
    g.append("g")
      .attr("transform", `translate(0,${innerHeight})`)
      .call(d3.axisBottom(x).ticks(Math.min(8, rows.length)).tickFormat(d3.format("d")))
  );

  svg.append("text").attr("class", "audience-chart-label").attr("x", 18).attr("y", 16).text("Tests");
  svg
    .append("text")
    .attr("class", "audience-chart-label")
    .attr("x", 84)
    .attr("y", 16)
    .attr("fill", CHART_COLORS.cyan)
    .text("Positives");
}

// Compact heatmap.
function renderAudienceHeatmap(container, rows, tooltipFormatter) {
  const matrixRows = AGE_ORDER;
  const matrixCols = LOCATION_ORDER.map((location) => location.replace(" Australia", ""));
  const rowMap = new Map(rows.map((row) => [makeKey(row.ageGroup, row.locationShort), row]));
  const matrix = matrixRows.flatMap((ageGroup) =>
    matrixCols.map((locationShort) => ({
      ...(rowMap.get(makeKey(ageGroup, locationShort)) || {
        ageGroup,
        locationShort,
        value: 0,
      }),
    }))
  );

  const { g, innerWidth, innerHeight } = createChartSvg(container, 340, {
    top: 76,
    right: 18,
    bottom: 18,
    left: 112,
  });
  const x = d3.scaleBand().domain(matrixCols).range([0, innerWidth]).padding(0.08);
  const y = d3.scaleBand().domain(matrixRows).range([0, innerHeight]).padding(0.08);
  const color = d3
    .scaleSequential()
    .domain([0, d3.max(matrix, (row) => row.value) || 1])
    .interpolator(d3.interpolateRgbBasis(["#0d1735", "#355fa8", "#73d2ff", "#d65baa"]));

  const cells = g.selectAll(".audience-heatmap-cell")
    .data(matrix)
    .join("rect")
    .attr("class", (row) =>
      `audience-heatmap-cell ${row.isSignal ? "is-selected" : ""}`.trim()
    )
    .attr("x", (row) => x(row.locationShort))
    .attr("y", (row) => y(row.ageGroup))
    .attr("width", x.bandwidth())
    .attr("height", y.bandwidth())
    .attr("rx", 8)
    .attr("fill", (row) => color(row.value));

  bindAudienceTooltip(cells, tooltipFormatter);

  styleAxis(g.append("g").call(d3.axisLeft(y).tickSize(0)));

  const topAxis = g.append("g").call(d3.axisTop(x).tickSize(0));
  topAxis.selectAll("text").call(wrapHeatmapLabels);
  styleAxis(topAxis);
}

// Bubble matrix for pair strength.
function renderBubbleMatrix(container, rows, tooltipFormatter) {
  const labels = MAIN_DRUG_KEYS.map(labelCase);
  const { g, innerWidth, innerHeight } = createChartSvg(container, 330, {
    top: 46,
    right: 20,
    bottom: 24,
    left: 128,
  });
  const x = d3.scaleBand().domain(labels).range([0, innerWidth]).padding(0.18);
  const y = d3.scaleBand().domain(labels).range([0, innerHeight]).padding(0.18);
  const radius = d3
    .scaleSqrt()
    .domain([0, d3.max(rows, (row) => row.value) || 1])
    .range([0, Math.min(x.bandwidth(), y.bandwidth()) / 2]);

  const backgrounds = g.selectAll(".audience-bubble-bg")
    .data(labels.flatMap((xLabel) => labels.map((yLabel) => ({ xLabel, yLabel }))))
    .join("rect")
    .attr("class", "audience-bubble-bg")
    .attr("x", (row) => x(row.xLabel))
    .attr("y", (row) => y(row.yLabel))
    .attr("width", x.bandwidth())
    .attr("height", y.bandwidth())
    .attr("rx", 8)
    .attr("fill", CHART_COLORS.surface)
    .attr("stroke", CHART_COLORS.grid);

  const bubbles = g.selectAll(".audience-bubble")
    .data(rows)
    .join("circle")
    .attr("class", (row) =>
      `audience-bubble ${row.isSignal ? "is-selected" : ""}`.trim()
    )
    .attr("cx", (row) => x(row.x) + x.bandwidth() / 2)
    .attr("cy", (row) => y(row.y) + y.bandwidth() / 2)
    .attr("r", (row) => radius(row.value))
    .attr("fill", CHART_COLORS.cyan)
    .attr("opacity", (row) => (row.x === row.y ? 0.9 : 0.55));

  bindAudienceTooltip(bubbles, tooltipFormatter);
  bindAudienceGroupedHover(container, ".audience-bubble", ".audience-bubble");

  styleAxis(
    g.append("g")
      .attr("transform", `translate(0,${innerHeight})`)
      .call(d3.axisBottom(x).tickSize(0))
  );
  styleAxis(g.append("g").call(d3.axisLeft(y).tickSize(0)));
}

// Scatter for intensity vs yield.
function renderScatterChart(container, rows, tooltipFormatter) {
  const { g, innerWidth, innerHeight, svg } = createChartSvg(container, 330, {
    top: 28,
    right: 22,
    bottom: 48,
    left: 66,
  });
  const xMax = d3.max(rows, (row) => row.testsPer10k) || 1;
  const yMax = d3.max(rows, (row) => row.positiveBurdenPer10k) || 1;
  const x = d3
    .scaleLinear()
    .domain([0, xMax])
    .nice()
    .range([0, innerWidth]);
  const y = d3
    .scaleSymlog()
    .constant(Math.max(2, yMax / 18))
    .domain([0, yMax])
    .range([innerHeight, 0]);
  const bubbleRadius = d3
    .scaleSqrt()
    .domain(d3.extent(rows, (row) => row.tests))
    .range([6, 16]);
  const bubbleColor = d3
    .scaleSequential()
    .domain([0, yMax || 1])
    .interpolator(d3.interpolateRgbBasis(["#615d88", "#9367ff", "#53d7ff"]));
  const medianTestsPer10k = d3.median(rows, (row) => row.testsPer10k) || 0;
  const medianBurdenPer10k = d3.median(rows, (row) => row.positiveBurdenPer10k) || 0;
  const yTickValues = [0, 10, 25, 50, 100, 200, 400, 600].filter((value) => value <= yMax * 1.05);

  g.append("g")
    .call(
      d3
        .axisLeft(y)
        .tickValues(yTickValues.length ? yTickValues : [0, yMax])
        .tickSize(-innerWidth)
        .tickFormat((value) => formatNumber(value, 0))
    )
    .call(styleAxis);

  g.append("line")
    .attr("class", "audience-reference-line")
    .attr("x1", x(medianTestsPer10k))
    .attr("x2", x(medianTestsPer10k))
    .attr("y1", 0)
    .attr("y2", innerHeight)
    .attr("stroke", "rgba(142, 164, 200, 0.22)")
    .attr("stroke-width", 1.2)
    .attr("stroke-dasharray", "4 5");

  g.append("line")
    .attr("class", "audience-reference-line")
    .attr("x1", 0)
    .attr("x2", innerWidth)
    .attr("y1", y(medianBurdenPer10k))
    .attr("y2", y(medianBurdenPer10k))
    .attr("stroke", "rgba(142, 164, 200, 0.22)")
    .attr("stroke-width", 1.2)
    .attr("stroke-dasharray", "4 5");

  const getPointX = (row) => x(row.testsPer10k);
  const getPointY = (row) => y(row.positiveBurdenPer10k);
  const getLabelX = (row) => {
    const pointX = getPointX(row);
    if (pointX < 24) {
      return pointX + 11;
    }
    return pointX + 9;
  };
  const getLabelY = (row) => {
    const pointY = getPointY(row);
    if (pointY < 18) {
      return pointY + 14;
    }
    if (pointY > innerHeight - 12) {
      return pointY - 8;
    }
    return pointY + 4;
  };
  const shouldShowLabel = (row) => row.isSignal || row.isHighTesting || row.isHighBurden;

  const points = g.selectAll(".audience-point")
    .data(rows)
    .join("circle")
    .attr("class", (row) =>
      `audience-point ${(row.isSignal || row.isHighTesting || row.isHighBurden) ? "is-selected" : ""}`.trim()
    )
    .attr("cx", getPointX)
    .attr("cy", getPointY)
    .attr("r", (row) => bubbleRadius(row.tests))
    .attr("fill", (row) => bubbleColor(row.positiveBurdenPer10k))
    .attr("opacity", 0.88);

  const labels = g.selectAll(".audience-point-label")
    .data(rows.filter(shouldShowLabel))
    .join("text")
    .attr("class", (row) =>
      `audience-point-label ${(row.isSignal || row.isHighTesting || row.isHighBurden) ? "is-selected" : ""}`.trim()
    )
    .attr("x", getLabelX)
    .attr("y", getLabelY)
    .attr("fill", CHART_COLORS.axis)
    .attr("font-size", 13)
    .text((row) => row.label);

  bindAudienceTooltip(points, tooltipFormatter);
  bindAudienceGroupedHover(container, ".audience-point", ".audience-point, .audience-point-label");

  styleAxis(
    g.append("g")
      .attr("transform", `translate(0,${innerHeight})`)
      .call(d3.axisBottom(x).ticks(5))
  );

  svg
    .append("text")
    .attr("class", "audience-chart-label")
    .attr("x", 18)
    .attr("y", 16)
    .text("Positive cases per 10k");

  svg
    .append("text")
    .attr("class", "audience-chart-label")
    .attr("x", innerWidth / 2 + 66)
    .attr("y", 322)
    .attr("text-anchor", "middle")
    .text("Tests per 10k residents");
}

// Generic horizontal bars.
function renderHorizontalBarChart(
  container,
  rows,
  valueFormatter,
  highlightAccessor,
  tooltipFormatter
) {
  const { g, innerWidth, innerHeight, svg, height } = createChartSvg(
    container,
    Math.max(300, rows.length * 32 + 92),
    {
      top: 24,
      right: 84,
      bottom: 54,
      left: 108,
    }
  );
  const x = d3
    .scaleLinear()
    .domain([0, d3.max(rows, (row) => row.value) || 1])
    .nice()
    .range([0, innerWidth]);
  const y = d3.scaleBand().domain(rows.map((row) => row.label)).range([0, innerHeight]).padding(0.22);

  g.append("g")
    .attr("class", "audience-grid")
    .call(d3.axisBottom(x).ticks(5).tickSize(innerHeight).tickFormat(""))
    .call((selection) => {
      selection.attr("transform", "translate(0,0)");
      selection.select(".domain").remove();
      selection
        .selectAll("line")
        .attr("stroke", CHART_COLORS.grid)
        .attr("stroke-dasharray", "0");
    });

  g.selectAll(".audience-hbar")
    .data(rows)
    .join("path")
    .attr("class", "audience-hbar")
    .attr("d", (row) =>
      buildRightRoundedBarPath(0, y(row.label), x(row.value), y.bandwidth(), 10)
    )
    .attr("fill", (row) =>
      highlightAccessor?.(row) ? CHART_COLORS.cyan : "rgba(142, 164, 200, 0.32)"
    );
  bindAudienceTooltip(g.selectAll(".audience-hbar"), tooltipFormatter);

  g.selectAll(".audience-hbar-label")
    .data(rows)
    .join("text")
    .attr("x", (row) => x(row.value) + 8)
    .attr("y", (row) => y(row.label) + y.bandwidth() / 2 + 4)
    .attr("fill", "rgba(234, 242, 255, 0.92)")
    .attr("font-size", 13)
    .text((row) =>
      typeof valueFormatter === "function"
        ? valueFormatter(row.value, row)
        : formatNumber(Math.round(row.value))
    );

  styleAxis(
    g.append("g")
      .attr("class", "audience-horizontal-axis audience-horizontal-axis--x")
      .attr("transform", `translate(0,${innerHeight})`)
      .call(d3.axisBottom(x).ticks(5))
  );
  styleAxis(
    g.append("g")
      .attr("class", "audience-horizontal-axis audience-horizontal-axis--y")
      .call(d3.axisLeft(y).tickSize(0))
  );

  svg
    .append("text")
    .attr("class", "audience-chart-label")
    .attr("x", 18)
    .attr("y", height / 2)
    .attr("transform", `rotate(-90, 18, ${height / 2})`)
    .text("State");

  svg
    .append("text")
    .attr("class", "audience-chart-label")
    .attr("x", 108 + innerWidth / 2)
    .attr("y", height - 10)
    .attr("text-anchor", "middle")
    .text("Positive cases");
}

function buildRightRoundedBarPath(x, y, width, height, radius) {
  const safeWidth = Math.max(0, width);
  const safeHeight = Math.max(0, height);
  const safeRadius = Math.max(
    0,
    Math.min(radius, safeHeight / 2, safeWidth)
  );
  const rightX = x + safeWidth;
  const bottomY = y + safeHeight;

  if (safeWidth <= 0 || safeHeight <= 0) {
    return `M ${x} ${y} Z`;
  }

  if (safeRadius <= 0) {
    return `M ${x} ${y} H ${rightX} V ${bottomY} H ${x} Z`;
  }

  return [
    `M ${x} ${y}`,
    `H ${rightX - safeRadius}`,
    `Q ${rightX} ${y} ${rightX} ${y + safeRadius}`,
    `V ${bottomY - safeRadius}`,
    `Q ${rightX} ${bottomY} ${rightX - safeRadius} ${bottomY}`,
    `H ${x}`,
    "Z",
  ].join(" ");
}

// Donut for mix or positive share.
function renderDonutChart(container, rows, centerLabel, tooltipFormatter) {
  const { g, width, height } = createChartSvg(container, 300, {
    top: 12,
    right: 12,
    bottom: 12,
    left: 12,
  });
  const radius = Math.min(width, height) / 2 - 26;
  const donutGroup = g.attr("transform", `translate(${width / 2 - 12},${height / 2 - 12})`);
  const color = d3
    .scaleOrdinal()
    .domain(rows.map((row) => row.label))
    .range([CHART_COLORS.cyan, CHART_COLORS.blue, CHART_COLORS.violet, CHART_COLORS.teal, CHART_COLORS.orange, CHART_COLORS.gold]);
  const pie = d3.pie().sort(null).value((row) => row.value);
  const arc = d3.arc().innerRadius(radius * 0.58).outerRadius(radius);

  donutGroup.selectAll("path")
    .data(pie(rows))
    .join("path")
    .attr("class", "audience-donut-segment")
    .attr("d", arc)
    .attr("fill", (row) => color(row.data.label))
    .attr("stroke", "#050816")
    .attr("stroke-width", 2);
  bindAudienceTooltip(
    donutGroup.selectAll(".audience-donut-segment"),
    (row) => tooltipFormatter?.(row.data)
  );

  donutGroup
    .append("text")
    .attr("class", "audience-donut-text")
    .attr("text-anchor", "middle")
    .attr("y", -2)
    .text(centerLabel);

  donutGroup
    .append("text")
    .attr("class", "audience-donut-subtext")
    .attr("text-anchor", "middle")
    .attr("y", 20)
    .text(rows[0]?.label || "");
}

// Ten-block plain-language rows.
function renderWaffleRows(container, rows, tooltipFormatter) {
  container.innerHTML = `
    <div class="audience-waffle-list">
      ${rows
        .map(
          (row) => `
            <div class="audience-waffle-row">
              <div class="audience-waffle-copy">
                <strong>${row.label}</strong>
                <span>${row.shareLabel}</span>
              </div>
              <div class="audience-waffle-grid">
                ${Array.from({ length: 10 }, (_, index) => {
                  const isActive = index < row.blocks;
                  return `<span class="audience-waffle-cell ${isActive ? "is-active" : ""}"></span>`;
                }).join("")}
              </div>
            </div>
          `
        )
        .join("")}
    </div>
  `;

  bindAudienceTooltipNodes(
    Array.from(container.querySelectorAll(".audience-waffle-row")),
    tooltipFormatter,
    rows
  );
}

// Flow-style national outcome strip.
function renderOutcomeFlowChart(container, rows, tooltipFormatter) {
  const total = d3.sum(rows, (row) => row.value) || 1;
  container.innerHTML = `
    <div class="audience-flow-chart">
      <div class="audience-flow-track">
        ${rows
          .map(
            (row) => `
              <span
                class="audience-flow-segment"
                style="width:${(row.value / total) * 100}%; background:${row.color};"
              ></span>
            `
          )
          .join("")}
      </div>
      <div class="audience-flow-grid">
        ${rows
          .map(
            (row) => `
              <article class="audience-flow-card">
                <p>${row.label}</p>
                <strong>${formatNumber(row.value)}</strong>
                <span>${formatPercent(row.value / total)}</span>
              </article>
            `
          )
        .join("")}
      </div>
    </div>
  `;

  bindAudienceTooltipNodes(
    Array.from(container.querySelectorAll(".audience-flow-segment")),
    tooltipFormatter,
    rows
  );
  bindAudienceTooltipNodes(
    Array.from(container.querySelectorAll(".audience-flow-card")),
    tooltipFormatter,
    rows
  );
}

// Heatmap top labels need wrapping.
function wrapHeatmapLabels(selection) {
  selection.each(function (value) {
    const text = d3.select(this);
    const words = String(value).split(" ");
    text.text(null).attr("dy", 0);
    words.forEach((word, index) => {
      text
        .append("tspan")
        .attr("x", 0)
        .attr("dy", index === 0 ? 0 : 12)
        .text(word);
    });
  });
}

// Prefer detailed rows when they exist.
function resolveGroupRows(rows) {
  if (!rows.length) {
    return [];
  }

  const detailRows = rows.filter((row) => row.ageGroup !== "All ages");
  return detailRows.length ? detailRows : rows;
}

function normalizeAge(ageGroup) {
  return AGE_ORDER.includes(ageGroup) ? ageGroup : "Unknown";
}

function normalizeLocation(location) {
  return LOCATION_ORDER.includes(location) ? location : "Unknown";
}

// Formatting helpers.
function formatPercent(value) {
  return d3.format(".1%")(value || 0);
}

function formatSignedPercent(value) {
  const absolute = d3.format(".0%")(Math.abs(value || 0));
  return `${(value || 0) >= 0 ? "+" : "-"}${absolute}`;
}

function formatNumber(value, digits = 0) {
  return digits > 0
    ? d3.format(`,.${digits}f`)(value || 0)
    : d3.format(",")(Math.round(value || 0));
}

function formatSignedNumber(value, digits = 0) {
  return `${(value || 0) >= 0 ? "+" : "-"}${formatNumber(Math.abs(value || 0), digits)}`;
}

function formatCompact(value) {
  return d3.format(".3s")(value || 0).replace("G", "B");
}

function labelCase(value) {
  return String(value)
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

function ordinal(value) {
  const remainderTen = value % 10;
  const remainderHundred = value % 100;

  if (remainderTen === 1 && remainderHundred !== 11) {
    return `${value}st`;
  }

  if (remainderTen === 2 && remainderHundred !== 12) {
    return `${value}nd`;
  }

  if (remainderTen === 3 && remainderHundred !== 13) {
    return `${value}rd`;
  }

  return `${value}th`;
}

function makeKey(...parts) {
  return parts.join("|");
}

function toNumber(value) {
  return +String(value || 0).replace(/,/g, "");
}
