// File: master-dashboard/js/charts/sidebysidebar.js
import { COLORS } from "../../../shared/js/utils/constants.js";
import {
  createChartTransition,
  measure,
  renderEmptyState,
  resetSvg,
} from "../../../shared/js/charts/chartUtils.js";
import {
  attachJurisdictionInteractions,
  tagJurisdictionSelection,
} from "../interactions/dashboardInteractions.js";

const RATE_BAR_FALLBACK_HEIGHT = 330;
const RATE_BAR_DOMAIN_PADDING = 1.14;
const OVERFLOW_LABEL_INSET = 10;
const formatRoundedRate = (value) => Math.round(value).toString();

export function renderSideBySideBarChart(selector, data, options) {
  const root = d3.select(selector);
  if (!data.length) {
    renderEmptyState(root, options.emptyMessage);
    return;
  }

  const max = d3.max(data.flatMap((d) => [d.rate2023, d.rate2024])) || 1;
  const { width, height } = measure(
    root.node(),
    Math.max(RATE_BAR_FALLBACK_HEIGHT, data.length * 38 + 112)
  );
  const svg = resetSvg(root, width, height);
  const margin = { top: 42, right: 58, bottom: 34, left: 80 };
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
  const transition = createChartTransition();

  const scaleMax = options.maxDomain || max * RATE_BAR_DOMAIN_PADDING;
  const x = d3
    .scaleLinear()
    .domain([-scaleMax, scaleMax])
    .nice()
    .range([0, innerWidth])
    .clamp(true);
  const y = d3.scaleBand().domain(data.map((d) => d.jurisdiction)).range([0, innerHeight]).padding(0.24);

  g.append("g")
    .attr("class", "grid")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(
      d3
        .axisBottom(x)
        .ticks(6)
        .tickFormat("")
        .tickSize(-innerHeight)
    )
    .selectAll("line")
    .attr("stroke", COLORS.grid);

  g.append("line")
    .attr("x1", x(0))
    .attr("x2", x(0))
    .attr("y1", 0)
    .attr("y2", innerHeight)
    .attr("stroke", COLORS.axisLine)
    .attr("stroke-width", 1.2);

  const leftBars = g
    .selectAll(".left-bar")
    .data(data)
    .join("rect")
    .attr("x", x(0))
    .attr("y", (d) => y(d.jurisdiction))
    .attr("width", 0)
    .attr("height", y.bandwidth())
    .attr("rx", 8)
    .attr("fill", COLORS.mirrorLeft);

  leftBars
    .transition(transition)
    .attr("x", (d) => x(-d.rate2023))
    .attr("width", (d) => Math.max(1, x(0) - x(-d.rate2023)));

  attachJurisdictionInteractions(leftBars, {
    jurisdictionAccessor: (d) => d.jurisdiction,
    tooltipAccessor: (d) =>
      `<strong>${d.jurisdiction}</strong><br>2023: ${formatRoundedRate(d.rate2023)} positive cases`,
    isInteractive: false,
  });

  const rightBars = g
    .selectAll(".right-bar")
    .data(data)
    .join("rect")
    .attr("x", x(0))
    .attr("y", (d) => y(d.jurisdiction))
    .attr("width", 0)
    .attr("height", y.bandwidth())
    .attr("rx", 8)
    .attr("fill", COLORS.mirrorRight);

  rightBars
    .transition(transition)
    .attr("width", (d) => Math.max(1, x(d.rate2024) - x(0)));

  attachJurisdictionInteractions(rightBars, {
    jurisdictionAccessor: (d) => d.jurisdiction,
    tooltipAccessor: (d) =>
      `<strong>${d.jurisdiction}</strong><br>2024: ${formatRoundedRate(d.rate2024)} positive cases`,
    isInteractive: false,
  });

  const leftLabels = g
    .selectAll(".left-bar-value")
    .data(data)
    .join("text")
    .attr("class", "chart-label bar-value-label")
    .attr("x", (d) =>
      d.rate2023 > scaleMax ? x(-scaleMax) + OVERFLOW_LABEL_INSET : x(-d.rate2023) - 8
    )
    .attr("y", (d) => y(d.jurisdiction) + y.bandwidth() / 2 + 4)
    .attr("text-anchor", (d) => (d.rate2023 > scaleMax ? "start" : "end"))
    .text((d) => formatRoundedRate(d.rate2023))
    .attr("opacity", 0);

  leftLabels.transition(transition).attr("opacity", 1);

  const rightLabels = g
    .selectAll(".right-bar-value")
    .data(data)
    .join("text")
    .attr("class", "chart-label bar-value-label")
    .attr("x", (d) =>
      d.rate2024 > scaleMax ? x(scaleMax) - OVERFLOW_LABEL_INSET : x(d.rate2024) + 8
    )
    .attr("y", (d) => y(d.jurisdiction) + y.bandwidth() / 2 + 4)
    .attr("text-anchor", (d) => (d.rate2024 > scaleMax ? "end" : "start"))
    .text((d) => formatRoundedRate(d.rate2024))
    .attr("opacity", 0);

  rightLabels.transition(transition).attr("opacity", 1);

  g.append("g").attr("class", "axis").call(d3.axisLeft(y).tickSize(0));

  g.append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(d3.axisBottom(x).ticks(6).tickFormat((d) => Math.abs(d).toFixed(0)));

  svg
    .append("text")
    .attr("class", "annotation")
    .attr("x", margin.left + x(-scaleMax / 2))
    .attr("y", 22)
    .attr("text-anchor", "middle")
    .text("2023");

  svg
    .append("text")
    .attr("class", "annotation")
    .attr("x", margin.left + x(scaleMax / 2))
    .attr("y", 22)
    .attr("text-anchor", "middle")
    .text("2024");

  tagJurisdictionSelection(g.selectAll(".axis .tick"), (d) => d);
}
