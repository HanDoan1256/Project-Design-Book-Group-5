// File: master-dashboard/js/charts/geoMap.js
import {
  COLORS,
  MAP_CHOROPLETH_RANGE,
  STATE_NAME_TO_CODE,
} from "../../../shared/js/utils/constants.js";
import {
  addGradientLegend,
  formatNumber,
  measure,
  renderEmptyState,
  resetSvg,
} from "../../../shared/js/charts/chartUtils.js";
import {
  attachJurisdictionInteractions,
  tagJurisdictionSelection,
  toggleFocusedJurisdiction,
} from "../interactions/dashboardInteractions.js";

const MAP_FALLBACK_HEIGHT = 700;
const MAP_FRAME = {
  top: 12,
  right: 14,
  bottom: 92,
  left: 14,
};
const LEGEND_WIDTH = 500;
const LEGEND_RIGHT = 24;
const LEGEND_BOTTOM = 34;

export function renderGeoMap(selector, geoJson, mapData, options) {
  const root = d3.select(selector);
  const values = Array.from(mapData.counts.entries())
    .filter(([jurisdiction]) => mapData.selectedJurisdictions.has(jurisdiction))
    .map(([, value]) => value);

  if (!values.length) {
    renderEmptyState(root, options.emptyMessage);
    return;
  }

  const max = d3.max(values) || 1;
  const color = d3
    .scaleSequential()
    .domain([0, max])
    .interpolator(d3.piecewise(d3.interpolateLab, MAP_CHOROPLETH_RANGE));

  const { width, height } = measure(root.node(), MAP_FALLBACK_HEIGHT);
  const svg = resetSvg(root, width, height);
  const projection = d3.geoMercator().fitExtent(
    [
      [MAP_FRAME.left, MAP_FRAME.top],
      [width - MAP_FRAME.right, height - MAP_FRAME.bottom],
    ],
    geoJson
  );
  const path = d3.geoPath(projection);

  const regions = svg
    .append("g")
    .selectAll("path")
    .data(geoJson.features)
    .join("path")
    .attr("class", "map-region")
    .attr("d", path)
    .attr("fill", (d) => {
      const code = STATE_NAME_TO_CODE[d.properties.STATE_NAME];
      return mapData.selectedJurisdictions.has(code)
        ? color(mapData.counts.get(code) || 0)
        : COLORS.mapInactiveFill;
    })
    .attr("stroke", (d) => {
      const code = STATE_NAME_TO_CODE[d.properties.STATE_NAME];
      return mapData.selectedJurisdictions.has(code)
        ? COLORS.mapActiveStroke
        : COLORS.mapInactiveStroke;
    })
    .attr("stroke-width", (d) => {
      const code = STATE_NAME_TO_CODE[d.properties.STATE_NAME];
      return mapData.selectedJurisdictions.has(code) ? 1.45 : 1;
    });

  attachJurisdictionInteractions(regions, {
    jurisdictionAccessor: (d) => STATE_NAME_TO_CODE[d.properties.STATE_NAME],
    tooltipAccessor: (d) => {
      const code = STATE_NAME_TO_CODE[d.properties.STATE_NAME];
      const label = mapData.selectedJurisdictions.has(code)
        ? `${formatNumber(mapData.counts.get(code) || 0)} tests`
        : "Excluded by filter";
      const focusNote = mapData.focusedJurisdictions.has(code) ? "<br>Currently focused" : "";
      return `<strong>${code}</strong><br>${label}${focusNote}`;
    },
    onClick: (jurisdiction) => {
      if (mapData.selectedJurisdictions.has(jurisdiction)) {
        toggleFocusedJurisdiction(jurisdiction);
      }
    },
  });

  const labels = svg
    .append("g")
    .selectAll("text")
    .data(geoJson.features)
    .join("text")
    .attr("class", "map-label")
    .attr("x", (d) => path.centroid(d)[0])
    .attr("y", (d) => path.centroid(d)[1])
    .text((d) => STATE_NAME_TO_CODE[d.properties.STATE_NAME]);

  tagJurisdictionSelection(labels, (d) => STATE_NAME_TO_CODE[d.properties.STATE_NAME]);

  addGradientLegend(
    svg,
    (width / 2) - (LEGEND_WIDTH / 2), 
    height - LEGEND_BOTTOM -30,
    LEGEND_WIDTH,
    color,
    0,
    max,
    "Total Tests Conducted"
  );
}
