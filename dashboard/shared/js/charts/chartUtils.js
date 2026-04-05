// File: shared/js/charts/chartUtils.js
import { COLORS } from "../utils/constants.js";

export function measure(node, fallbackHeight, minWidth = 320) {
  if (!node) {
    return {
      width: minWidth,
      height: fallbackHeight,
    };
  }

  const bounds = node.getBoundingClientRect();

  return {
    width: Math.max(minWidth, Math.round(bounds.width || node.clientWidth || minWidth)),
    height: Math.max(fallbackHeight, Math.round(bounds.height || node.clientHeight || fallbackHeight)),
  };
}

export function resetSvg(root, width, height) {
  clearNode(root);
  return root
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("preserveAspectRatio", "xMidYMid meet")
    .style("width", "100%")
    .style("height", "100%");
}

export function clearNode(root) {
  root.selectAll("*").interrupt().remove();
}

export function renderEmptyState(root, message) {
  clearNode(root);
  root.append("div").attr("class", "empty-state").text(message);
}

export function createChartTransition(duration = 650) {
  return d3.transition().duration(duration).ease(d3.easeCubicInOut);
}

export function animateStrokeDraw(selection, duration = 700) {
  selection.each(function () {
    const node = this;
    if (typeof node.getTotalLength !== "function") {
      return;
    }

    const length = node.getTotalLength();
    d3.select(node)
      .attr("stroke-dasharray", `${length} ${length}`)
      .attr("stroke-dashoffset", length)
      .transition(createChartTransition(duration))
      .attr("stroke-dashoffset", 0)
      .on("end", function () {
        d3.select(this).attr("stroke-dasharray", null).attr("stroke-dashoffset", null);
      });
  });
}

export function addLegend(svg, items, x, y) {
  const legend = svg
    .selectAll("g.legend")
    .data([null])
    .join("g")
    .attr("class", "legend")
    .attr("transform", `translate(${x},${y})`);

  const row = legend
    .selectAll("g.legend-item")
    .data(items, (d) => d.key || d.label)
    .join(
      (enter) => {
        const item = enter.append("g").attr("class", "legend-item");
        item.append("circle").attr("r", 5);
        item.append("text").attr("x", 12).attr("y", 4).attr("fill", COLORS.muted);
        return item;
      },
      (update) => update,
      (exit) => exit.remove()
    )
    .attr("transform", (_, index) => `translate(0,${index * 18})`);

  row.select("circle").attr("fill", (d) => d.color);
  row.select("text").text((d) => d.label);
}

export function addGradientLegend(svg, x, y, width, color, min, max, label) {
  const id = `legend-gradient-${label.replace(/\s+/g, "-")}`;
  const defs = svg.append("defs");
  const gradient = defs
    .append("linearGradient")
    .attr("id", id)
    .attr("x1", "0%")
    .attr("x2", "100%")
    .attr("y1", "0%")
    .attr("y2", "0%");

  [0, 0.33, 0.66, 1].forEach((stop) => {
    gradient
      .append("stop")
      .attr("offset", `${stop * 100}%`)
      .attr("stop-color", color(min + (max - min) * stop));
  });

  const group = svg.append("g").attr("class", "legend legend-gradient").attr("transform", `translate(${x},${y})`);
  group.append("text").attr("class", "chart-label").attr("y", -8).text(label);
  group
    .append("rect")
    .attr("class", "legend-gradient-bar")
    .attr("width", width)
    .attr("height", 10)
    .attr("rx", 3)
    .attr("ry", 3)
    .attr("fill", `url(#${id})`)
    .attr("stroke", "rgba(210, 221, 255, 0.2)")
    .attr("stroke-width", 0.8);
  group.append("text").attr("class", "chart-label").attr("y", 26).text(formatCompact(min));
  group
    .append("text")
    .attr("class", "chart-label")
    .attr("x", width)
    .attr("y", 26)
    .attr("text-anchor", "end")
    .text(formatCompact(max));
}

export function formatNumber(value) {
  return d3.format(",")(Math.round(value));
}

export function formatCompact(value) {
  return d3.format(".2s")(value).replace("G", "B");
}

export function formatPercent(value) {
  return d3.format(".1%")(value);
}
