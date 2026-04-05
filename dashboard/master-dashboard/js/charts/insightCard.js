// File: master-dashboard/js/charts/insightCard.js
import { clearNode, renderEmptyState } from "../../../shared/js/charts/chartUtils.js";

export function renderInsightCard(selector, insight, options) {
  const root = d3.select(selector);
  if (!insight) {
    renderEmptyState(root, options.emptyMessage);
    return;
  }

  clearNode(root);

  root.append("div").attr("class", "insight-label").text(options.yearSummary);
  root.append("div").attr("class", "insight-headline").text(insight.headline);
  root.append("p").attr("class", "insight-copy").text(insight.copy);
}
