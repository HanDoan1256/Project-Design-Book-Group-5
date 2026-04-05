// File: master-dashboard/js/interactions/dashboardInteractions.js
const LAYOUT_SETTLE_FRAMES = 2;
const NON_EXPANDABLE_CARD_SELECTORS = ["#kpi-grid", "#insight-panel"];
const EXPAND_ICON_PATH =
  "M8.2 3.4H3.4V8.2H4.8V5.8L8 9L9 8L5.8 4.8H8.2V3.4ZM12.6 8.2V3.4H7.8V4.8H10.2L7 8L8 9L11.2 5.8V8.2H12.6ZM3.4 7.8V12.6H8.2V11.2H5.8L9 8L8 7L4.8 10.2V7.8H3.4ZM12.6 12.6V7.8H11.2V10.2L8 7L7 8L10.2 11.2H7.8V12.6H12.6Z";
const CLOSE_ICON_PATH =
  "M4.7 3.7L3.7 4.7L7 8L3.7 11.3L4.7 12.3L8 9L11.3 12.3L12.3 11.3L9 8L12.3 4.7L11.3 3.7L8 7L4.7 3.7Z";

const interactionState = {
  focusedJurisdictions: new Set(),
  hoveredJurisdiction: null,
  expandedCard: null,
  layoutRefreshFrame: null,
  layoutRefreshObserver: null,
  layoutRefreshTarget: null,
  isInitialized: false,
  onFocusChange: null,
  onLayoutChange: null,
};

export function initializeDashboardInteractions({ onFocusChange, onLayoutChange }) {
  interactionState.onFocusChange = onFocusChange;
  interactionState.onLayoutChange = onLayoutChange;

  const overlay = ensureOverlay();
  overlay.onclick = () => collapseExpandedCard();

  if (!interactionState.isInitialized) {
    document.addEventListener("keydown", handleEscapeKey);
    interactionState.isInitialized = true;
  }

  syncExpandableCards();
}

export function syncInteractionState(state) {
  interactionState.focusedJurisdictions = new Set(state.focusedJurisdictions || []);
  updateJurisdictionStyles();
  updateFocusControls();
}

export function showTooltip(event, html) {
  const tooltip = d3.select("#tooltip");
  if (tooltip.empty()) {
    return;
  }

  const tooltipWidth = 280;
  const x = Math.min(window.innerWidth - tooltipWidth - 12, event.clientX + 16);
  const y = Math.min(window.innerHeight - 100, event.clientY + 16);

  tooltip.html(html).attr("hidden", null).style("left", `${x}px`).style("top", `${y}px`);
}

export function hideTooltip() {
  const tooltip = d3.select("#tooltip");
  if (!tooltip.empty()) {
    tooltip.attr("hidden", true);
  }
}

export function attachTooltip(selection, tooltipAccessor) {
  selection
    .on("mousemove.tooltip", (event, d) => showTooltip(event, tooltipAccessor(d)))
    .on("mouseleave.tooltip", hideTooltip);
}

export function tagJurisdictionSelection(selection, jurisdictionAccessor) {
  selection
    .attr("data-jurisdiction", (d) => jurisdictionAccessor(d))
    .classed("jurisdiction-target", true);

  updateJurisdictionStyles();
}

export function attachJurisdictionInteractions(
  selection,
  { jurisdictionAccessor, tooltipAccessor = null, onClick = null, isInteractive = true }
) {
  tagJurisdictionSelection(selection, jurisdictionAccessor);

  if (isInteractive) {
    selection.style("cursor", "pointer");
  }

  selection
    .on("mouseenter.highlight", (_, d) => {
      interactionState.hoveredJurisdiction = jurisdictionAccessor(d);
      updateJurisdictionStyles();
    })
    .on("mouseleave.highlight", () => {
      interactionState.hoveredJurisdiction = null;
      updateJurisdictionStyles();
    });

  if (tooltipAccessor) {
    selection.on("mousemove.tooltip", (event, d) => showTooltip(event, tooltipAccessor(d)));
    selection.on("mouseleave.tooltip", hideTooltip);
  }

  if (onClick) {
    selection.on("click.focus", (event, d) => {
      event.stopPropagation();
      onClick(jurisdictionAccessor(d), d, event);
    });
  }
}

