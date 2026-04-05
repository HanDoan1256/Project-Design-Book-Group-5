// File: master-dashboard/js/charts/donutchart.js
import { COLORS, DONUT_COLORS } from "../../../shared/js/utils/constants.js";
import {
  clearNode,
  formatNumber,
  formatPercent,
  measure,
  renderEmptyState,
} from "../../../shared/js/charts/chartUtils.js";
import { attachTooltip } from "../interactions/dashboardInteractions.js";

const DONUT_MIN_WIDTH = 180;
const DONUT_MIN_HEIGHT = 190;
const DONUT_MARGIN = 12;
const DONUT_LABEL_TEXT_RESERVE = 38;
const DONUT_LABEL_X_OFFSET = 18;
const DONUT_LABEL_MIN_GAP = 14;
const DONUT_LABEL_LINE_GAP = 4;
const DONUT_LABEL_GUTTER_MIN = 36;
const DONUT_LABEL_GUTTER_MAX = 56;
const DONUT_CONNECTOR_OFFSET = 6;

export function renderDonutChart(selector, data, options) {
  const root = d3.select(selector);
  const visibleData = data.filter((d) => d.value > 0);

  if (!visibleData.length) {
    renderEmptyState(root, options.emptyMessage);
    return;
  }

  clearNode(root);

  const { width, height } = measure(root.node(), DONUT_MIN_HEIGHT, DONUT_MIN_WIDTH);
  const total = d3.sum(data, (d) => d.value);
  const labelGutter = Math.min(
    DONUT_LABEL_GUTTER_MAX,
    Math.max(DONUT_LABEL_GUTTER_MIN, width * 0.18)
  );
  const svg = root
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("preserveAspectRatio", "xMidYMid meet")
    .style("width", "100%")
    .style("height", "auto")
    .style("max-width", "100%");

  const radius = Math.max(
    42,
    Math.min(width / 2 - labelGutter - DONUT_MARGIN, height / 2 - DONUT_MARGIN)
  );
  const g = svg.append("g").attr("transform", `translate(${width / 2},${height / 2})`);
  const pie = d3.pie().value((d) => d.value).sort(null);
  const pieData = pie(visibleData);
  const arc = d3.arc().innerRadius(radius * 0.58).outerRadius(radius);
  const connectorArc = d3
    .arc()
    .innerRadius(radius + DONUT_CONNECTOR_OFFSET)
    .outerRadius(radius + DONUT_CONNECTOR_OFFSET);
  const outerArc = d3.arc().innerRadius(radius).outerRadius(radius);
  const labels = buildOutsideLabels(pieData, connectorArc, radius, width, height);
  const color = d3
    .scaleOrdinal()
    .domain(data.map((d) => d.label))
    .range(DONUT_COLORS);

  const slices = g
    .selectAll("path")
    .data(pieData)
    .join("path")
    .attr("d", arc)
    .attr("fill", (d) => color(d.data.label))
    .attr("stroke", COLORS.surfaceStroke)
    .attr("stroke-width", 2);

  attachTooltip(
    slices,
    (d) =>
      `<strong>${d.data.label}</strong><br>${formatNumber(d.data.value)} cases<br>${formatPercent(
        d.data.value / total
      )}`
  );

  g.selectAll(".donut-leader-line")
    .data(labels, (d) => d.arc.data.label)
    .join("polyline")
    .attr("class", "donut-leader-line")
    .attr("points", (d) => {
      const anchorPoint = outerArc.centroid(d.arc);
      const elbowPoint = [d.side * (radius + DONUT_CONNECTOR_OFFSET), d.y];
      const labelPoint = [d.x - d.side * DONUT_LABEL_LINE_GAP, d.y];
      return [anchorPoint, elbowPoint, labelPoint];
    });

  g.selectAll(".donut-outside-label")
    .data(labels, (d) => d.arc.data.label)
    .join("text")
    .attr("class", "donut-outside-label")
    .attr("x", (d) => d.x)
    .attr("y", (d) => d.y)
    .attr("dy", "0.35em")
    .attr("text-anchor", (d) => (d.side > 0 ? "start" : "end"))
    .text((d) => formatPercent(d.arc.data.value / total));

  g.append("text")
    .attr("class", "donut-center-value")
    .attr("text-anchor", "middle")
    .text(d3.format(".2s")(total).replace("G", "B"));

  g.append("text")
    .attr("class", "donut-center-label")
    .attr("text-anchor", "middle")
    .attr("dy", 20)
    .text(options.centerLabel);

  const legend = root.append("div").attr("class", "donut-detail-legend");
  legend
    .selectAll(".donut-legend-row")
    .data(data)
    .join("div")
    .attr("class", "donut-legend-row")
    .each(function (d) {
      const row = d3.select(this);
      row.append("span")
        .attr("class", "donut-swatch")
        .style("background", color(d.label));
      row.append("span").text(d.label);
      row.append("strong").text(formatNumber(d.value));
      row.append("span").text(formatPercent(d.value / total));
    });
}

function buildOutsideLabels(pieData, connectorArc, radius, width, height) {
  const maxLabelX = width / 2 - DONUT_LABEL_TEXT_RESERVE;
  const labelX = Math.min(maxLabelX, radius + DONUT_LABEL_X_OFFSET);
  const minY = -height / 2 + DONUT_MARGIN;
  const maxY = height / 2 - DONUT_MARGIN;

  const labels = pieData.map((arcDatum) => {
    const midAngle = (arcDatum.startAngle + arcDatum.endAngle) / 2;
    const side = midAngle < Math.PI ? 1 : -1;
    const [, y] = connectorArc.centroid(arcDatum);

    return {
      arc: arcDatum,
      side,
      x: side * labelX,
      y,
    };
  });

  spreadLabels(labels.filter((label) => label.side < 0), minY, maxY);
  spreadLabels(labels.filter((label) => label.side > 0), minY, maxY);

  return labels;
}

function spreadLabels(labels, minY, maxY) {
  labels.sort((a, b) => a.y - b.y);

  labels.forEach((label, index) => {
    const lowerBound = index === 0 ? minY : labels[index - 1].y + DONUT_LABEL_MIN_GAP;
    label.y = Math.max(lowerBound, Math.min(maxY, label.y));
  });

  for (let index = labels.length - 2; index >= 0; index -= 1) {
    labels[index].y = Math.min(labels[index].y, labels[index + 1].y - DONUT_LABEL_MIN_GAP);
  }

  if (labels[0]?.y < minY) {
    const shift = minY - labels[0].y;
    labels.forEach((label) => {
      label.y += shift;
    });
  }

  const lastLabel = labels[labels.length - 1];
  if (lastLabel?.y > maxY) {
    const shift = lastLabel.y - maxY;
    labels.forEach((label) => {
      label.y -= shift;
    });
  }
}
