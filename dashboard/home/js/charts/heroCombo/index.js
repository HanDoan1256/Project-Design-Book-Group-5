// File: home/js/charts/heroCombo/index.js
const VOLUME_SERIES = [
  {
    key: "breath",
    label: "Breath tests",
    axisLabel: "Breath tests",
    color: "#355FA8",
  },
  {
    key: "drug",
    label: "Drug tests",
    axisLabel: "Drug tests",
    color: "#73D2FF",
  },
];

const RATE_SERIES = [
  {
    key: "breathPositiveRate",
    countKey: "breathPositive",
    label: "Breath positive rate",
    axisLabel: "Breath positive rate",
    color: "#F29A4A",
  },
  {
    key: "drugPositiveRate",
    countKey: "drugPositive",
    label: "Drug positive rate",
    axisLabel: "Drug positive rate",
    color: "#53D7FF",
  },
];

const ALL_SERIES = [...VOLUME_SERIES, ...RATE_SERIES];

const MIN_WIDTH = 360;
const CHART_HEIGHT = 700;
const CHART_MARGIN = { top: 56, right: 84, bottom: 118, left: 82 };
const PANEL_GAP = 42;
const LEGEND_ROW_GAP = 22;
const LEGEND_ITEM_GAP = 28;
const LEGEND_SWATCH_GAP = 12;
const LEGEND_HIT_HEIGHT = 26;
const LEGEND_TOP_OFFSET = 88;
const VOLUME_PANEL_RATIO = 0.56;
const BAR_TOP_RADIUS = 5;
const HITBOX_MIN_WIDTH = 14;
const HOVER_POINT_RADIUS = 5.5;
const INTRO_ANIMATION_MS = 700;
const VOLUME_BAR_TRANSITION_MS = 460;
const RATE_PANEL_TRANSITION_MS = 460;
const BAR_STAGGER_MS = 18;
const LINE_STAGGER_MS = 140;
const DOT_STAGGER_MS = 16;
const VOLUME_BAR_OPACITY = 0.9;
const RATE_LINE_OPACITY = 1;

const formatCount = d3.format(",");
const formatCompact = d3.format(".2s");
const formatRate = d3.format(".1f");
const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

const seriesVisibilityState = ALL_SERIES.reduce((state, series) => {
  state[series.key] = true;
  return state;
}, {});

