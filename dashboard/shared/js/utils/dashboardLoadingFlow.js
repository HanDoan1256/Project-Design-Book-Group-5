// File: shared/js/utils/dashboardLoadingFlow.js
const DASHBOARD_LOADING_FLOW_KEY = "dashboard-loading-flow";
const DASHBOARD_LOADING_BODY_CLASS = "dashboard-loading-active";
const DASHBOARD_LOADING_OVERLAY_ID = "dashboard-loading-overlay";
const DASHBOARD_LOADING_OVERLAY_VISIBLE_CLASS = "is-visible";
const DASHBOARD_LOADING_FLOW_MAX_AGE_MS = 12000;
const DASHBOARD_LOADING_FADE_MS = 230;
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export const DASHBOARD_LOADING_FLOW_SOURCES = Object.freeze({
  FAQ_LINK: "faq-link",
  HOME_AUDIENCE_LINK: "home-audience-link",
  AUDIENCE_MASTER_LINK: "audience-master-link",
});

export function shouldSkipDashboardLoadingHandoff(event, link) {
  return (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    link.target === "_blank" ||
    link.origin !== window.location.origin
  );
}

export function persistDashboardLoadingFlow(targetHref, source) {
  try {
    window.sessionStorage.setItem(
      DASHBOARD_LOADING_FLOW_KEY,
      JSON.stringify({
        source,
        targetHref,
        createdAt: Date.now(),
      })
    );
  } catch (error) {
    console.warn("Could not persist dashboard loading handoff.", error);
  }
}

export function readDashboardLoadingFlow({
  acceptedSources,
  shouldActivate = () => true,
  maxAgeMs = DASHBOARD_LOADING_FLOW_MAX_AGE_MS,
} = {}) {
  let parsedFlow = null;

  try {
    const rawValue = window.sessionStorage.getItem(DASHBOARD_LOADING_FLOW_KEY);
    if (!rawValue) {
      return null;
    }

    parsedFlow = JSON.parse(rawValue);
  } catch (error) {
    clearDashboardLoadingFlow();
    console.warn("Could not read dashboard loading flow handoff.", error);
    return null;
  }

  const createdAt = Number(parsedFlow?.createdAt) || 0;
  const isFresh = createdAt > 0 && Date.now() - createdAt <= maxAgeMs;
  const isExpectedSource =
    !acceptedSources?.length || acceptedSources.includes(parsedFlow?.source);
  const isTargetDashboardUrl = parsedFlow?.targetHref === window.location.href;

  if (
    !isFresh ||
    !isExpectedSource ||
    !isTargetDashboardUrl ||
    !shouldActivate(parsedFlow)
  ) {
    clearDashboardLoadingFlow();
    return null;
  }

  return parsedFlow;
}

export function startDashboardLoadingFlow(flow, { text = "Opening dashboard..." } = {}) {
  if (!flow) {
    return;
  }

  document.body.classList.add(DASHBOARD_LOADING_BODY_CLASS);
  mountDashboardLoadingOverlay(text);
}

export function finalizeDashboardLoadingFlow(flow) {
  if (!flow) {
    return;
  }

  document.body.classList.remove(DASHBOARD_LOADING_BODY_CLASS);
  clearDashboardLoadingFlow();
  dismissDashboardLoadingOverlay();
}

export function waitForDashboardLoadingFrames(count = 1) {
  return new Promise((resolve) => {
    const step = (remaining) => {
      if (remaining <= 0) {
        resolve();
        return;
      }

      window.requestAnimationFrame(() => step(remaining - 1));
    };

    step(count);
  });
}

function clearDashboardLoadingFlow() {
  try {
    window.sessionStorage.removeItem(DASHBOARD_LOADING_FLOW_KEY);
  } catch (error) {
    console.warn("Could not clear dashboard loading flow handoff.", error);
  }
}

function mountDashboardLoadingOverlay(text) {
  if (document.getElementById(DASHBOARD_LOADING_OVERLAY_ID)) {
    return;
  }

  const overlay = document.createElement("div");
  overlay.id = DASHBOARD_LOADING_OVERLAY_ID;
  overlay.className = "dashboard-loading-overlay";
  overlay.setAttribute("role", "status");
  overlay.setAttribute("aria-live", "polite");
  overlay.innerHTML = `
    <div class="dashboard-loading-card">
      <div class="dashboard-loading-spinner" aria-hidden="true"></div>
      <p class="dashboard-loading-text">${text}</p>
    </div>
  `;

  document.body.append(overlay);
  window.requestAnimationFrame(() => {
    overlay.classList.add(DASHBOARD_LOADING_OVERLAY_VISIBLE_CLASS);
  });
}

function dismissDashboardLoadingOverlay() {
  const overlay = document.getElementById(DASHBOARD_LOADING_OVERLAY_ID);
  if (!overlay) {
    return;
  }

  overlay.classList.remove(DASHBOARD_LOADING_OVERLAY_VISIBLE_CLASS);

  if (window.matchMedia?.(REDUCED_MOTION_QUERY)?.matches) {
    overlay.remove();
    return;
  }

  let isRemoved = false;
  const removeOverlay = () => {
    if (isRemoved) {
      return;
    }

    isRemoved = true;
    overlay.remove();
  };

  overlay.addEventListener("transitionend", removeOverlay, { once: true });
  window.setTimeout(removeOverlay, DASHBOARD_LOADING_FADE_MS + 80);
}
