// File: shared/js/data/dataprocessor.js
import {
  AGE_ORDER,
  DETAIL_YEARS,
  DRUG_KEYS,
  JURISDICTIONS,
  LOCATION_ORDER,
  METHOD_ORDER,
  TEST_TYPES,
} from "../utils/constants.js";

export function buildModel(rawData) {
  const tests = rawData.tests.map((d) => ({
    year: +d.YEAR,
    jurisdiction: d.JURISDICTION,
    type: d.METRIC.includes("drug") ? "drug" : "breath",
    count: +d.COUNT,
  }));

  const positiveRows = {
    breath: rawData.breathPositive.map((d) => normalizePositiveRow(d, "breath")),
    drug: rawData.drugPositive.map((d) => normalizePositiveRow(d, "drug")),
  };

  const testTotals = indexNestedTotals(tests, (d) => d.type);
  const positiveTotals = {
    breath: aggregatePositiveTotals(positiveRows.breath),
    drug: aggregatePositiveTotals(positiveRows.drug),
  };
  const positiveIndex = {
    breath: d3.group(positiveRows.breath, (d) => d.year, (d) => d.jurisdiction),
    drug: d3.group(positiveRows.drug, (d) => d.year, (d) => d.jurisdiction),
  };
  const methodRows = rawData.drugDetectionMethod.map((d) => ({
    year: +d.YEAR,
    detectionMethod: d.DETECTION_METHOD,
    count: +d["Sum(COUNT)"] || 0,
  }));

  const years = Array.from(
    new Set([
      ...tests.map((d) => d.year),
      ...positiveRows.breath.map((d) => d.year),
      ...positiveRows.drug.map((d) => d.year),
    ])
  ).sort(d3.ascending);

  const populationLookup = new Map(
    rawData.population.map((d) => [
      d.State,
      {
        2023: toNumber(d["Population(2023)"]),
        2024: toNumber(d["Population(2024)"]),
      },
    ])
  );

  return {
    geoJson: rawData.geoJson,
    tests,
    positiveRows,
    methodRows,
    positiveTotals,
    positiveIndex,
    testTotals,
    years,
    populationLookup,
    globalDomains: computeGlobalDomains({
      years,
      testTotals,
      positiveTotals,
      populationLookup,
    }),
  };
}

export function getSelectedYearContext(model, state) {
  if (state.yearMode === "exact") {
    return {
      years: model.years.includes(state.exactYear) ? [state.exactYear] : [],
      summaryLabel: `Exact year: ${state.exactYear}`,
    };
  }

  const start = Math.min(state.startYear, state.endYear);
  const end = Math.max(state.startYear, state.endYear);

  return {
    years: model.years.filter((year) => year >= start && year <= end),
    summaryLabel: `Year range: ${start}-${end}`,
  };
}

export function getActiveJurisdictions(state) {
  return Array.from(state.selectedJurisdictions);
}

export function getFocusedJurisdictions(state) {
  return Array.from(state.focusedJurisdictions);
}

export function getContextJurisdictions(state) {
  return state.focusedJurisdictions.size
    ? Array.from(state.focusedJurisdictions)
    : getActiveJurisdictions(state);
}

export function getSelectedJurisdictionSummary(state) {
  const count = state.selectedJurisdictions.size;

  if (count === JURISDICTIONS.length) {
    return "All jurisdictions";
  }

  if (count === 0) {
    return "No jurisdictions selected";
  }

  if (count <= 3) {
    return Array.from(state.selectedJurisdictions).join(", ");
  }

  return `${count} jurisdictions selected`;
}

export function getFocusedJurisdictionSummary(state) {
  const count = state.focusedJurisdictions.size;

  if (!count) {
    return "Map focus: none";
  }

  if (count <= 3) {
    return `Map focus: ${Array.from(state.focusedJurisdictions).join(", ")}`;
  }

  return `Map focus: ${count} jurisdictions`;
}

export function getTestTotal(model, state, year, jurisdiction) {
  return model.testTotals.get(makeKey(state.testType, year, jurisdiction)) || 0;
}