export function toggleFocusedJurisdiction(jurisdiction) {
  if (
    interactionState.focusedJurisdictions.size === 1 &&
    interactionState.focusedJurisdictions.has(jurisdiction)
  ) {
    return;
  }

  interactionState.focusedJurisdictions = new Set([jurisdiction]);
  interactionState.hoveredJurisdiction = null;
  interactionState.onFocusChange?.(interactionState.focusedJurisdictions);
}

export function clearFocusedJurisdictions() {
  if (!interactionState.focusedJurisdictions.size) {
    return;
  }

  interactionState.focusedJurisdictions = new Set();
  interactionState.onFocusChange?.(interactionState.focusedJurisdictions);
}

export function syncExpandableCards() {
  document.querySelectorAll(".chart-card").forEach((card, index) => {
    if (!card.dataset.chartCardId) {
      card.dataset.chartCardId = `chart-card-${index + 1}`;
    }

    const header = card.querySelector(".card-header");
    if (!header) {
      return;
    }

    const canExpandCard = !NON_EXPANDABLE_CARD_SELECTORS.some((selector) =>
      card.querySelector(selector)
    );
    card.classList.toggle("has-chart-expand", canExpandCard);

    if (!canExpandCard) {
      header.querySelector(".chart-expand-button")?.remove();
      return;
    }

    let actions = header.querySelector(".card-actions");
    if (!actions) {
      actions = document.createElement("div");
      actions.className = "card-actions";
      header.append(actions);
    }

    let button = actions.querySelector(".chart-expand-button");
    if (!button) {
      button = document.createElement("button");
      button.type = "button";
      button.className = "icon-button chart-expand-button";
      button.innerHTML = `
        <svg class="chart-expand-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
          <path></path>
        </svg>
      `;
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        toggleChartExpansion(card);
      });
      actions.prepend(button);
    }

    const isCurrentlyExpanded =
      interactionState.expandedCard?.dataset.chartCardId === card.dataset.chartCardId;

    updateExpandButtonIcon(button, isCurrentlyExpanded);
    button.classList.toggle("is-active", isCurrentlyExpanded);
    const buttonLabel = isCurrentlyExpanded ? "Close chart" : "Expand chart";
    button.setAttribute("aria-label", buttonLabel);
    button.setAttribute("title", buttonLabel);
  });

  updateFocusControls();
}

export function expandChartCard(card) {
  if (!card || !card.classList.contains("has-chart-expand")) {
    return false;
  }

  if (interactionState.expandedCard === card) {
    return true;
  }

  toggleChartExpansion(card);
  return true;
}

function updateExpandButtonIcon(button, isExpanded) {
  if (!button.querySelector(".chart-expand-icon path")) {
    button.innerHTML = `
      <svg class="chart-expand-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <path></path>
      </svg>
    `;
  }

  button
    .querySelector(".chart-expand-icon path")
    ?.setAttribute("d", isExpanded ? CLOSE_ICON_PATH : EXPAND_ICON_PATH);
}

function toggleChartExpansion(card) {
  if (interactionState.expandedCard === card) {
    collapseExpandedCard();
    return;
  }

  if (interactionState.expandedCard) {
    collapseExpandedCard({ suppressLayoutRefresh: true });
  }

  interactionState.expandedCard = card;
  card.classList.add("chart-expanded");
  document.body.classList.add("modal-open");
  ensureOverlay().classList.add("is-visible");
  hideTooltip();
  syncExpandableCards();
  requestLayoutRefresh(card);
}

function collapseExpandedCard(options = {}) {
  if (!interactionState.expandedCard) {
    return;
  }

  const collapsedCard = interactionState.expandedCard;
  collapsedCard.classList.remove("chart-expanded");
  interactionState.expandedCard = null;
  document.body.classList.remove("modal-open");
  ensureOverlay().classList.remove("is-visible");
  hideTooltip();
  syncExpandableCards();

  if (!options.suppressLayoutRefresh) {
    requestLayoutRefresh(collapsedCard);
  }
}

