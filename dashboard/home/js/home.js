// File: home/js/home.js
import { renderHomeHeroComboChart } from "./charts/heroCombo/index.js";
import {
  DASHBOARD_LOADING_FLOW_SOURCES,
  persistDashboardLoadingFlow,
  shouldSkipDashboardLoadingHandoff,
} from "../../shared/js/utils/dashboardLoadingFlow.js";

const HOME_CHART_SELECTOR = "#home-hero-combo-chart";
const HOME_TOOLTIP_SELECTOR = "#home-chart-tooltip";
const HOME_FAQ_LINK_SELECTOR = ".home-faq-link";
const HOME_AUDIENCE_SCROLL_SELECTOR = "[data-home-audience-scroll]";
const HOME_AUDIENCE_TARGET_SELECTOR = "#audience-dashboards";
const HOME_SECTION_REVEAL_CLASS = "home-section-reveal";
const HOME_SECTION_REVEAL_MS = 760;
const HOME_MOTION_ITEM_CLASS = "home-motion-item";
const HOME_MOTION_VISIBLE_CLASS = "is-visible";
const HOME_MOTION_SOFTENED_CLASS = "is-softened";
const HOME_MOTION_SELECTOR = [
  ".home-hero",
  ".home-chart-card",
  ".home-info-card",
  ".home-note-card",
  ".home-faq-card",
  "#audience-dashboards",
].join(",");
const HOME_AUDIENCE_CARD_SELECTOR = ".audience-card";
const HOME_STAGGER_DELAY_MS = 80;
const HOME_REVEAL_THRESHOLD = 0;
const HOME_REVEAL_ROOT_MARGIN = "0px 0px -18% 0px";
const HOME_START_YEAR = 2008;
const HOME_END_YEAR = 2024;

const DATA_SOURCES = {
  allTests: "data/all_tests_conducted.csv",
  positiveBreath: "data/positive_breath_tests.csv",
  positiveDrug: "data/positive_drug_tests.csv",
};

const homeChartState = {
  rows: [],
  resizeObserver: null,
  resizeFrame: null,
  chartWidth: 0,
  revealTimer: null,
};

initHomeAnalytics();
initHomeDashboardLoadingHandoffs();
initHomeAudienceScroll();
initHomeScrollReveal();

async function initHomeAnalytics() {
  const chartNode = document.querySelector(HOME_CHART_SELECTOR);
  if (!chartNode) {
    return;
  }

  try {
    const [testRows, positiveBreathRows, positiveDrugRows] = await Promise.all([
      d3.csv(DATA_SOURCES.allTests, parseNumericRow),
      d3.csv(DATA_SOURCES.positiveBreath, parseNumericRow),
      d3.csv(DATA_SOURCES.positiveDrug, parseNumericRow),
    ]);

    homeChartState.rows = buildHomepageTrendRows(
      testRows,
      positiveBreathRows,
      positiveDrugRows
    );

    renderHomeHeroComboChart(
      HOME_CHART_SELECTOR,
      homeChartState.rows,
      HOME_TOOLTIP_SELECTOR
    );
    homeChartState.chartWidth = Math.round(chartNode.getBoundingClientRect().width || 0);
    observeHomeChartResize(chartNode);
  } catch (error) {
    console.error("Failed to render homepage analytics chart:", error);
    chartNode.innerHTML =
      '<div class="home-chart-empty">Unable to load homepage chart data.</div>';
  }
}

function parseNumericRow(row) {
  return {
    ...row,
    YEAR: +row.YEAR,
    COUNT: +row.COUNT || 0,
  };
}

function buildHomepageTrendRows(testRows, positiveBreathRows, positiveDrugRows) {
  const yearBuckets = new Map();
  for (let year = HOME_START_YEAR; year <= HOME_END_YEAR; year += 1) {
    yearBuckets.set(year, {
      year,
      breath: 0,
      drug: 0,
      total: 0,
      breathPositive: 0,
      drugPositive: 0,
      breathPositiveRate: 0,
      drugPositiveRate: 0,
    });
  }

  testRows.forEach((row) => {
    const bucket = yearBuckets.get(row.YEAR);
    if (!bucket) {
      return;
    }

    if (row.METRIC === "breath_tests_conducted") {
      bucket.breath += row.COUNT;
    }

    if (row.METRIC === "drug_tests_conducted") {
      bucket.drug += row.COUNT;
    }
  });

  positiveBreathRows.forEach((row) => {
    const bucket = yearBuckets.get(row.YEAR);
    if (bucket) {
      bucket.breathPositive += row.COUNT;
    }
  });

  positiveDrugRows.forEach((row) => {
    const bucket = yearBuckets.get(row.YEAR);
    if (bucket) {
      bucket.drugPositive += row.COUNT;
    }
  });

  return Array.from(yearBuckets.values()).map((bucket) => {
    const total = bucket.breath + bucket.drug;
    return {
      ...bucket,
      total,
      breathPositiveRate: bucket.breath
        ? (bucket.breathPositive / bucket.breath) * 100
        : 0,
      drugPositiveRate: bucket.drug
        ? (bucket.drugPositive / bucket.drug) * 100
        : 0,
    };
  });
}

function observeHomeChartResize(chartNode) {
  if (homeChartState.resizeObserver) {
    homeChartState.resizeObserver.disconnect();
  }

  if (!window.ResizeObserver) {
    window.addEventListener("resize", scheduleHomeChartRender);
    return;
  }

  homeChartState.resizeObserver = new ResizeObserver(() => {
    const nextWidth = Math.round(chartNode.getBoundingClientRect().width || 0);
    if (!nextWidth || nextWidth === homeChartState.chartWidth) {
      return;
    }

    homeChartState.chartWidth = nextWidth;
    scheduleHomeChartRender();
  });
  homeChartState.resizeObserver.observe(chartNode);
}