export function getPositiveTotal(model, state, year, jurisdiction) {
  return model.positiveTotals[state.testType].get(makeKey(year, jurisdiction)) || 0;
}

export function hasTestTotal(model, type, year, jurisdiction) {
  return model.testTotals.has(makeKey(type, year, jurisdiction));
}

export function hasPositiveTotal(model, type, year, jurisdiction) {
  return model.positiveTotals[type].has(makeKey(year, jurisdiction));
}

export function computePerCapitaRate(model, type, year, jurisdiction) {
  const positives = model.positiveTotals[type].get(makeKey(year, jurisdiction)) || 0;
  const population = model.populationLookup.get(jurisdiction)?.[year] || 0;
  return population ? (positives / population) * 10000 : 0;
}

export function getResolvedPositiveRows(model, type, year, jurisdiction) {
  const rows = model.positiveIndex[type].get(year)?.get(jurisdiction) || [];
  return resolveGroupRows(rows);
}

export function getDetailRows(model, state, type, year, jurisdictions = getContextJurisdictions(state)) {
  return model.positiveRows[type].filter(
    (row) =>
      row.year === year &&
      jurisdictions.includes(row.jurisdiction) &&
      row.ageGroup !== "All ages"
  );
}

export function buildTrendSeries(model, state) {
  const years = getSelectedYearContext(model, state).years;
  const jurisdictions = getContextJurisdictions(state);

  return years.map((year) => {
    const testSummary = summarizeJurisdictionValues(jurisdictions, (jurisdiction) =>
      getSeriesValue(model, state.testType, year, jurisdiction, "tests")
    );
    const positiveSummary = summarizeJurisdictionValues(jurisdictions, (jurisdiction) =>
      getSeriesValue(model, state.testType, year, jurisdiction, "positive")
    );

    return {
      year,
      tests: testSummary.hasValue ? testSummary.total : null,
      positive: positiveSummary.hasValue ? positiveSummary.total : null,
      rate:
        testSummary.hasValue && positiveSummary.hasValue && testSummary.total > 0
          ? positiveSummary.total / testSummary.total
          : null,
    };
  });
}

export function buildSelectionMetrics(model, state) {
  const years = getSelectedYearContext(model, state).years;
  const jurisdictions = getContextJurisdictions(state);

  const tests = d3.sum(years, (year) =>
    d3.sum(jurisdictions, (jurisdiction) => getTestTotal(model, state, year, jurisdiction))
  );
  const positives = d3.sum(years, (year) =>
    d3.sum(jurisdictions, (jurisdiction) => getPositiveTotal(model, state, year, jurisdiction))
  );

  const outcomeRows = years.flatMap((year) =>
    jurisdictions.flatMap((jurisdiction) =>
      getResolvedPositiveRows(model, state.testType, year, jurisdiction)
    )
  );

  return {
    tests,
    positives,
    arrests: d3.sum(outcomeRows, (d) => d.arrests),
    charges: d3.sum(outcomeRows, (d) => d.charges),
    fines: d3.sum(outcomeRows, (d) => d.fines),
  };
}

