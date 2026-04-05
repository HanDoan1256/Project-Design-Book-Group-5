// File: master-dashboard/js/charts/kpiCards.js
import {
  clearNode,
  formatNumber,
  renderEmptyState,
} from "../../../shared/js/charts/chartUtils.js";

export function renderKpiCards(selector, metrics, options) {
  const root = d3.select(selector);
  const total = metrics.tests + metrics.positives + metrics.arrests + metrics.charges + metrics.fines;

  if (!total) {
    renderEmptyState(root, options.emptyMessage);
    return;
  }

  clearNode(root);

  const tiles = [
    { label: "Total tests", value: formatNumber(metrics.tests) },
    { label: "Positive cases", value: formatNumber(metrics.positives) },
    { label: "Arrests", value: formatNumber(metrics.arrests) },
    { label: "Charges", value: formatNumber(metrics.charges) },
    { label: "Fines", value: formatNumber(metrics.fines) },
  ];

  const cards = root
    .selectAll(".kpi-tile")
    .data(tiles)
    .join("div")
    .attr("class", "kpi-tile");

  cards.append("div").attr("class", "kpi-label").text((d) => d.label);
  cards.append("div").attr("class", "kpi-value").text((d) => d.value);
}
