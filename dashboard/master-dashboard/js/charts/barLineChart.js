// File: master-dashboard/js/charts/barLineChart.js
import { COLORS } from "../../../shared/js/utils/constants.js";
import {
  addLegend,
  animateStrokeDraw,
  createChartTransition,
  formatCompact,
  formatNumber,
  formatPercent,
  measure,
  renderEmptyState,
  resetSvg,
} from "../../../shared/js/charts/chartUtils.js";
import { attachTooltip } from "../interactions/dashboardInteractions.js";

const CHART_STATE_KEY = "__barLineChartState";
const MIN_TREND_HEIGHT = 320;
const MARGIN = { top: 28, right: 88, bottom: 72, left: 88 };
const X_AXIS_TITLE_OFFSET = 50;
const LEFT_AXIS_TITLE_OFFSET = 64;
const RIGHT_AXIS_TITLE_OFFSET = 68;
const INITIAL_ANIMATION_MS = 650;
const UPDATE_ANIMATION_MS = 260;

export function renderBarLineChart(selector, series, options) {
  const root = d3.select(selector);
  const metricKey = options.barMetric || "tests";
  const metricLabel = metricKey === "tests" ? "Total tests" : "Positive cases";
  const barColor = metricKey === "tests" ? COLORS.tests : COLORS.positive;
  const barSeries = series.filter((d) => d[metricKey] !== null);
  const lineSeries = series.filter((d) => d.rate !== null);

  if (!barSeries.length && !lineSeries.length) {
    root.property(CHART_STATE_KEY, null);
    renderEmptyState(root, options.emptyMessage);
    return;
  }

  const { width, height } = measure(root.node(), MIN_TREND_HEIGHT);
  const chart = getOrCreateChart(root, width, height);
  const sizeChanged = chart.width !== width || chart.height !== height;
  chart.width = width;
  chart.height = height;

  const innerWidth = width - MARGIN.left - MARGIN.right;
  const innerHeight = height - MARGIN.top - MARGIN.bottom;
  const transitionDuration = chart.hasRendered
    ? sizeChanged
      ? 0
      : UPDATE_ANIMATION_MS
    : INITIAL_ANIMATION_MS;
  const transition = createChartTransition(transitionDuration);

  chart.svg.attr("width", width).attr("height", height).attr("viewBox", `0 0 ${width} ${height}`);
  chart.plot.attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

  const x0 = d3.scaleBand().domain(series.map((d) => d.year)).range([0, innerWidth]).padding(0.24);
  const barMax = d3.max(barSeries, (d) => d[metricKey]) || 1;
  const rateMax = d3.max(lineSeries, (d) => d.rate) || 0.1;
  const yLeft = d3
    .scaleLinear()
    .domain([0, barMax])
    .nice()
    .range([innerHeight, 0]);
  const yRight = d3
    .scaleLinear()
    .domain([0, rateMax])
    .nice()
    .range([innerHeight, 0]);

  renderAxes(
    chart,
    x0,
    yLeft,
    yRight,
    innerWidth,
    innerHeight,
    metricLabel,
    transition,
    transitionDuration
  );

  const bars = chart.bars
    .selectAll("rect.trend-bar")
    .data(barSeries, (d) => d.year)
    .join(
      (enter) =>
        enter
          .append("rect")
          .attr("class", "trend-bar")
          .attr("x", (d) => x0(d.year) + x0.bandwidth() * 0.18)
          .attr("y", innerHeight)
          .attr("width", x0.bandwidth() * 0.64)
          .attr("height", 0)
          .attr("rx", 10)
          .attr("fill", barColor)
          .attr("opacity", 0.92),
      (update) => update,
      (exit) => {
        exit.on(".tooltip", null);

        if (!transitionDuration) {
          return exit.remove();
        }

        return exit
          .transition(transition)
          .attr("y", innerHeight)
          .attr("height", 0)
          .remove();
      }
    );

  bars
    .attr("fill", barColor)
    .attr("opacity", 0.92)
    .attr("rx", 10)
    .call((selection) => {
      if (!transitionDuration) {
        selection
          .attr("x", (d) => x0(d.year) + x0.bandwidth() * 0.18)
          .attr("width", x0.bandwidth() * 0.64)
          .attr("y", (d) => yLeft(d[metricKey]))
          .attr("height", (d) => innerHeight - yLeft(d[metricKey]));
        return;
      }

      selection
        .transition(transition)
        .attr("x", (d) => x0(d.year) + x0.bandwidth() * 0.18)
        .attr("width", x0.bandwidth() * 0.64)
        .attr("y", (d) => yLeft(d[metricKey]))
        .attr("height", (d) => innerHeight - yLeft(d[metricKey]));
    });

  attachTooltip(
    bars,
    (d) => `<strong>${d.year}</strong><br>${metricLabel}: ${formatNumber(d[metricKey])}`
  );

  const line = d3
    .line()
    .defined((d) => d.rate !== null)
    .x((d) => x0(d.year) + x0.bandwidth() / 2)
    .y((d) => yRight(d.rate))
    .curve(d3.curveMonotoneX);

  chart.linePath
    .datum(series)
    .attr("fill", "none")
    .attr("stroke", COLORS.rate)
    .attr("stroke-width", 3)
    .attr("filter", COLORS.lineGlow);

  if (!chart.hasRendered && lineSeries.length) {
    chart.linePath.attr("d", line);
    animateStrokeDraw(chart.linePath);
  } else {
    chart.linePath.interrupt().attr("stroke-dasharray", null).attr("stroke-dashoffset", null);

    if (!transitionDuration) {
      chart.linePath.attr("d", line);
    } else {
      chart.linePath.transition(transition).attr("d", line);
    }
  }

  const dots = chart.dots
    .selectAll("circle.line-dot")
    .data(lineSeries, (d) => d.year)
    .join(
      (enter) =>
        enter
          .append("circle")
          .attr("class", "line-dot")
          .attr("cx", (d) => x0(d.year) + x0.bandwidth() / 2)
          .attr("cy", innerHeight)
          .attr("r", 4.5)
          .attr("fill", COLORS.rate)
          .attr("opacity", 0),
      (update) => update,
      (exit) => {
        exit.on(".tooltip", null);

        if (!transitionDuration) {
          return exit.remove();
        }

        return exit.transition(transition).attr("cy", innerHeight).attr("opacity", 0).remove();
      }
    );

  dots
    .attr("fill", COLORS.rate)
    .attr("r", 4.5)
    .call((selection) => {
      if (!transitionDuration) {
        selection
          .attr("cx", (d) => x0(d.year) + x0.bandwidth() / 2)
          .attr("cy", (d) => yRight(d.rate))
          .attr("opacity", 1);
        return;
      }

      selection
        .transition(transition)
        .attr("cx", (d) => x0(d.year) + x0.bandwidth() / 2)
        .attr("cy", (d) => yRight(d.rate))
        .attr("opacity", 1);
    });

  attachTooltip(dots, (d) => `<strong>${d.year}</strong><br>Positive rate: ${formatPercent(d.rate)}`);

  addLegend(
    chart.svg,
    [
      { key: "metric", label: metricLabel, color: barColor },
      { key: "rate", label: "Positive rate", color: COLORS.rate },
    ],
    Math.max(18, width - 180),
    16
  );

  chart.hasRendered = true;
}

