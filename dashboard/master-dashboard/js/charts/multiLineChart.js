// File: master-dashboard/js/charts/multiLineChart.js
import {
  COLORS,
  JURISDICTION_COLORS,
} from "../../../shared/js/utils/constants.js";
import {
  animateStrokeDraw,
  createChartTransition,
  formatCompact,
  formatNumber,
  formatPercent,
  measure,
  renderEmptyState,
  resetSvg,
} from "../../../shared/js/charts/chartUtils.js";
import {
  attachJurisdictionInteractions,
  tagJurisdictionSelection,
} from "../interactions/dashboardInteractions.js";

const MULTILINE_FALLBACK_HEIGHT = 330;

export function renderMultiLineChart(selector, series, options) {
  const root = d3.select(selector);
  const seriesWithValues = series
    .map((entry) => ({
      ...entry,
      values: entry.values.filter((value) => value[options.metric] !== null),
    }))
    .filter((entry) => entry.values.length);

  if (!series.length || !seriesWithValues.length) {
    renderEmptyState(root, options.emptyMessage);
    return;
  }

  const years = series[0].values.map((d) => d.year);
  const visibleValues = seriesWithValues.flatMap((entry) => entry.values.map((value) => value[options.metric]));
  const { width, height } = measure(root.node(), MULTILINE_FALLBACK_HEIGHT);
  const svg = resetSvg(root, width, height);
  const margin = { top: 26, right: 80, bottom: 40, left: 62 };
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
  const metricKey = options.metric;
  const transition = createChartTransition();

  const x = d3.scalePoint().domain(years).range([0, innerWidth]).padding(0.24);
  const y = d3
    .scaleLinear()
    .domain([0, d3.max(visibleValues) || (metricKey === "count" ? 1 : 0.1)])
    .nice()
    .range([innerHeight, 0]);

  g.append("g")
    .attr("class", "grid")
    .call(d3.axisLeft(y).tickSize(-innerWidth).tickFormat(""))
    .selectAll("line")
    .attr("stroke", COLORS.grid);

  const line = d3
    .line()
    .defined((d) => d[metricKey] !== null)
    .x((d) => x(d.year))
    .y((d) => y(d[metricKey]))
    .curve(d3.curveMonotoneX);

  const groups = g
    .selectAll(".jurisdiction-line")
    .data(seriesWithValues)
    .join("g");

  const paths = groups
    .append("path")
    .attr("fill", "none")
    .attr("stroke", (d) => JURISDICTION_COLORS[d.jurisdiction] || COLORS.fallbackSeries)
    .attr("stroke-width", 2.6)
    .attr("d", (d) => line(d.values));

  animateStrokeDraw(paths);

  attachJurisdictionInteractions(paths, {
    jurisdictionAccessor: (d) => d.jurisdiction,
    tooltipAccessor: (d) => {
      const latest = d.values[d.values.length - 1];
      return `<strong>${d.jurisdiction}</strong><br>${latest.year}: ${
        metricKey === "count"
          ? `${formatNumber(latest.count)} positive cases`
          : `${formatPercent(latest.rate)} positive rate`
      }`;
    },
    isInteractive: false,
  });

  const circles = groups
    .selectAll("circle")
    .data((d) => d.values.map((value) => ({ ...value, jurisdiction: d.jurisdiction })))
    .join("circle")
    .attr("cx", (d) => x(d.year))
    .attr("cy", innerHeight)
    .attr("r", 2.8)
    .attr("fill", (d) => JURISDICTION_COLORS[d.jurisdiction] || COLORS.fallbackSeries)
    .attr("opacity", 0);

  circles
    .transition(transition)
    .attr("cy", (d) => y(d[metricKey]))
    .attr("opacity", 1);

  attachJurisdictionInteractions(circles, {
    jurisdictionAccessor: (d) => d.jurisdiction,
    tooltipAccessor: (d) =>
      `<strong>${d.jurisdiction} ${d.year}</strong><br>${
        metricKey === "count"
          ? `${formatNumber(d.count)} positive cases`
          : `${formatPercent(d.rate)} positive rate`
      }`,
    isInteractive: false,
  });

  const endLabels = g
    .selectAll(".line-end-label")
    .data(
      seriesWithValues.map((d) => ({
        jurisdiction: d.jurisdiction,
        value: d.values[d.values.length - 1],
      }))
    )
    .join("text")
    .attr("class", "chart-label")
    .attr("x", (d) => x(d.value.year) + 8)
    .attr("y", (d) => y(d.value[metricKey]) + 4)
    .attr("fill", (d) => JURISDICTION_COLORS[d.jurisdiction] || COLORS.fallbackText)
    .text((d) => d.jurisdiction)
    .attr("opacity", 0);

  endLabels.transition(transition).attr("opacity", 1);

  tagJurisdictionSelection(endLabels, (d) => d.jurisdiction);

  g.append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(
      d3.axisBottom(x).tickValues(
        years.filter((year, index) => index === 0 || index === years.length - 1 || index % 2 === 0)
      )
    );

  g.append("g")
    .attr("class", "axis")
    .call(
      d3
        .axisLeft(y)
        .ticks(5)
        .tickFormat(metricKey === "count" ? formatCompact : d3.format(".0%"))
    );
}