export function buildInsight(model, state) {
  const years = getSelectedYearContext(model, state).years;
  const jurisdictions = getContextJurisdictions(state);

  const summaries = jurisdictions
    .map((jurisdiction) => {
      const positives = d3.sum(years, (year) =>
        getPositiveTotal(model, state, year, jurisdiction)
      );
      const tests = d3.sum(years, (year) =>
        getTestTotal(model, state, year, jurisdiction)
      );

      return {
        jurisdiction,
        positives,
        tests,
        rate: tests ? positives / tests : 0,
      };
    })
    .filter((d) => d.tests > 0 || d.positives > 0)
    .sort((a, b) => d3.descending(a.positives, b.positives));

  if (!summaries.length) {
    return {
      headline: "No positives are visible for the current filter.",
      copy:
        "Try widening the year range or re-enabling jurisdictions to bring the summary panels back into focus.",
      chips: ["No jurisdiction selected"],
    };
  }

  const leader = summaries[0];
  const latestYear = d3.max(years);
  const previousYear = years.length > 1 ? years[years.length - 2] : null;
  const latestTests = d3.sum(jurisdictions, (jurisdiction) =>
    getTestTotal(model, state, latestYear, jurisdiction)
  );
  const latestPositives = d3.sum(jurisdictions, (jurisdiction) =>
    getPositiveTotal(model, state, latestYear, jurisdiction)
  );
  const latestRate = latestTests ? latestPositives / latestTests : 0;
  const previousRate =
    previousYear === null
      ? null
      : (() => {
          const tests = d3.sum(jurisdictions, (jurisdiction) =>
            getTestTotal(model, state, previousYear, jurisdiction)
          );
          const positives = d3.sum(jurisdictions, (jurisdiction) =>
            getPositiveTotal(model, state, previousYear, jurisdiction)
          );
          return tests ? positives / tests : 0;
        })();
  const rateDelta = previousRate === null ? null : latestRate - previousRate;
  const hotspot = buildHotspot(model, state, years, jurisdictions);
  const selectionTotal = d3.sum(summaries, (d) => d.positives);
  const share = selectionTotal ? leader.positives / selectionTotal : 0;

  let copy = `${leader.jurisdiction} accounts for ${formatPercent(share)} of positive cases in the current selection, with ${formatNumber(
    leader.positives
  )} positives across ${formatNumber(leader.tests)} tests.`;

  if (rateDelta !== null) {
    copy += ` In ${latestYear}, the overall positive rate sits at ${formatPercent(
      latestRate
    )}, ${rateDelta >= 0 ? "up" : "down"} ${formatPercent(Math.abs(rateDelta))} from ${previousYear}.`;
  } else {
    copy += ` In ${latestYear}, the overall positive rate sits at ${formatPercent(latestRate)}.`;
  }

  if (hotspot) {
    copy += ` The strongest 2023-2024 hotspot is ${hotspot.ageGroup} in ${hotspot.location.replace(
      " Australia",
      ""
    )}, reaching ${formatNumber(hotspot.value)} positive results in ${hotspot.year}.`;
  }

  const chips = [
    `Top jurisdiction: ${leader.jurisdiction}`,
    `Latest rate: ${formatPercent(latestRate)}`,
  ];

  if (hotspot) {
    chips.push(
      `Hotspot: ${hotspot.ageGroup} / ${hotspot.location.replace(" Australia", "")}`
    );
  }

  return {
    headline: `${leader.jurisdiction} leads the selected ${state.testType} testing view.`,
    copy,
    chips,
  };
}

export function buildMirrorSeries(model, state) {
  return getContextJurisdictions(state)
    .map((jurisdiction) => ({
      jurisdiction,
      rate2023: computePerCapitaRate(model, state.testType, 2023, jurisdiction),
      rate2024: computePerCapitaRate(model, state.testType, 2024, jurisdiction),
    }))
    .sort((a, b) => d3.descending(a.rate2024, b.rate2024));
}

export function buildJurisdictionLineSeries(model, state) {
  const years = getSelectedYearContext(model, state).years;

  return getContextJurisdictions(state).map((jurisdiction) => ({
    jurisdiction,
    values: years.map((year) => {
      const positives = getSeriesValue(model, state.testType, year, jurisdiction, "positive");
      const tests = getSeriesValue(model, state.testType, year, jurisdiction, "tests");
      const hasComparableValues =
        positives !== null && tests !== null && tests > 0;
      return {
        year,
        count: hasComparableValues ? positives : null,
        rate: hasComparableValues ? positives / tests : null,
      };
    }),
  }));
}

export function buildMapData(model, state) {
  const yearContext = getSelectedYearContext(model, state);
  const selectedJurisdictions = new Set(getActiveJurisdictions(state));
  const counts = new Map(
    JURISDICTIONS.map((jurisdiction) => [
      jurisdiction,
      d3.sum(yearContext.years, (year) => getTestTotal(model, state, year, jurisdiction)),
    ])
  );

  return {
    selectedJurisdictions,
    focusedJurisdictions: new Set(state.focusedJurisdictions),
    summaryLabel: yearContext.summaryLabel,
    counts,
  };
}