function getOrCreateChart(root, width, height) {
  const existingChart = root.property(CHART_STATE_KEY);
  if (existingChart && !existingChart.svg.empty()) {
    return existingChart;
  }

  const svg = resetSvg(root, width, height);
  const plot = svg.append("g").attr("class", "trend-plot");

  const chart = {
    svg,
    plot,
    gridAxis: plot.append("g").attr("class", "grid"),
    bars: plot.append("g").attr("class", "trend-bars"),
    linePath: plot.append("path").attr("class", "trend-line"),
    dots: plot.append("g").attr("class", "trend-dots"),
    xAxis: plot.append("g").attr("class", "axis x-axis"),
    yLeftAxis: plot.append("g").attr("class", "axis y-left-axis"),
    yRightAxis: plot.append("g").attr("class", "axis y-right-axis"),
    xAxisTitle: plot
      .append("text")
      .attr("class", "axis-title")
      .attr("text-anchor", "middle"),
    yLeftAxisTitle: plot
      .append("text")
      .attr("class", "axis-title")
      .attr("text-anchor", "middle"),
    yRightAxisTitle: plot
      .append("text")
      .attr("class", "axis-title")
      .attr("text-anchor", "middle"),
    width,
    height,
    hasRendered: false,
  };

  root.property(CHART_STATE_KEY, chart);
  return chart;
}

function renderAxes(
  chart,
  x0,
  yLeft,
  yRight,
  innerWidth,
  innerHeight,
  metricLabel,
  transition,
  transitionDuration
) {
  const gridAxis = d3.axisLeft(yLeft).tickSize(-innerWidth).tickFormat("");
  const xAxis = d3.axisBottom(x0).tickFormat(d3.format("d"));
  const yLeftAxis = d3.axisLeft(yLeft).ticks(6).tickFormat(formatCompact);
  const yRightAxis = d3.axisRight(yRight).ticks(6).tickFormat(d3.format(".0%"));

  if (!transitionDuration) {
    chart.gridAxis.call(gridAxis);
    chart.xAxis.attr("transform", `translate(0,${innerHeight})`).call(xAxis);
    chart.yLeftAxis.call(yLeftAxis);
    chart.yRightAxis.attr("transform", `translate(${innerWidth},0)`).call(yRightAxis);
  } else {
    chart.gridAxis.transition(transition).call(gridAxis);
    chart.xAxis.transition(transition).attr("transform", `translate(0,${innerHeight})`).call(xAxis);
    chart.yLeftAxis.transition(transition).call(yLeftAxis);
    chart.yRightAxis.transition(transition).attr("transform", `translate(${innerWidth},0)`).call(yRightAxis);
  }

  chart.gridAxis.selectAll("line").attr("stroke", COLORS.grid);
  chart.xAxisTitle.attr("x", innerWidth / 2).attr("y", innerHeight + X_AXIS_TITLE_OFFSET).text("Year");
  chart.yLeftAxisTitle
    .attr(
      "transform",
      `translate(${-LEFT_AXIS_TITLE_OFFSET},${innerHeight / 2}) rotate(-90)`
    )
    .text(metricLabel);
  chart.yRightAxisTitle
    .attr(
      "transform",
      `translate(${innerWidth + RIGHT_AXIS_TITLE_OFFSET},${innerHeight / 2}) rotate(90)`
    )
    .text("Positive rate (%)");
}