export function renderHomeHeroComboChart(selector, rows, tooltipSelector) {
  const root = d3.select(selector);
  const node = root.node();

  if (!node || !rows?.length) {
    root.selectAll("svg").remove();
    root.html('<div class="home-chart-empty">Homepage chart data is unavailable.</div>');
    return;
  }

  const width = Math.max(
    MIN_WIDTH,
    Math.round(node.getBoundingClientRect().width || node.clientWidth || MIN_WIDTH)
  );
  const height = Math.round(node.clientHeight || CHART_HEIGHT);

  root.selectAll(".home-chart-empty").remove();

  const svg = root
    .selectAll("svg")
    .data([null])
    .join("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("preserveAspectRatio", "xMidYMid meet")
    .style("width", "100%")
    .style("height", "100%");

  const layout = buildLayout(width, height);
  const scales = buildScales(rows, layout);

  renderVolumePanel(svg, rows, layout, scales);
  renderRatePanel(svg, rows, layout, scales, width);
  renderLegend(svg, selector, rows, tooltipSelector, layout, width, height);
  renderHoverLayer(svg, rows, layout, scales, tooltipSelector);
}

function buildLayout(width, height) {
  const innerWidth = width - CHART_MARGIN.left - CHART_MARGIN.right;
  const availableHeight = height - CHART_MARGIN.top - CHART_MARGIN.bottom;
  const volumeHeight = Math.round((availableHeight - PANEL_GAP) * VOLUME_PANEL_RATIO);
  const rateHeight = availableHeight - PANEL_GAP - volumeHeight;
  const rateTop = CHART_MARGIN.top + volumeHeight + PANEL_GAP;

  return {
    innerWidth,
    legendY: CHART_MARGIN.top + availableHeight + LEGEND_TOP_OFFSET,
    volumeHeight,
    rateHeight,
    rateTop,
    totalPlotHeight: availableHeight,
  };
}

function buildScales(rows, layout) {
  const visibleVolumeSeries = getVisibleSeries(VOLUME_SERIES);
  const visibleRateSeries = getVisibleSeries(RATE_SERIES);
  const xYear = d3
    .scaleBand()
    .domain(rows.map((row) => row.year))
    .range([0, layout.innerWidth])
    .padding(0.22);

  const xVolumeSeries = d3
    .scaleBand()
    .domain(
      visibleVolumeSeries.length
        ? visibleVolumeSeries.map((series) => series.key)
        : VOLUME_SERIES.map((series) => series.key)
    )
    .range([0, xYear.bandwidth()])
    .padding(0.18);

  const volume = buildPanelScaleState(
    rows,
    visibleVolumeSeries,
    layout.volumeHeight,
    layout.innerWidth,
    {
      sharedAxisLabel: "Tests conducted",
    }
  );
  const rate = buildPanelScaleState(
    rows,
    visibleRateSeries,
    layout.rateHeight,
    layout.innerWidth,
    {
      sharedAxisLabel: "Positive rate",
    }
  );

  return {
    xYear,
    xVolumeSeries,
    volume,
    rate,
  };
}

function renderVolumePanel(svg, rows, layout, scales) {
  const panel = svg
    .selectAll(".home-volume-panel")
    .data([null])
    .join((enter) => {
      const group = enter.append("g").attr("class", "home-volume-panel");
      group.append("text").attr("class", "home-panel-label");
      group.append("g").attr("class", "home-volume-grid-layer");
      group.append("g").attr("class", "home-volume-axis-layer");
      group.append("g").attr("class", "home-volume-bars");
      group.append("g").attr("class", "home-volume-empty-layer");
      return group;
    })
    .attr("transform", `translate(${CHART_MARGIN.left},${CHART_MARGIN.top})`);

  panel
    .select(".home-panel-label")
    .attr("x", 0)
    .attr("y", -18)
    .text("Testing volume");

  const gridLayer = panel.select(".home-volume-grid-layer");
  const axisLayer = panel.select(".home-volume-axis-layer");
  const emptyLayer = panel.select(".home-volume-empty-layer");
  const transition = createVolumePanelTransition();

  emptyLayer.selectAll("*").remove();

  if (scales.volume.visibleSeries.length) {
    updateVolumeGrid(
      gridLayer,
      scales.volume.scale,
      layout.innerWidth,
      layout.volumeHeight,
      transition
    );
    updateVolumeAxis(axisLayer, scales.volume.axis, layout.volumeHeight, transition);
  } else {
    gridLayer.selectAll("*").remove();
    axisLayer.selectAll("*").remove();
    renderPanelEmptyState(
      emptyLayer,
      layout.innerWidth,
      layout.volumeHeight,
      "All testing volume series hidden."
    );
  }

  renderVolumeBars(panel.select(".home-volume-bars"), rows, layout, scales, transition);
}

function renderRatePanel(svg, rows, layout, scales, width) {
  const panel = svg
    .selectAll(".home-rate-panel")
    .data([null])
    .join((enter) => {
      const group = enter.append("g").attr("class", "home-rate-panel");
      group.append("text").attr("class", "home-panel-label");
      group.append("g").attr("class", "home-rate-grid-layer");
      group.append("g").attr("class", "home-rate-axis-layer");
      group.append("g").attr("class", "home-rate-series-layer");
      group.append("g").attr("class", "home-rate-x-axis");
      group.append("text").attr("class", "home-axis-title home-rate-x-axis-title");
      group.append("g").attr("class", "home-rate-empty-layer");
      return group;
    })
    .attr("transform", `translate(${CHART_MARGIN.left},${layout.rateTop})`);

  panel
    .select(".home-panel-label")
    .attr("x", 0)
    .attr("y", -18)
    .text("Positive rates");

  const gridLayer = panel.select(".home-rate-grid-layer");
  const axisLayer = panel.select(".home-rate-axis-layer");
  const seriesLayer = panel.select(".home-rate-series-layer");
  const emptyLayer = panel.select(".home-rate-empty-layer");
  const transition = createRatePanelTransition();

  emptyLayer.selectAll("*").remove();

  if (scales.rate.visibleSeries.length) {
    updateRateGrid(
      gridLayer,
      scales.rate.scale,
      layout.innerWidth,
      layout.rateHeight,
      transition
    );
    updateRateAxis(axisLayer, scales.rate.axis, layout.rateHeight, transition);
  } else {
    gridLayer.selectAll("*").remove();
    axisLayer.selectAll("*").remove();
    renderPanelEmptyState(
      emptyLayer,
      layout.innerWidth,
      layout.rateHeight,
      "All positive rate series hidden."
    );
  }

  const tickStep = width < 700 ? 2 : 1;
  const yearTicks = rows
    .map((row) => row.year)
    .filter((year, index, list) => index === 0 || index === list.length - 1 || index % tickStep === 0);

  panel
    .select(".home-rate-x-axis")
    .attr("class", "home-chart-axis home-x-axis home-rate-x-axis")
    .attr("transform", `translate(0,${layout.rateHeight})`)
    .call(d3.axisBottom(scales.xYear).tickValues(yearTicks).tickFormat(d3.format("d")));

  panel
    .select(".home-rate-x-axis-title")
    .attr("x", layout.innerWidth / 2)
    .attr("y", layout.rateHeight + 42)
    .attr("text-anchor", "middle")
    .text("Year");

  renderRateSeries(seriesLayer, rows, layout, scales, transition);
}

function renderPanelGrid(panel, yScale, width, height) {
  panel
    .append("g")
    .attr("class", "home-chart-grid")
    .call(d3.axisLeft(yScale).ticks(4).tickSize(-width).tickFormat(""))
    .call((group) => group.select(".domain").remove());

  panel
    .append("line")
    .attr("class", "home-panel-baseline")
    .attr("x1", 0)
    .attr("x2", width)
    .attr("y1", height)
    .attr("y2", height);
}

function updateVolumeGrid(layer, yScale, width, height, transition) {
  const gridGroup = layer
    .selectAll(".home-chart-grid")
    .data([null])
    .join("g")
    .attr("class", "home-chart-grid");

  gridGroup
    .interrupt("home-volume-scale")
    .transition(transition)
    .call(d3.axisLeft(yScale).ticks(4).tickSize(-width).tickFormat(""));

  gridGroup.select(".domain").remove();

  layer
    .selectAll(".home-panel-baseline")
    .data([null])
    .join("line")
    .attr("class", "home-panel-baseline")
    .interrupt("home-volume-scale")
    .transition(transition)
    .attr("x1", 0)
    .attr("x2", width)
    .attr("y1", height)
    .attr("y2", height);
}

function renderPanelAxis(panel, axisConfig, panelHeight) {
  if (!axisConfig) {
    return;
  }

  renderYAxis(
    panel,
    axisConfig.scale,
    axisConfig.axisX,
    axisConfig.side,
    axisConfig.title,
    axisConfig.titleX,
    panelHeight,
    axisConfig.className
  );
}

function updateVolumeAxis(layer, axisConfig, panelHeight, transition) {
  if (!axisConfig) {
    layer.selectAll("*").remove();
    return;
  }

  const axisFactory = axisConfig.side === "start" ? d3.axisLeft : d3.axisRight;
  const tickFormat =
    axisConfig.title.includes("rate")
      ? (value) => `${formatRate(value)}%`
      : (value) => formatCompact(value).replace("G", "B");

  const axisGroup = layer
    .selectAll(".home-volume-y-axis")
    .data([axisConfig])
    .join("g")
    .attr("class", (datum) => `home-chart-axis home-volume-y-axis ${datum.className}`)
    .attr("transform", (datum) => `translate(${datum.axisX},0)`);

  axisGroup
    .interrupt("home-volume-scale")
    .transition(transition)
    .call(axisFactory(axisConfig.scale).ticks(4).tickFormat(tickFormat));

  axisGroup.select(".domain").remove();

  layer
    .selectAll(".home-volume-y-axis-title")
    .data([axisConfig])
    .join("text")
    .attr(
      "class",
      (datum) => `home-axis-title home-volume-y-axis-title ${datum.className}-title`
    )
    .attr("text-anchor", "middle")
    .call((selection) =>
      updateAxisTitleTransition(
        selection,
        panelHeight,
        transition,
        getVolumeBarTransitionDuration(),
        "home-volume-scale"
      )
    );
}

function updateRateGrid(layer, yScale, width, height, transition) {
  const gridGroup = layer
    .selectAll(".home-chart-grid")
    .data([null])
    .join("g")
    .attr("class", "home-chart-grid");

  gridGroup
    .interrupt("home-rate-scale")
    .transition(transition)
    .call(d3.axisLeft(yScale).ticks(4).tickSize(-width).tickFormat(""));

  gridGroup.select(".domain").remove();

  layer
    .selectAll(".home-panel-baseline")
    .data([null])
    .join("line")
    .attr("class", "home-panel-baseline")
    .interrupt("home-rate-scale")
    .transition(transition)
    .attr("x1", 0)
    .attr("x2", width)
    .attr("y1", height)
    .attr("y2", height);
}

function updateRateAxis(layer, axisConfig, panelHeight, transition) {
  if (!axisConfig) {
    layer.selectAll("*").remove();
    return;
  }

  const axisFactory = axisConfig.side === "start" ? d3.axisLeft : d3.axisRight;
  const tickFormat =
    axisConfig.title.includes("rate")
      ? (value) => `${formatRate(value)}%`
      : (value) => formatCompact(value).replace("G", "B");

  const axisGroup = layer
    .selectAll(".home-rate-y-axis")
    .data([axisConfig])
    .join("g")
    .attr("class", (datum) => `home-chart-axis home-rate-y-axis ${datum.className}`)
    .attr("transform", (datum) => `translate(${datum.axisX},0)`);

  axisGroup
    .interrupt("home-rate-scale")
    .transition(transition)
    .call(axisFactory(axisConfig.scale).ticks(4).tickFormat(tickFormat));

  axisGroup.select(".domain").remove();

  layer
    .selectAll(".home-rate-y-axis-title")
    .data([axisConfig])
    .join("text")
    .attr(
      "class",
      (datum) => `home-axis-title home-rate-y-axis-title ${datum.className}-title`
    )
    .attr("text-anchor", "middle")
    .call((selection) =>
      updateAxisTitleTransition(
        selection,
        panelHeight,
        transition,
        getRatePanelTransitionDuration(),
        "home-rate-scale"
      )
    );
}

function updateAxisTitleTransition(
  selection,
  panelHeight,
  transition,
  duration,
  transitionName
) {
  selection.each(function (datum) {
    const title = d3.select(this);
    const nextText = datum.title;
    const nextTransform = `translate(${datum.titleX},${panelHeight / 2}) rotate(${
      datum.side === "start" ? -90 : 90
    })`;
    const previousText = title.attr("data-axis-title") || "";

    title
      .attr("text-anchor", "middle")
      .interrupt(transitionName);

    if (!previousText || previousText === nextText || duration === 0) {
      title
        .attr("data-axis-title", nextText)
        .text(nextText)
        .transition(transition)
        .style("opacity", 1)
        .attr("transform", nextTransform);
      return;
    }

    const halfDuration = Math.max(120, Math.round(duration / 2));

    title
      .transition(transitionName)
      .duration(halfDuration)
      .ease(d3.easeCubicOut)
      .style("opacity", 0)
      .attr("transform", nextTransform)
      .on("end", function () {
        d3.select(this)
          .attr("data-axis-title", nextText)
          .text(nextText)
          .transition(transitionName)
          .duration(halfDuration)
          .ease(d3.easeCubicOut)
          .style("opacity", 1)
          .attr("transform", nextTransform);
      });
  });
}

function renderYAxis(
  panel,
  yScale,
  axisX,
  side,
  title,
  titleX,
  panelHeight,
  className,
  isVisible = true
) {
  const axisFactory = side === "start" ? d3.axisLeft : d3.axisRight;
  const tickFormat =
    title.includes("rate")
      ? (value) => `${formatRate(value)}%`
      : (value) => formatCompact(value).replace("G", "B");

  panel
    .append("g")
    .attr("class", `home-chart-axis ${className}`)
    .attr("transform", `translate(${axisX},0)`)
    .style("display", isVisible ? null : "none")
    .call(axisFactory(yScale).ticks(4).tickFormat(tickFormat));

  panel
    .append("text")
    .attr("class", `home-axis-title ${className}-title`)
    .attr("transform", `translate(${titleX},${panelHeight / 2}) rotate(${side === "start" ? -90 : 90})`)
    .attr("text-anchor", "middle")
    .style("display", isVisible ? null : "none")
    .text(title);
}

function renderPanelEmptyState(panel, width, height, message) {
  panel
    .append("text")
    .attr("class", "home-panel-empty-state")
    .attr("x", width / 2)
    .attr("y", Math.max(26, height / 2))
    .attr("text-anchor", "middle")
    .text(message);
}

function renderLegend(svg, selector, rows, tooltipSelector, layout, width, height) {
  svg.selectAll(".home-chart-legend").remove();
  const positionedItems = buildLegendPositions(width);
  const legend = svg
    .append("g")
    .attr("class", "home-chart-legend")
    .attr(
      "transform",
      `translate(${(width - positionedItems.totalWidth) / 2},${Math.min(
        height - positionedItems.totalHeight - 4,
        layout.legendY
      )})`
    );

  const items = legend
    .selectAll("g")
    .data(positionedItems.items, (item) => item.key)
    .join("g")
    .attr("class", (item) =>
      `home-legend-item${seriesVisibilityState[item.key] ? "" : " is-disabled"}`
    )
    .attr("transform", (item) => `translate(${item.x},${item.y})`)
    .attr("role", "button")
    .attr("tabindex", 0)
    .attr("aria-pressed", (item) =>
      seriesVisibilityState[item.key] ? "true" : "false"
    )
    .on("click.homeLegend", (_, item) => {
      toggleSeriesVisibility(item.key);
      renderHomeHeroComboChart(selector, rows, tooltipSelector);
    })
    .on("keydown.homeLegend", (event, item) => {
      if (event.key !== "Enter" && event.key !== " ") {
        return;
      }

      event.preventDefault();
      toggleSeriesVisibility(item.key);
      renderHomeHeroComboChart(selector, rows, tooltipSelector);
    });

  items
    .append("rect")
    .attr("class", "home-legend-hitbox")
    .attr("x", -10)
    .attr("y", -6)
    .attr("width", (item) => item.width + 20)
    .attr("height", LEGEND_HIT_HEIGHT)
    .attr("rx", 13);

  items
    .append("circle")
    .attr("class", "home-legend-swatch")
    .attr("r", 5)
    .attr("cx", 5)
    .attr("cy", 7)
    .attr("fill", (item) => item.color);

  items
    .append("text")
    .attr("class", "home-legend-label")
    .attr("x", 5 + LEGEND_SWATCH_GAP)
    .attr("y", 11)
    .text((item) => item.label);
}

function renderHoverLayer(svg, rows, layout, scales, tooltipSelector) {
  svg.selectAll(".home-hover-layer").remove();
  const overlay = svg
    .append("g")
    .attr("class", "home-hover-layer")
    .attr("transform", `translate(${CHART_MARGIN.left},${CHART_MARGIN.top})`);

  const guides = overlay
    .append("g")
    .attr("class", "home-hover-guides")
    .style("opacity", 0);

  guides
    .append("line")
    .attr("class", "home-hover-guide")
    .attr("y1", 0)
    .attr("y2", layout.volumeHeight)
    .style("display", scales.volume.visibleSeries.length ? null : "none");

  guides
    .append("line")
    .attr("class", "home-hover-guide")
    .attr("y1", layout.volumeHeight + PANEL_GAP)
    .attr("y2", layout.volumeHeight + PANEL_GAP + layout.rateHeight)
    .style("display", scales.rate.visibleSeries.length ? null : "none");

  const hoverPoints = overlay
    .append("g")
    .attr("class", "home-hover-points")
    .style("opacity", 0);

  overlay
    .append("g")
    .selectAll("rect")
    .data(rows)
    .join("rect")
    .attr("class", "home-hover-hitbox")
    .attr("x", (row) => scales.xYear(row.year))
    .attr("y", 0)
    .attr("width", Math.max(HITBOX_MIN_WIDTH, scales.xYear.bandwidth()))
    .attr("height", layout.volumeHeight + PANEL_GAP + layout.rateHeight)
    .on("mousemove.homeHover", (event, row) => {
      updateHoverState(svg, row, layout, scales, guides, hoverPoints);
      showTooltip(event, row, tooltipSelector);
    })
    .on("mouseleave.homeHover", () => {
      clearHoverState(svg, guides, hoverPoints);
      hideTooltip(tooltipSelector);
    });
}

function updateHoverState(svg, row, layout, scales, guides, hoverPoints) {
  const centerX = scales.xYear(row.year) + scales.xYear.bandwidth() / 2;
  guides
    .style("opacity", 1)
    .selectAll(".home-hover-guide")
    .attr("x1", centerX)
    .attr("x2", centerX);

  const volumePoints = scales.volume.visibleSeries.map((series) => {
    const yScale = getSeriesScale(scales.volume, series.key);
    return {
      key: series.key,
      x:
        scales.xYear(row.year) +
        scales.xVolumeSeries(series.key) +
        scales.xVolumeSeries.bandwidth() / 2,
      y: yScale(row[series.key]),
      color: series.color,
    };
  });

  const ratePoints = scales.rate.visibleSeries.map((series) => {
    const yScale = getSeriesScale(scales.rate, series.key);
    return {
      key: series.key,
      x: centerX,
      y: layout.volumeHeight + PANEL_GAP + yScale(row[series.key]),
      color: series.color,
    };
  });

  const points = [...volumePoints, ...ratePoints];

  hoverPoints
    .style("opacity", 1)
    .selectAll("circle")
    .data(points, (point) => point.key)
    .join("circle")
    .attr("class", "home-hover-point")
    .attr("cx", (point) => point.x)
    .attr("cy", (point) => point.y)
    .attr("r", HOVER_POINT_RADIUS)
    .attr("fill", (point) => point.color);

  svg
    .selectAll(".home-volume-bar")
    .classed("is-dimmed", (datum) => datum.year !== row.year);
  svg
    .selectAll(".home-rate-dot")
    .classed("is-dimmed", (datum) => datum.year !== row.year);
}

function renderVolumeBars(layer, rows, layout, scales, transition) {
  const visibleSeriesKeys = new Set(scales.volume.visibleSeries.map((series) => series.key));
  const barData = rows.flatMap((row) =>
    VOLUME_SERIES.map((series) => ({
      key: `${series.key}-${row.year}`,
      row,
      year: row.year,
      series,
      isVisible: visibleSeriesKeys.has(series.key),
    }))
  );

  const bars = layer
    .selectAll(".home-volume-bar")
    .data(barData, (datum) => datum.key);

  bars
    .exit()
    .interrupt("home-volume-scale")
    .remove();

  const enteredBars = bars
    .enter()
    .append("path")
    .attr("class", (datum) => `home-volume-bar home-volume-bar-${datum.series.key}`)
    .attr("data-year", (datum) => datum.year)
    .attr("fill", (datum) => datum.series.color)
    .each(function (datum) {
      const startGeometry = datum.isVisible
        ? getCollapsedVolumeBarGeometry(datum.row, datum.series.key, layout, scales)
        : getHiddenVolumeBarGeometry(null, datum.row, datum.series.key, layout, scales);

      this.__barGeometry = startGeometry;
      this.__volumeVisible = false;
    })
    .attr("d", function () {
      return buildBarPathFromGeometry(this.__barGeometry);
    })
    .attr("opacity", 0);

  enteredBars
    .merge(bars)
    .attr("class", (datum) => `home-volume-bar home-volume-bar-${datum.series.key}`)
    .attr("data-year", (datum) => datum.year)
    .attr("fill", (datum) => datum.series.color)
    .each(function (datum) {
      const bar = d3.select(this);
      const wasVisible = this.__volumeVisible === true;
      const isEntering = datum.isVisible && !wasVisible;
      const startGeometry = isEntering
        ? getCollapsedVolumeBarGeometry(datum.row, datum.series.key, layout, scales)
        : this.__barGeometry ||
          getHiddenVolumeBarGeometry(null, datum.row, datum.series.key, layout, scales);
      const targetGeometry = datum.isVisible
        ? getVisibleVolumeBarGeometry(datum.row, datum.series.key, layout, scales)
        : getHiddenVolumeBarGeometry(startGeometry, datum.row, datum.series.key, layout, scales);

      this.__barGeometry = startGeometry;
      this.__volumeVisible = datum.isVisible;

      bar
        .interrupt("home-volume-scale")
        .attr("d", buildBarPathFromGeometry(startGeometry))
        .attr("opacity", isEntering ? 0 : datum.isVisible || wasVisible ? VOLUME_BAR_OPACITY : 0)
        .transition(transition)
        .attrTween("d", function () {
          const interpolateGeometry = interpolateBarGeometry(startGeometry, targetGeometry);
          return (time) => {
            const geometry = interpolateGeometry(time);
            this.__barGeometry = geometry;
            return buildBarPathFromGeometry(geometry);
          };
        })
        .attr("opacity", datum.isVisible ? VOLUME_BAR_OPACITY : 0)
        .on("end", function () {
          this.__barGeometry = targetGeometry;
        });
    });
}

function renderRateSeries(layer, rows, layout, scales, transition) {
  const visibleSeriesKeys = new Set(scales.rate.visibleSeries.map((series) => series.key));

  const linePaths = layer
    .selectAll(".home-rate-line")
    .data(RATE_SERIES, (series) => series.key);

  linePaths
    .enter()
    .append("path")
    .attr("class", (series) => `home-rate-line home-rate-line-${series.key}`)
    .attr("fill", "none")
    .attr("stroke", (series) => series.color)
    .each(function () {
      this.__ratePoints = [];
      this.__rateVisible = false;
    })
    .merge(linePaths)
    .attr("class", (series) => `home-rate-line home-rate-line-${series.key}`)
    .attr("stroke", (series) => series.color)
    .each(function (series) {
      const path = d3.select(this);
      const isVisible = visibleSeriesKeys.has(series.key);
      const wasVisible = this.__rateVisible === true;
      const isEntering = isVisible && !wasVisible;
      const startPoints = isEntering
        ? getCollapsedRatePoints(rows, layout, scales)
        : this.__ratePoints?.length
          ? this.__ratePoints
          : getCollapsedRatePoints(rows, layout, scales);
      const targetPoints = isVisible
        ? getVisibleRatePoints(rows, series.key, layout, scales)
        : getHiddenRatePoints(startPoints, rows, layout, scales);

      this.__ratePoints = startPoints;
      this.__rateVisible = isVisible;

      path
        .interrupt("home-rate-scale")
        .attr("d", buildRateLinePath(startPoints))
        .attr("opacity", isEntering ? 0 : isVisible || wasVisible ? RATE_LINE_OPACITY : 0)
        .transition(transition)
        .attrTween("d", function () {
          const interpolatePoints = interpolateRatePoints(startPoints, targetPoints);
          return (time) => {
            const points = interpolatePoints(time);
            this.__ratePoints = points;
            return buildRateLinePath(points);
          };
        })
        .attr("opacity", isVisible ? RATE_LINE_OPACITY : 0)
        .on("end", function () {
          this.__ratePoints = targetPoints;
        });
    });

  const dotData = rows.flatMap((row) =>
    RATE_SERIES.map((series) => ({
      key: `${series.key}-${row.year}`,
      row,
      year: row.year,
      series,
      isVisible: visibleSeriesKeys.has(series.key),
    }))
  );

  const dots = layer
    .selectAll(".home-rate-dot")
    .data(dotData, (datum) => datum.key);

  dots
    .enter()
    .append("circle")
    .attr("class", (datum) => `home-rate-dot home-rate-dot-${datum.series.key}`)
    .attr("data-year", (datum) => datum.year)
    .attr("r", 4.6)
    .attr("fill", (datum) => datum.series.color)
    .each(function (datum) {
      const x = getRatePointX(datum.row, scales);
      this.__rateDotX = x;
      this.__rateDotY = layout.rateHeight;
      this.__rateDotVisible = false;
    })
    .attr("cx", function () {
      return this.__rateDotX;
    })
    .attr("cy", layout.rateHeight)
    .attr("opacity", 0)
    .merge(dots)
    .attr("class", (datum) => `home-rate-dot home-rate-dot-${datum.series.key}`)
    .attr("data-year", (datum) => datum.year)
    .attr("fill", (datum) => datum.series.color)
    .each(function (datum) {
      const dot = d3.select(this);
      const targetX = getRatePointX(datum.row, scales);
      const targetY = datum.isVisible
        ? getRatePointY(datum.row, datum.series.key, scales)
        : layout.rateHeight;
      const wasVisible = this.__rateDotVisible === true;
      const isEntering = datum.isVisible && !wasVisible;
      const startX = isEntering ? targetX : this.__rateDotX ?? targetX;
      const startY = isEntering ? layout.rateHeight : this.__rateDotY ?? layout.rateHeight;

      this.__rateDotX = startX;
      this.__rateDotY = startY;
      this.__rateDotVisible = datum.isVisible;

      dot
        .interrupt("home-rate-scale")
        .attr("cx", startX)
        .attr("cy", startY)
        .attr("opacity", isEntering ? 0 : datum.isVisible || wasVisible ? 1 : 0)
        .transition(transition)
        .attr("cx", targetX)
        .attr("cy", targetY)
        .attr("opacity", datum.isVisible ? 1 : 0)
        .on("end", function () {
          this.__rateDotX = targetX;
          this.__rateDotY = targetY;
        });
    });
}

function clearHoverState(svg, guides, hoverPoints) {
  guides.style("opacity", 0);
  hoverPoints.style("opacity", 0).selectAll("circle").remove();
  svg.selectAll(".home-volume-bar, .home-rate-dot").classed("is-dimmed", false);
}

function showTooltip(event, row, tooltipSelector) {
  const tooltip = d3.select(tooltipSelector);
  if (tooltip.empty()) {
    return;
  }

  tooltip
    .html(buildTooltipMarkup(row))
    .attr("hidden", null)
    .style("left", `${Math.min(window.innerWidth - 300, event.clientX + 16)}px`)
    .style("top", `${Math.min(window.innerHeight - 180, event.clientY + 16)}px`);
}

function hideTooltip(tooltipSelector) {
  const tooltip = d3.select(tooltipSelector);
  if (!tooltip.empty()) {
    tooltip.attr("hidden", true);
  }
}

function isSeriesVisible(key) {
  return seriesVisibilityState[key] !== false;
}

function getVisibleSeries(seriesList) {
  return seriesList.filter((series) => isSeriesVisible(series.key));
}

function buildPanelScaleState(rows, visibleSeries, panelHeight, panelWidth, options = {}) {
  if (!visibleSeries.length) {
    return {
      axis: null,
      mode: "none",
      scale: null,
      scalesByKey: {},
      visibleSeries,
    };
  }

  if (visibleSeries.length === 1) {
    const [series] = visibleSeries;
    const scale = createPanelYScale(rows, panelHeight, [series.key]);
    return {
      axis: {
        axisX: 0,
        className: getAxisClassName(series),
        scale,
        side: "start",
        title: series.axisLabel,
        titleX: -58,
      },
      mode: "single",
      scale,
      scalesByKey: { [series.key]: scale },
      visibleSeries,
    };
  }

  const scale = createPanelYScale(
    rows,
    panelHeight,
    visibleSeries.map((series) => series.key)
  );

  return {
    axis: {
      axisX: 0,
      className: "home-axis-shared",
      scale,
      side: "start",
      title: options.sharedAxisLabel || "Value",
      titleX: -58,
    },
    mode: "shared",
    scale,
    scalesByKey: visibleSeries.reduce((scaleMap, series) => {
      scaleMap[series.key] = scale;
      return scaleMap;
    }, {}),
    visibleSeries,
  };
}

function createPanelYScale(rows, panelHeight, seriesKeys) {
  const domainMax =
    d3.max(rows, (row) => d3.max(seriesKeys, (seriesKey) => row[seriesKey])) || 0;

  return d3
    .scaleLinear()
    .domain([0, domainMax > 0 ? domainMax : 1])
    .nice()
    .range([panelHeight, 0]);
}

function getSeriesScale(panelScaleState, key) {
  return panelScaleState.scalesByKey[key] || panelScaleState.scale;
}

function getAxisClassName(series) {
  return series.key.includes("drug") ? "home-axis-drug" : "home-axis-breath";
}

function getRatePointX(row, scales) {
  return scales.xYear(row.year) + scales.xYear.bandwidth() / 2;
}

function getRatePointY(row, seriesKey, scales) {
  const yScale = getSeriesScale(scales.rate, seriesKey);
  return yScale(row[seriesKey]);
}

function getVisibleRatePoints(rows, seriesKey, layout, scales) {
  return rows.map((row) => ({
    x: getRatePointX(row, scales),
    y: getRatePointY(row, seriesKey, scales),
  }));
}

function getCollapsedRatePoints(rows, layout, scales) {
  return rows.map((row) => ({
    x: getRatePointX(row, scales),
    y: layout.rateHeight,
  }));
}

function getHiddenRatePoints(currentPoints, rows, layout, scales) {
  if (currentPoints?.length) {
    return currentPoints.map((point) => ({
      x: point.x,
      y: layout.rateHeight,
    }));
  }

  return getCollapsedRatePoints(rows, layout, scales);
}

function interpolateRatePoints(startPoints, targetPoints) {
  return (time) =>
    startPoints.map((startPoint, index) => ({
      x: d3.interpolateNumber(startPoint.x, targetPoints[index].x)(time),
      y: d3.interpolateNumber(startPoint.y, targetPoints[index].y)(time),
    }));
}

function buildRateLinePath(points) {
  return d3
    .line()
    .x((point) => point.x)
    .y((point) => point.y)
    .curve(d3.curveMonotoneX)(points);
}

function getVisibleVolumeBarGeometry(row, seriesKey, layout, scales) {
  const seriesX = scales.xVolumeSeries(seriesKey);
  const barWidth = scales.xVolumeSeries.bandwidth();
  const yScale = getSeriesScale(scales.volume, seriesKey);
  const y = yScale(row[seriesKey]);

  return {
    height: Math.max(0, layout.volumeHeight - y),
    width: Math.max(0, barWidth),
    x: scales.xYear(row.year) + (seriesX ?? 0),
    y,
  };
}

function getCollapsedVolumeBarGeometry(row, seriesKey, layout, scales) {
  const visibleGeometry = getVisibleVolumeBarGeometry(row, seriesKey, layout, scales);

  return {
    ...visibleGeometry,
    height: 0,
    y: layout.volumeHeight,
  };
}

function getHiddenVolumeBarGeometry(currentGeometry, row, seriesKey, layout, scales) {
  if (currentGeometry) {
    return {
      ...currentGeometry,
      height: 0,
      y: layout.volumeHeight,
    };
  }

  const fallbackX = scales.xYear(row.year) + scales.xYear.bandwidth() / 2;
  const fallbackWidth = scales.xVolumeSeries(seriesKey) == null ? 0 : scales.xVolumeSeries.bandwidth();

  return {
    height: 0,
    width: fallbackWidth,
    x: scales.xVolumeSeries(seriesKey) == null ? fallbackX : scales.xYear(row.year) + scales.xVolumeSeries(seriesKey),
    y: layout.volumeHeight,
  };
}

function interpolateBarGeometry(startGeometry, targetGeometry) {
  const interpolateX = d3.interpolateNumber(startGeometry.x, targetGeometry.x);
  const interpolateY = d3.interpolateNumber(startGeometry.y, targetGeometry.y);
  const interpolateWidth = d3.interpolateNumber(startGeometry.width, targetGeometry.width);
  const interpolateHeight = d3.interpolateNumber(startGeometry.height, targetGeometry.height);

  return (time) => ({
    height: interpolateHeight(time),
    width: interpolateWidth(time),
    x: interpolateX(time),
    y: interpolateY(time),
  });
}

function buildBarPathFromGeometry(geometry) {
  return buildTopRoundedBarPath(
    geometry.x,
    geometry.y,
    geometry.width,
    geometry.height,
    BAR_TOP_RADIUS
  );
}

function toggleSeriesVisibility(key) {
  const visibleKeys = ALL_SERIES.filter((series) => isSeriesVisible(series.key)).map(
    (series) => series.key
  );

  if (isSeriesVisible(key) && visibleKeys.length === 1) {
    ALL_SERIES.forEach((series) => {
      seriesVisibilityState[series.key] = true;
    });
    return;
  }

  seriesVisibilityState[key] = !isSeriesVisible(key);
}

function buildLegendPositions(width) {
  const maxRowWidth = Math.max(260, width - 48);
  const items = [];
  let currentX = 0;
  let currentY = 0;
  let rowWidth = 0;
  let totalWidth = 0;

  ALL_SERIES.forEach((series, index) => {
    const itemWidth = 30 + series.label.length * 7.2;

    if (index > 0 && currentX + itemWidth > maxRowWidth) {
      totalWidth = Math.max(totalWidth, rowWidth - LEGEND_ITEM_GAP);
      currentX = 0;
      currentY += LEGEND_ROW_GAP;
      rowWidth = 0;
    }

    items.push({
      ...series,
      x: currentX,
      y: currentY,
      width: itemWidth,
    });

    currentX += itemWidth + LEGEND_ITEM_GAP;
    rowWidth = currentX;
  });

  totalWidth = Math.max(totalWidth, rowWidth - LEGEND_ITEM_GAP, 0);

  if (currentY > 0) {
    const rows = d3.group(items, (item) => item.y);
    rows.forEach((rowItems) => {
      const localWidth =
        d3.max(rowItems, (item) => item.x + item.width) - rowItems[0].x;
      const rowOffset = (totalWidth - localWidth) / 2;
      rowItems.forEach((item) => {
        item.x += rowOffset;
      });
    });
  }

  return {
    items,
    totalWidth,
    totalHeight: currentY + LEGEND_HIT_HEIGHT,
  };
}

function buildTopRoundedBarPath(x, y, width, height, radius) {
  const barHeight = Math.max(0, height);
  if (barHeight <= 0 || width <= 0) {
    return "";
  }

  const cornerRadius = Math.min(radius, width / 2, barHeight);
  const rightX = x + width;
  const bottomY = y + barHeight;

  return [
    `M ${x} ${bottomY}`,
    `L ${x} ${y + cornerRadius}`,
    `Q ${x} ${y} ${x + cornerRadius} ${y}`,
    `L ${rightX - cornerRadius} ${y}`,
    `Q ${rightX} ${y} ${rightX} ${y + cornerRadius}`,
    `L ${rightX} ${bottomY}`,
    "Z",
  ].join(" ");
}

function buildTooltipMarkup(row) {
  const rowsMarkup = ALL_SERIES.filter((series) =>
    isSeriesVisible(series.key)
  )
    .map((series) => {
      const value = series.countKey
        ? `${formatRate(row[series.key])}%`
        : formatCount(row[series.key]);

      return `<div class="home-tooltip-row"><span>${series.label}</span><b>${value}</b></div>`;
    })
    .join("");

  return `<strong>${row.year}</strong>${rowsMarkup}`;
}

function getIntroDuration() {
  return reduceMotion ? 0 : INTRO_ANIMATION_MS;
}

function animateLineDraw(pathSelection, delay = 0) {
  const pathNode = pathSelection.node();
  if (!pathNode) {
    return;
  }

  const length = pathNode.getTotalLength();
  pathSelection
    .attr("stroke-dasharray", `${length} ${length}`)
    .attr("stroke-dashoffset", length)
    .transition()
    .delay(getIntroDelay(delay))
    .duration(getIntroDuration() + 120)
    .ease(d3.easeCubicInOut)
    .attr("stroke-dashoffset", 0)
    .on("end", () => {
      pathSelection.attr("stroke-dasharray", null).attr("stroke-dashoffset", null);
    });
}

function getIntroDelay(delay) {
  return reduceMotion ? 0 : delay;
}

function getVolumeBarTransitionDuration() {
  return reduceMotion ? 0 : VOLUME_BAR_TRANSITION_MS;
}

function createVolumePanelTransition() {
  return d3
    .transition("home-volume-scale")
    .duration(getVolumeBarTransitionDuration())
    .ease(d3.easeCubicOut);
}

function getRatePanelTransitionDuration() {
  return reduceMotion ? 0 : RATE_PANEL_TRANSITION_MS;
}

function createRatePanelTransition() {
  return d3
    .transition("home-rate-scale")
    .duration(getRatePanelTransitionDuration())
    .ease(d3.easeCubicOut);
}