export function buildMatrixData(model, state) {
  const rows = getDetailRows(model, state, state.testType, state.detailYear);
  const grouped = d3.rollup(
    rows,
    (values) => d3.sum(values, (d) => d.count),
    (d) => normalizeAge(d.ageGroup),
    (d) => normalizeLocation(d.location)
  );

  return AGE_ORDER.flatMap((ageGroup) =>
    LOCATION_ORDER.map((location) => ({
      ageGroup,
      location,
      value: grouped.get(ageGroup)?.get(location) || 0,
    }))
  );
}

export function buildAgeDistribution(model, state) {
  const grouped = d3.rollup(
    getDetailRows(model, state, state.testType, state.detailYear),
    (values) => d3.sum(values, (d) => d.count),
    (d) => normalizeAge(d.ageGroup)
  );

  return AGE_ORDER.map((label) => ({
    label,
    value: grouped.get(label) || 0,
  })).filter((d) => d.value > 0);
}

export function buildLocationDistribution(model, state) {
  const grouped = d3.rollup(
    getDetailRows(model, state, state.testType, state.detailYear),
    (values) => d3.sum(values, (d) => d.count),
    (d) => normalizeLocation(d.location)
  );

  return LOCATION_ORDER.map((label) => ({
    label: label.replace(" Australia", ""),
    value: grouped.get(label) || 0,
  })).filter((d) => d.value > 0);
}

export function buildTreemapData(model, state) {
  const rows = getDetailRows(model, state, "drug", state.drugTypeYear);

  return DRUG_KEYS.map((drug) => ({
    rawName: drug,
    name: labelCase(drug),
    value: d3.sum(
      rows.filter((row) => row.drugFlags?.[drug] === "Yes"),
      (d) => d.count
    ),
  }));
}

export function buildMethodSeries(model, state) {
  return d3.range(2020, 2025).map((year) => {
    const row = { year };
    METHOD_ORDER.forEach((method) => {
      row[method] = d3.sum(
        model.methodRows.filter(
          (item) => item.year === year && item.detectionMethod === method
        ),
        (d) => d.count
      );
    });
    return row;
  });
}

function normalizePositiveRow(row, type) {
  const normalized = {
    type,
    year: +row.YEAR,
    jurisdiction: row.JURISDICTION,
    count: +row.COUNT,
    location: row.LOCATION || "Unknown",
    ageGroup: row.AGE_GROUP || "Unknown",
    fines: +row.FINES || 0,
    arrests: +row.ARRESTS || 0,
    charges: +row.CHARGES || 0,
  };

  if (type === "drug") {
    normalized.detectionMethod = row.DETECTION_METHOD || "Not applicable";
    normalized.drugFlags = {};
    DRUG_KEYS.forEach((key) => {
      normalized.drugFlags[key] = row[key];
    });
  }

  return normalized;
}

function aggregatePositiveTotals(rows) {
  const grouped = d3.rollups(
    rows,
    (values) => d3.sum(resolveGroupRows(values), (d) => d.count),
    (d) => d.year,
    (d) => d.jurisdiction
  );

  const lookup = new Map();
  grouped.forEach(([year, jurisdictions]) => {
    jurisdictions.forEach(([jurisdiction, count]) => {
      lookup.set(makeKey(year, jurisdiction), count);
    });
  });
  return lookup;
}

function indexNestedTotals(rows, groupKeyAccessor) {
  const lookup = new Map();
  d3.rollups(
    rows,
    (values) => d3.sum(values, (d) => d.count),
    groupKeyAccessor,
    (d) => d.year,
    (d) => d.jurisdiction
  ).forEach(([groupKey, years]) => {
    years.forEach(([year, jurisdictions]) => {
      jurisdictions.forEach(([jurisdiction, count]) => {
        lookup.set(makeKey(groupKey, year, jurisdiction), count);
      });
    });
  });
  return lookup;
}

