// File: shared/js/data/dataloader.js
// Shared CSV/GeoJSON entry point.
export async function loadRawData(basePath = "") {
  const [tests, breathPositive, drugPositive, drugDetectionMethod, population, geoJson] =
    await Promise.all([
      d3.csv(`${basePath}data/all_tests_conducted.csv`, d3.autoType),
      d3.csv(`${basePath}data/positive_breath_tests.csv`, d3.autoType),
      d3.csv(`${basePath}data/positive_drug_tests.csv`, d3.autoType),
      d3.csv(`${basePath}data/drug_detection_method.csv`, d3.autoType),
      d3.csv(`${basePath}data/Population by jurisdiction 2023-2024.csv`),
      d3.json(`${basePath}data/australian-states.json`),
    ]);

  return {
    tests,
    breathPositive,
    drugPositive,
    drugDetectionMethod,
    population,
    geoJson,
  };
}
