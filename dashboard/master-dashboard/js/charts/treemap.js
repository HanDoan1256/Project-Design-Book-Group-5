// File: master-dashboard/js/charts/treemap.js
import { COLORS, DRUG_COLORS } from "../../../shared/js/utils/constants.js";
import {
  formatNumber,
  measure,
  renderEmptyState,
  resetSvg,
} from "../../../shared/js/charts/chartUtils.js";
import { attachTooltip } from "../interactions/dashboardInteractions.js";

const TREEMAP_FALLBACK_HEIGHT = 320;
const TILE_PADDING_OUTER = 8;
const TILE_PADDING_INNER = 6;
const TILE_RADIUS = 12;
const LABEL_INSET_MIN = 10;
const LABEL_INSET_MAX = 18;
const LABEL_TOP_INSET_MIN = 12;
const LABEL_TOP_INSET_MAX = 22;
const VALUE_BOTTOM_INSET_MIN = 10;
const VALUE_BOTTOM_INSET_MAX = 18;
const COMPACT_LABEL_TOP_INSET_MIN = 8;
const COMPACT_VALUE_BOTTOM_INSET_MIN = 7;
const MIN_LABEL_VALUE_GAP = 8;
const COMPACT_MIN_LABEL_VALUE_GAP = 4;
const MIN_LABEL_WIDTH = 64;
const MIN_LABEL_HEIGHT = 42;
const MIN_LABEL_FONT_SIZE = 10;
const MAX_LABEL_FONT_SIZE = 28;
const MIN_VALUE_FONT_SIZE = 9;
const COMPACT_MIN_VALUE_FONT_SIZE = 8;
const MAX_VALUE_FONT_SIZE = 22;
const LABEL_FONT_WIDTH_FACTOR = 0.17;
const LABEL_FONT_HEIGHT_FACTOR = 0.24;
const LABEL_FONT_AREA_FACTOR = 0.12;
const LABEL_LINE_HEIGHT_RATIO = 1.08;
const VALUE_FONT_RATIO = 0.72;
const MAX_LABEL_LINES_COMPACT = 2;
const MAX_LABEL_LINES_EXPANDED = 3;
const FONT_REFRESH_FLAG = "treemapFontsReady";
const FONT_REFRESH_PENDING_FLAG = "treemapFontRefreshPending";

export function renderTreemapChart(selector, data, options) {
  const root = d3.select(selector);
  if (!data.some((d) => d.value > 0)) {
    renderEmptyState(root, options.emptyMessage);
    return;
  }

  requestFontSettledRefresh(root, selector, data, options);

  const rootNode = root.node();
  const isExpanded = isTreemapExpanded(rootNode);
  const { width, height } = measure(rootNode, TREEMAP_FALLBACK_HEIGHT);
  const svg = resetSvg(root, width, height);
  const defs = svg.append("defs");
  const hierarchy = d3.hierarchy({ children: data }).sum((d) => d.value || 0);
  d3
    .treemap()
    .size([width, height])
    .tile(d3.treemapBinary)
    .paddingOuter(TILE_PADDING_OUTER)
    .paddingInner(TILE_PADDING_INNER)
    .round(true)(hierarchy);

  const group = svg
    .selectAll("g")
    .data(hierarchy.leaves())
    .join("g")
    .attr("transform", (d) => `translate(${d.x0},${d.y0})`);

  const blocks = group
    .append("rect")
    .attr("width", (d) => Math.max(0, d.x1 - d.x0))
    .attr("height", (d) => Math.max(0, d.y1 - d.y0))
    .attr("rx", TILE_RADIUS)
    .attr("fill", (d) => DRUG_COLORS[d.data.rawName] || COLORS.fallbackTile)
    .attr("opacity", 0.92);

  group.each(function (d, index) {
    const tile = d3.select(this);
    const tileWidth = Math.max(0, d.x1 - d.x0);
    const tileHeight = Math.max(0, d.y1 - d.y0);
    const clipId = `treemap-clip-${options.year}-${index}`;

    defs
      .append("clipPath")
      .attr("id", clipId)
      .append("rect")
      .attr("width", tileWidth)
      .attr("height", tileHeight)
      .attr("rx", TILE_RADIUS);

    renderTileText(tile, d, tileWidth, tileHeight, clipId, { isExpanded });
  });

  attachTooltip(
    blocks,
    (d) => `<strong>${d.data.name}</strong><br>${options.year}: ${formatNumber(d.data.value)} detections`
  );
}