function scheduleHomeChartRender() {
  if (!homeChartState.rows.length) {
    return;
  }

  if (homeChartState.resizeFrame !== null) {
    window.cancelAnimationFrame(homeChartState.resizeFrame);
  }

  homeChartState.resizeFrame = window.requestAnimationFrame(() => {
    homeChartState.resizeFrame = null;
    renderHomeHeroComboChart(
      HOME_CHART_SELECTOR,
      homeChartState.rows,
      HOME_TOOLTIP_SELECTOR
    );
  });
}

function initHomeDashboardLoadingHandoffs() {
  const faqLinks = Array.from(document.querySelectorAll(HOME_FAQ_LINK_SELECTOR));
  const audienceLinks = Array.from(document.querySelectorAll(HOME_AUDIENCE_CARD_SELECTOR));

  faqLinks.forEach((link) => {
    link.addEventListener("click", (event) => {
      if (shouldSkipDashboardLoadingHandoff(event, link)) {
        return;
      }

      persistDashboardLoadingFlow(
        link.href,
        DASHBOARD_LOADING_FLOW_SOURCES.FAQ_LINK
      );
    });
  });

  audienceLinks.forEach((link) => {
    link.addEventListener("click", (event) => {
      if (shouldSkipDashboardLoadingHandoff(event, link)) {
        return;
      }

      persistDashboardLoadingFlow(
        link.href,
        DASHBOARD_LOADING_FLOW_SOURCES.HOME_AUDIENCE_LINK
      );
    });
  });
}

function initHomeAudienceScroll() {
  const trigger = document.querySelector(HOME_AUDIENCE_SCROLL_SELECTOR);
  const target = document.querySelector(HOME_AUDIENCE_TARGET_SELECTOR);

  if (!trigger || !target) {
    return;
  }

  trigger.addEventListener("click", (event) => {
    event.preventDefault();
    target.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
    playAudienceSectionReveal(target);
    window.history.replaceState(window.history.state, "", HOME_AUDIENCE_TARGET_SELECTOR);
  });
}

function playAudienceSectionReveal(target) {
  window.clearTimeout(homeChartState.revealTimer);
  target.classList.remove(HOME_SECTION_REVEAL_CLASS);

  window.requestAnimationFrame(() => {
    target.classList.add(HOME_SECTION_REVEAL_CLASS);
  });

  homeChartState.revealTimer = window.setTimeout(() => {
    target.classList.remove(HOME_SECTION_REVEAL_CLASS);
    homeChartState.revealTimer = null;
  }, HOME_SECTION_REVEAL_MS);
}

function initHomeScrollReveal() {
  const motionItems = Array.from(document.querySelectorAll(HOME_MOTION_SELECTOR));
  const audienceCards = Array.from(document.querySelectorAll(HOME_AUDIENCE_CARD_SELECTOR));
  if (!motionItems.length) {
    return;
  }

  const revealedItems = new WeakSet();

  motionItems.forEach((item) => {
    item.classList.add(HOME_MOTION_ITEM_CLASS);
  });

  audienceCards.forEach((card, index) => {
    card.classList.add(HOME_MOTION_ITEM_CLASS);
    card.style.setProperty("--home-motion-delay", `${index * HOME_STAGGER_DELAY_MS}ms`);
  });

  if (!window.IntersectionObserver) {
    motionItems.forEach((item) => item.classList.add(HOME_MOTION_VISIBLE_CLASS));
    audienceCards.forEach((card) => card.classList.add(HOME_MOTION_VISIBLE_CLASS));
    return;
  }

  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          revealedItems.add(entry.target);
          entry.target.classList.add(HOME_MOTION_VISIBLE_CLASS);
          entry.target.classList.remove(HOME_MOTION_SOFTENED_CLASS);
          if (entry.target.matches(HOME_AUDIENCE_TARGET_SELECTOR)) {
            audienceCards.forEach((card) => {
              revealedItems.add(card);
              card.classList.add(HOME_MOTION_VISIBLE_CLASS);
              card.classList.remove(HOME_MOTION_SOFTENED_CLASS);
            });
          }
          return;
        }

        if (revealedItems.has(entry.target)) {
          syncHomeMotionExitState(entry.target, entry);
          if (entry.target.matches(HOME_AUDIENCE_TARGET_SELECTOR)) {
            audienceCards.forEach((card) => {
              if (revealedItems.has(card)) {
                syncHomeMotionExitState(card, entry);
              }
            });
          }
        }
      });
    },
    {
      threshold: HOME_REVEAL_THRESHOLD,
      rootMargin: HOME_REVEAL_ROOT_MARGIN,
    }
  );

  motionItems.forEach((item) => revealObserver.observe(item));
}

function syncHomeMotionExitState(target, entry) {
  if (isHomeMotionTargetBelowViewport(entry)) {
    target.classList.add(HOME_MOTION_SOFTENED_CLASS);
    return;
  }

  target.classList.remove(HOME_MOTION_SOFTENED_CLASS);
}

function isHomeMotionTargetBelowViewport(entry) {
  const viewportBottom = entry.rootBounds?.bottom ?? window.innerHeight;
  return entry.boundingClientRect.top >= viewportBottom;
}
