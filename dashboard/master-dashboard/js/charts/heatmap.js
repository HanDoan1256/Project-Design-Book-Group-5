// File: master-dashboard/js/charts/heatmap.js
import { HEATMAP_COLORS } from "../../../shared/js/utils/constants.js";
import {
  createChartTransition,
  formatNumber,
  measure,
  renderEmptyState,
  resetSvg,
} from "../../../shared/js/charts/chartUtils.js";
import { attachTooltip } from "../interactions/dashboardInteractions.js";

export function renderHeatmap(selector, matrix, options) {
  const root = d3.select(selector);
  if (!matrix.some((d) => d.value > 0)) {
    renderEmptyState(root, options.emptyMessage);
    return;
  }

  const ageOrder = Array.from(new Set(matrix.map((d) => d.ageGroup)));
  const locationOrder = Array.from(new Set(matrix.map((d) => d.location)));
  const { width, height } = measure(root.node(), 320);
  const svg = resetSvg(root, width, height);
  const margin = { top: 78, right: 16, bottom: 20, left: 124 };
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
  const transition = createChartTransition();

  const x = d3.scaleBand().domain(locationOrder).range([0, innerWidth]).padding(0.08);
  const y = d3.scaleBand().domain(ageOrder).range([0, innerHeight]).padding(0.08);
  const color = d3
    .scaleSequential()
    .domain([0, d3.max(matrix, (d) => d.value) || 1])
    .interpolator(d3.interpolateRgbBasis(HEATMAP_COLORS));

  const cells = g
    .selectAll("rect")
    .data(matrix)
    .join("rect")
    .attr("x", (d) => x(d.location))
    .attr("y", (d) => y(d.ageGroup))
    .attr("width", x.bandwidth())
    .attr("height", y.bandwidth())
    .attr("rx", 10)
    .attr("fill", (d) => color(d.value))
    .attr("opacity", 0);

  cells.transition(transition).attr("opacity", 1);

  attachTooltip(
    cells,
    (d) =>
      `<strong>${options.year}</strong><br>${d.ageGroup} in ${d.location}<br>Positive cases: ${formatNumber(
        d.value
      )}`
  );

  const labels = g
    .selectAll(".heat-value")
    .data(matrix)
    .join("text")
    .attr("class", "heat-value")
    .attr("x", (d) => x(d.location) + x.bandwidth() / 2)
    .attr("y", (d) => y(d.ageGroup) + y.bandwidth() / 2)
    .attr("dy", "0.35em")
    .attr("text-anchor", "middle")
    .text((d) => (d.value > 0 ? d3.format(".2s")(d.value) : ""))
    .attr("opacity", 0);

  labels.transition(transition).attr("opacity", 1);

  const xAxis = g.append("g").attr("class", "axis heatmap-top-axis").call(
    d3.axisTop(x).tickFormat((value) => value.replace(" Australia", ""))
  );

  xAxis.selectAll(".tick text").each(function (value) {
    const text = d3.select(this);
    const words = value.replace(" Australia", "").split(" ");
    text.text(null).attr("dy", 0);
    words.forEach((word, index) => {
      text
        .append("tspan")
        .attr("x", 0)
        .attr("dy", index === 0 ? 0 : 13)
        .text(word);
    });
  });

  g.append("g").attr("class", "axis heatmap-side-axis").call(d3.axisLeft(y));
}