function renderTileText(tile, leaf, tileWidth, tileHeight, clipId, layoutOptions = {}) {
  if (tileWidth < MIN_LABEL_WIDTH || tileHeight < MIN_LABEL_HEIGHT) {
    return;
  }

  const valueText = d3.format(".2s")(leaf.data.value).replace("G", "B");
  const measurement = tile
    .append("text")
    .attr("class", "treemap-label")
    .attr("x", -9999)
    .attr("y", -9999)
    .style("visibility", "hidden")
    .style("pointer-events", "none");
  const layout = computeTreemapTextLayout(
    measurement,
    leaf.data.name,
    valueText,
    tileWidth,
    tileHeight,
    layoutOptions
  );
  measurement.remove();

  if (!layout) {
    return;
  }

  const textLayer = tile.append("g").attr("clip-path", `url(#${clipId})`);
  const label = textLayer
    .append("text")
    .attr("class", "treemap-label")
    .attr("x", layout.labelX)
    .attr("y", layout.labelY)
    .attr("text-anchor", layout.textAnchor)
    .attr("dominant-baseline", "hanging")
    .style("font-size", `${layout.labelFontSize}px`)
    .style("stroke-width", `${layout.labelStrokeWidth}px`);

  layout.lines.forEach((line, lineIndex) => {
    label
      .append("tspan")
      .attr("x", layout.labelX)
      .attr("dy", lineIndex === 0 ? 0 : layout.labelLineHeight)
      .text(line);
  });

  if (!layout.showValue) {
    return;
  }

  textLayer
    .append("text")
    .attr("class", "treemap-value")
    .attr("x", layout.labelX)
    .attr("y", layout.valueY)
    .attr("text-anchor", layout.textAnchor)
    .attr("dominant-baseline", "hanging")
    .style("font-size", `${layout.valueFontSize}px`)
    .style("stroke-width", `${layout.valueStrokeWidth}px`)
    .text(valueText);
}