function computeGlobalDomains({ years, testTotals, positiveTotals, populationLookup }) {
  return Object.fromEntries(
    TEST_TYPES.map((entry) => {
      const type = entry.key;
      const yearlyTotals = years.map((year) => {
        const tests = d3.sum(JURISDICTIONS, (jurisdiction) =>
          testTotals.get(makeKey(type, year, jurisdiction)) || 0
        );
        const positive = d3.sum(JURISDICTIONS, (jurisdiction) =>
          positiveTotals[type].get(makeKey(year, jurisdiction)) || 0
        );

        return { year, tests, positive, rate: tests ? positive / tests : 0 };
      });

      const mirrorMax =
        d3.max(
          JURISDICTIONS.flatMap((jurisdiction) =>
            DETAIL_YEARS.map((year) =>
              computePerCapitaRate(
                {
                  positiveTotals,
                  populationLookup,
                },
                type,
                year,
                jurisdiction
              )
            )
          )
        ) || 1;

      const lineCountMax =
        d3.max(
          JURISDICTIONS.flatMap((jurisdiction) =>
            years.map((year) => positiveTotals[type].get(makeKey(year, jurisdiction)) || 0)
          )
        ) || 1;

      const lineRateMax =
        d3.max(
          JURISDICTIONS.flatMap((jurisdiction) =>
            years.map((year) => {
              const positives = positiveTotals[type].get(makeKey(year, jurisdiction)) || 0;
              const tests = testTotals.get(makeKey(type, year, jurisdiction)) || 0;
              return tests ? positives / tests : 0;
            })
          )
        ) || 0.1;

      return [
        type,
        {
          trendLeftMax:
            d3.max(yearlyTotals, (d) => Math.max(d.tests, d.positive)) || 1,
          trendRateMax: d3.max(yearlyTotals, (d) => d.rate) || 0.1,
          mirrorMax,
          lineCountMax,
          lineRateMax,
        },
      ];
    })
  );
}

function summarizeJurisdictionValues(jurisdictions, accessor) {
  let total = 0;
  let hasValue = false;

  jurisdictions.forEach((jurisdiction) => {
    const value = accessor(jurisdiction);
    if (value !== null && value !== undefined) {
      total += value;
      hasValue = true;
    }
  });

  return { total, hasValue };
}

function getSeriesValue(model, type, year, jurisdiction, metric) {
  if (metric === "tests") {
    return hasTestTotal(model, type, year, jurisdiction)
      ? model.testTotals.get(makeKey(type, year, jurisdiction)) || 0
      : null;
  }

  return hasPositiveTotal(model, type, year, jurisdiction)
    ? model.positiveTotals[type].get(makeKey(year, jurisdiction)) || 0
    : null;
}

function buildHotspot(model, state, years, jurisdictions) {
  const detailYears = years.filter((year) => DETAIL_YEARS.includes(year));
  if (!detailYears.length) {
    return null;
  }

  const cells = [];
  detailYears.forEach((year) => {
    const rows = getDetailRows(model, state, state.testType, year, jurisdictions);
    const grouped = d3.rollup(
      rows,
      (values) => d3.sum(values, (d) => d.count),
      (d) => normalizeAge(d.ageGroup),
      (d) => normalizeLocation(d.location)
    );

    AGE_ORDER.forEach((ageGroup) => {
      LOCATION_ORDER.forEach((location) => {
        const value = grouped.get(ageGroup)?.get(location) || 0;
        cells.push({ year, ageGroup, location, value });
      });
    });
  });

  const hotspot = cells.sort((a, b) => d3.descending(a.value, b.value))[0];
  return hotspot?.value ? hotspot : null;
}

function normalizeAge(ageGroup) {
  return AGE_ORDER.includes(ageGroup) ? ageGroup : "Unknown";
}

function normalizeLocation(location) {
  return LOCATION_ORDER.includes(location) ? location : "Unknown";
}

function resolveGroupRows(rows) {
  if (!rows.length) {
    return [];
  }

  const detailRows = rows.filter((d) => d.ageGroup !== "All ages");
  return detailRows.length ? detailRows : rows;
}

function labelCase(value) {
  return value
    .toString()
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

function formatNumber(value) {
  return d3.format(",")(Math.round(value));
}

function formatPercent(value) {
  return d3.format(".1%")(value);
}

function makeKey(...parts) {
  return parts.join("|");
}

function toNumber(value) {
  return +String(value).replace(/,/g, "");
}