function ensureOverlay() {
  let overlay = document.getElementById("chart-overlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "chart-overlay";
    overlay.className = "chart-overlay";
    document.body.append(overlay);
  }
  return overlay;
}

function requestLayoutRefresh(targetCard = null) {
  cancelLayoutRefresh();

  interactionState.layoutRefreshTarget = targetCard;
  const observedNodes = getLayoutObservationNodes(targetCard);
  let lastSignature = "";
  let stableFrames = 0;

  if (window.ResizeObserver && observedNodes.length) {
    interactionState.layoutRefreshObserver = new ResizeObserver(() => {
      stableFrames = 0;
    });

    observedNodes.forEach((node) => interactionState.layoutRefreshObserver.observe(node));
  }

  const flushWhenStable = () => {
    const signature = readLayoutSignature(observedNodes);
    const hasMeasuredSize = observedNodes.length
      ? observedNodes.every((node) => {
          const rect = node.getBoundingClientRect();
          return Math.round(rect.width) > 0 && Math.round(rect.height) > 0;
        })
      : true;

    if (hasMeasuredSize && signature === lastSignature) {
      stableFrames += 1;
    } else {
      stableFrames = 0;
      lastSignature = signature;
    }

    if (stableFrames >= LAYOUT_SETTLE_FRAMES) {
      const layoutTarget = interactionState.layoutRefreshTarget;
      cancelLayoutRefresh();
      interactionState.onLayoutChange?.(layoutTarget);
      notifyLayoutSettled(layoutTarget);
      return;
    }

    interactionState.layoutRefreshFrame = window.requestAnimationFrame(flushWhenStable);
  };

  interactionState.layoutRefreshFrame = window.requestAnimationFrame(flushWhenStable);
}

function cancelLayoutRefresh() {
  if (interactionState.layoutRefreshFrame !== null) {
    window.cancelAnimationFrame(interactionState.layoutRefreshFrame);
    interactionState.layoutRefreshFrame = null;
  }

  if (interactionState.layoutRefreshObserver) {
    interactionState.layoutRefreshObserver.disconnect();
    interactionState.layoutRefreshObserver = null;
  }

  interactionState.layoutRefreshTarget = null;
}

function getLayoutObservationNodes(targetCard) {
  if (!targetCard) {
    return [];
  }

  const nodes = [
    targetCard,
    ...targetCard.querySelectorAll(".chart-wrap, .kpi-grid, .insight-panel"),
  ].filter((node) => node instanceof Element && node.isConnected);

  return Array.from(new Set(nodes));
}

function readLayoutSignature(nodes) {
  if (!nodes.length) {
    return "no-target";
  }

  return nodes
    .map((node) => {
      const rect = node.getBoundingClientRect();
      return `${Math.round(rect.width)}x${Math.round(rect.height)}`;
    })
    .join("|");
}

function notifyLayoutSettled(targetCard) {
  const detail = { card: targetCard || null };
  const event = new CustomEvent("dashboard:layout-settled", {
    bubbles: true,
    detail,
  });

  (targetCard || document).dispatchEvent(event);
}

function handleEscapeKey(event) {
  if (event.key === "Escape") {
    collapseExpandedCard();
  }
}

function updateFocusControls() {
  const button = document.getElementById("clear-map-focus");
  if (!button) {
    return;
  }

  button.hidden = interactionState.focusedJurisdictions.size === 0;
  button.onclick = () => clearFocusedJurisdictions();
}

function updateJurisdictionStyles() {
  const activeJurisdictions = interactionState.hoveredJurisdiction
    ? new Set([interactionState.hoveredJurisdiction])
    : interactionState.focusedJurisdictions;

  d3.selectAll("[data-jurisdiction]").each(function () {
    const node = d3.select(this);
    const jurisdiction = node.attr("data-jurisdiction");
    const isActive = activeJurisdictions.has(jurisdiction);
    const hasActiveState = activeJurisdictions.size > 0;

    node
      .classed("is-focused", hasActiveState && isActive)
      .classed("is-hovered", interactionState.hoveredJurisdiction === jurisdiction)
      .classed("is-dimmed", hasActiveState && !isActive);
  });
}