function computeTreemapTextLayout(
  measurement,
  label,
  valueText,
  tileWidth,
  tileHeight,
  layoutOptions = {}
) {
  const isExpanded = layoutOptions.isExpanded === true;
  const isCompactTile = tileHeight < 82 || tileWidth < 112;
  const labelInset = clamp(tileWidth * 0.08, LABEL_INSET_MIN, LABEL_INSET_MAX);
  const topInset = clamp(
    tileHeight * 0.08,
    isCompactTile ? COMPACT_LABEL_TOP_INSET_MIN : LABEL_TOP_INSET_MIN,
    LABEL_TOP_INSET_MAX
  );
  const bottomInset = clamp(
    tileHeight * 0.07,
    isCompactTile ? COMPACT_VALUE_BOTTOM_INSET_MIN : VALUE_BOTTOM_INSET_MIN,
    VALUE_BOTTOM_INSET_MAX
  );
  const maxTextWidth = Math.max(24, tileWidth - labelInset * 2);
  const maxLines =
    tileHeight >= 150 || tileWidth >= 180 ? MAX_LABEL_LINES_EXPANDED : MAX_LABEL_LINES_COMPACT;
  const minValueFontSize = isCompactTile ? COMPACT_MIN_VALUE_FONT_SIZE : MIN_VALUE_FONT_SIZE;
  const startingFontSize = Math.floor(
    clamp(
      Math.min(
        tileWidth * LABEL_FONT_WIDTH_FACTOR,
        tileHeight * LABEL_FONT_HEIGHT_FACTOR,
        Math.sqrt(tileWidth * tileHeight) * LABEL_FONT_AREA_FACTOR
      ),
      MIN_LABEL_FONT_SIZE,
      MAX_LABEL_FONT_SIZE
    )
  );

  for (let labelFontSize = startingFontSize; labelFontSize >= MIN_LABEL_FONT_SIZE; labelFontSize -= 1) {
    const lines = wrapTreemapLabel(label, maxTextWidth, measurement, labelFontSize, maxLines);
    if (!lines.length) {
      continue;
    }

    const labelLineHeight = Math.round(labelFontSize * LABEL_LINE_HEIGHT_RATIO);
    const labelBlockHeight = lines.length * labelLineHeight;
    const preferredLabelValueGap = clamp(
      Math.round(labelFontSize * (isCompactTile ? 0.32 : 0.42)),
      isCompactTile ? COMPACT_MIN_LABEL_VALUE_GAP : MIN_LABEL_VALUE_GAP,
      isExpanded ? 18 : 14
    );
    const availableValueSpace = tileHeight - bottomInset - topInset - labelBlockHeight;
    const valueFontSize = fitValueFontSize(
      valueText,
      maxTextWidth,
      measurement,
      Math.floor(clamp(labelFontSize * VALUE_FONT_RATIO, minValueFontSize, MAX_VALUE_FONT_SIZE)),
      minValueFontSize
    );
    const labelValueGap = Math.min(
      preferredLabelValueGap,
      Math.max(isCompactTile ? COMPACT_MIN_LABEL_VALUE_GAP : MIN_LABEL_VALUE_GAP, availableValueSpace - valueFontSize)
    );
    const preferredValueY = topInset + labelBlockHeight + labelValueGap;
    const maxValueY = tileHeight - bottomInset - valueFontSize;

    if (preferredValueY <= maxValueY) {
      return buildTreemapLayoutPosition({
        bottomInset,
        isExpanded,
        labelFontSize,
        labelLineHeight,
        labelInset,
        labelStrokeWidth: clamp(labelFontSize * 0.16, 2, 4.5),
        labelValueGap,
        lines,
        showValue: true,
        tileHeight,
        tileWidth,
        topInset,
        valueFontSize,
        valueStrokeWidth: clamp(valueFontSize * 0.15, 2, 4),
      });
    }
  }

  for (let labelFontSize = startingFontSize; labelFontSize >= MIN_LABEL_FONT_SIZE; labelFontSize -= 1) {
    const lines = wrapTreemapLabel(label, maxTextWidth, measurement, labelFontSize, maxLines);
    if (!lines.length) {
      continue;
    }

    const labelLineHeight = Math.round(labelFontSize * LABEL_LINE_HEIGHT_RATIO);
    const labelBlockHeight = lines.length * labelLineHeight;
    const maxLabelBottom = tileHeight - bottomInset;

    if (topInset + labelBlockHeight <= maxLabelBottom) {
      return buildTreemapLayoutPosition({
        bottomInset,
        isExpanded,
        labelFontSize,
        labelLineHeight,
        labelInset,
        labelStrokeWidth: clamp(labelFontSize * 0.16, 2, 4.5),
        lines,
        showValue: false,
        tileHeight,
        tileWidth,
        topInset,
      });
    }
  }

  return null;
}

function buildTreemapLayoutPosition(config) {
  const labelBlockHeight = config.lines.length * config.labelLineHeight;
  const totalBlockHeight = config.showValue
    ? labelBlockHeight + config.labelValueGap + config.valueFontSize
    : labelBlockHeight;

  if (config.isExpanded) {
    const centeredTop = (config.tileHeight - totalBlockHeight) / 2;
    const maxTop = config.tileHeight - config.bottomInset - totalBlockHeight;
    const labelY = clamp(centeredTop, config.topInset, Math.max(config.topInset, maxTop));

    return {
      ...config,
      labelX: config.tileWidth / 2,
      labelY,
      textAnchor: "middle",
      valueY: config.showValue ? labelY + labelBlockHeight + config.labelValueGap : null,
    };
  }

  return {
    ...config,
    labelX: config.labelInset,
    labelY: config.topInset,
    textAnchor: "start",
    valueY: config.showValue ? config.topInset + labelBlockHeight + config.labelValueGap : null,
  };
}

