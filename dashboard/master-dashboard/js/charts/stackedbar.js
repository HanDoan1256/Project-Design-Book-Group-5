// File: master-dashboard/js/charts/stackedbar.js
import {
  COLORS,
  METHOD_COLORS,
  METHOD_ORDER,
} from "../../../shared/js/utils/constants.js";
import {
  createChartTransition,
  measure,
  renderEmptyState,
  resetSvg,
} from "../../../shared/js/charts/chartUtils.js";
import { attachTooltip } from "../interactions/dashboardInteractions.js";

export function renderMethodAreaChart(selector, data, options) {
  const root = d3.select(selector);
  if (!data.length || !data.some((d) => METHOD_ORDER.some((method) => d[method] > 0))) {
    renderEmptyState(root, options.emptyMessage);
    return;
  }

  const { width, height } = measure(root.node(), 300);
  const svg = resetSvg(root, width, height);
  const margin = { top: 28, right: 26, bottom: 44, left: 56 };
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
  const transition = createChartTransition();

  const stack = d3.stack().keys(METHOD_ORDER).offset(d3.stackOffsetExpand);
  const series = stack(data);
  const x = d3.scaleLinear().domain(d3.extent(data, (d) => d.year)).range([0, innerWidth]);
  const y = d3.scaleLinear().domain([0, 1]).range([innerHeight, 0]);
  const color = d3
    .scaleOrdinal()
    .domain(METHOD_ORDER)
    .range(METHOD_COLORS.slice(0, METHOD_ORDER.length));

  const area = d3
    .area()
    .x((d) => x(d.data.year))
    .y0((d) => y(d[0]))
    .y1((d) => y(d[1]))
    .curve(d3.curveMonotoneX);

  const areas = g
    .selectAll("path")
    .data(series)
    .join("path")
    .attr("d", area)
    .attr("fill", (d) => color(d.key))
    .attr("opacity", 0.84);

  areas
    .attr("opacity", 0)
    .transition(transition)
    .attr("opacity", 0.84);

  attachTooltip(areas, (d) => {
      const latest = d[d.length - 1];
      const latestTotal = d3.sum(METHOD_ORDER, (method) => latest.data[method]);
      const latestCount = latest.data[d.key] || 0;
      return `<strong>${d.key}</strong><br>${latest.data.year}: ${latestCount.toLocaleString()} detections<br>${
        latestTotal ? d3.format(".1%")(latestCount / latestTotal) : "0.0%"
      } of detections`;
    });

  g.append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(d3.axisBottom(x).ticks(Math.min(6, data.length)).tickFormat(d3.format("d")));

  g.append("g")
    .attr("class", "axis")
    .call(d3.axisLeft(y).ticks(5).tickFormat(d3.format(".0%")));

  const labels = g
    .selectAll(".method-area-label")
    .data(series)
    .join("text")
    .attr("class", "chart-label method-area-label")
    .attr("x", innerWidth - 10)
    .attr("y", (d) => {
      const last = d[d.length - 1];
      return y((last[0] + last[1]) / 2);
    })
    .attr("text-anchor", "end")
    .attr("fill", (d) => color(d.key))
    .text((d) => d.key)
    .attr("opacity", 0);

  labels.transition(transition).attr("opacity", 1);
}