function wrapTreemapLabel(label, maxTextWidth, measurement, fontSize, maxLines) {
  const words = label.trim().split(/\s+/).filter(Boolean);
  if (!words.length) {
    return [];
  }

  measurement.attr("class", "treemap-label").style("font-size", `${fontSize}px`);
  const lines = [];
  const queue = [...words];

  while (queue.length && lines.length < maxLines) {
    let line = "";

    while (queue.length) {
      const word = queue[0];
      const nextLine = line ? `${line} ${word}` : word;

      if (measureTreemapText(measurement, nextLine) <= maxTextWidth) {
        line = nextLine;
        queue.shift();
        continue;
      }

      if (line) {
        break;
      }

      const [fittedToken, remainder] = fitTokenToWidth(word, maxTextWidth, measurement);
      if (!fittedToken) {
        break;
      }

      line = fittedToken;
      if (remainder) {
        queue[0] = remainder;
      } else {
        queue.shift();
      }
      break;
    }

    if (!line) {
      break;
    }

    lines.push(line);
  }

  if (queue.length && lines.length) {
    lines[lines.length - 1] = truncateTextToWidth(
      `${lines[lines.length - 1]}...`,
      maxTextWidth,
      measurement
    );
  }

  return lines;
}

function fitTokenToWidth(token, maxTextWidth, measurement) {
  if (measureTreemapText(measurement, token) <= maxTextWidth) {
    return [token, ""];
  }

  let fittedToken = token.slice(0, 1);

  for (let index = 2; index <= token.length; index += 1) {
    const candidate = token.slice(0, index);
    if (measureTreemapText(measurement, candidate) > maxTextWidth) {
      return [token.slice(0, index - 1), token.slice(index - 1)];
    }
    fittedToken = candidate;
  }

  return [fittedToken, ""];
}

function fitValueFontSize(
  valueText,
  maxTextWidth,
  measurement,
  preferredFontSize,
  minFontSize = MIN_VALUE_FONT_SIZE
) {
  for (let fontSize = preferredFontSize; fontSize >= minFontSize; fontSize -= 1) {
    measurement.attr("class", "treemap-value").style("font-size", `${fontSize}px`);
    if (measureTreemapText(measurement, valueText) <= maxTextWidth) {
      return fontSize;
    }
  }

  return minFontSize;
}

function truncateTextToWidth(text, maxTextWidth, measurement) {
  if (measureTreemapText(measurement, text) <= maxTextWidth) {
    return text;
  }

  let trimmed = text.replace(/\.\.\.$/, "");
  while (trimmed.length > 1 && measureTreemapText(measurement, `${trimmed}...`) > maxTextWidth) {
    trimmed = trimmed.slice(0, -1);
  }

  return trimmed.length ? `${trimmed}...` : text;
}

function measureTreemapText(measurement, text) {
  measurement.text(text);
  return measurement.node()?.getComputedTextLength?.() ?? 0;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function isTreemapExpanded(rootNode) {
  return rootNode?.closest(".chart-card")?.classList.contains("chart-expanded") ?? false;
}

function requestFontSettledRefresh(root, selector, data, options) {
  const node = root.node();
  if (node) {
    node.__treemapPendingRender = { selector, data, options };
  }

  if (
    !node ||
    node.dataset[FONT_REFRESH_FLAG] === "true" ||
    node.dataset[FONT_REFRESH_PENDING_FLAG] === "true" ||
    !document.fonts?.ready
  ) {
    return;
  }

  node.dataset[FONT_REFRESH_PENDING_FLAG] = "true";

  document.fonts.ready.then(() => {
    window.requestAnimationFrame(() => {
      if (!node.isConnected) {
        return;
      }

      const pendingRender = node.__treemapPendingRender;
      node.dataset[FONT_REFRESH_FLAG] = "true";
      delete node.dataset[FONT_REFRESH_PENDING_FLAG];
      renderTreemapChart(
        pendingRender?.selector || selector,
        pendingRender?.data || data,
        pendingRender?.options || options
      );
    });
  });
}
