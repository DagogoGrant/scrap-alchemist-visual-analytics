/*
* SCRAP-ALCHEMIST - Part 2 Dashboard
* Custom visual analytics dashboard for recycled aluminium alloy discovery.
*/

// Shared dashboard state. These arrays drive all coordinated views after loading,
// filtering, brushing, and candidate selection.
let alloyData = [];
let filteredAlloys = [];
let brushedIds = null;
let selectedIds = [];
let selectedAlloys = [];

// Interaction state is kept outside individual render functions so that zoom,
// brush, and selected candidates survive section switches and re-rendering.
let landscapeTransform = d3.zoomIdentity;
let landscapeInteractionMode = "zoom";
let tradeoffInteractionMode = "select";
const dashboardSectionIds = ["sectionDataLoading", "sectionOverview", "sectionDiscovery", "sectionRelationships"];
let dirtySections = new Set(dashboardSectionIds);

// Default exploratory ranking weights. These can be changed by the user from
// the dashboard controls and are intentionally treated as decision-support aids.
const defaultScoreWeights = {
    NormStrength: 30,
    NormLowDensity: 20,
    NormLowCSC: 20,
    NormElectrical: 15,
    NormThermal: 15
};
let scoreWeights = {...defaultScoreWeights};
let dashboardSource = {
    name: "data.csv",
    kind: "Default preprocessed CSV",
    rawRows: 0,
    validRows: 0,
    columns: 0
};

// Central color configuration keeps semantic encodings consistent across charts.
const chartColor = {
    panel: "#121a24",
    panel2: "#172230",
    grid: "#2f3c4d",
    text: "#e9eef5",
    muted: "#93a3b8",
    accent: "#56c2ff",
    green: "#4ade80",
    amber: "#fbbf24",
    red: "#fb7185",
    purple: "#a78bfa"
};

// Nominal colors for dominant scrap families and exploratory k-means clusters.
const families = ["KS1295-rich", "6082-rich", "2024-rich", "bat-box-rich", "3003-rich", "4032-rich"];
const familyColor = d3.scaleOrdinal()
    .domain(families)
    .range(["#005a9c", "#2ca58d", "#7c3aed", "#e36414", "#f2b705", "#22c55e"]);

const clusterColor = d3.scaleOrdinal()
    .range(["#2563eb", "#dc2626", "#16a34a", "#9333ea", "#f59e0b", "#0891b2", "#be185d", "#64748b"]);

// Quantitative metrics available for filtering, scoring, and trade-off views.
const selectableMetrics = [
    {key: "AdjustedScore", label: "Adjusted score", higher: true, unit: ""},
    {key: "CompositeScore", label: "Composite score", higher: true, unit: ""},
    {key: "YieldStrength_MPa", label: "Yield strength", higher: true, unit: "MPa"},
    {key: "Density_g_cm3", label: "Density", higher: false, unit: "g/cm3"},
    {key: "CSC", label: "CSC", higher: false, unit: ""},
    {key: "Hardness_HV", label: "Hardness", higher: true, unit: "HV"},
    {key: "Conductivity_MS_m", label: "Electrical conductivity", higher: true, unit: "MS/m"},
    {key: "ThermalConductivity_W_mK", label: "Thermal conductivity", higher: true, unit: "W/mK"}
];

// Normalized profile metrics used in candidate cards and detailed profiles.
const profileMetrics = [
    {key: "NormStrength", label: "Strength"},
    {key: "NormLowDensity", label: "Low density"},
    {key: "NormLowCSC", label: "Low CSC"},
    {key: "NormHardness", label: "Hardness"},
    {key: "NormElectrical", label: "Electrical"},
    {key: "NormThermal", label: "Thermal"}
];

// Scrap source fields. These sum to the candidate recipe shown in stacked bars.
const scrapRatios = [
    {key: "KS1295_pct", label: "KS1295"},
    {key: "Alloy6082_pct", label: "6082"},
    {key: "Alloy2024_pct", label: "2024"},
    {key: "BatBox_pct", label: "bat-box"},
    {key: "Alloy3003_pct", label: "3003"},
    {key: "Alloy4032_pct", label: "4032"}
];

const scrapColor = d3.scaleOrdinal()
    .domain(scrapRatios.map(d => d.label))
    .range(["#005a9c", "#2ca58d", "#7c3aed", "#e36414", "#f2b705", "#22c55e"]);

// Curated axis set for parallel coordinates. The full dataset has more fields,
// but this subset keeps the scrap -> chemistry -> performance story readable.
const parallelAxes = [
    {key: "KS1295_pct", label: "KS1295", group: "Scrap"},
    {key: "Alloy6082_pct", label: "6082", group: "Scrap"},
    {key: "Alloy2024_pct", label: "2024", group: "Scrap"},
    {key: "BatBox_pct", label: "bat-box", group: "Scrap"},
    {key: "Alloy3003_pct", label: "3003", group: "Scrap"},
    {key: "Alloy4032_pct", label: "4032", group: "Scrap"},
    {key: "Al", label: "Al", group: "Chemistry"},
    {key: "Si", label: "Si", group: "Chemistry"},
    {key: "Cu", label: "Cu", group: "Chemistry"},
    {key: "Mg", label: "Mg", group: "Chemistry"},
    {key: "Fe", label: "Fe", group: "Chemistry"},
    {key: "Zn", label: "Zn", group: "Chemistry"},
    {key: "YieldStrength_MPa", label: "YS", group: "Performance", better: "higher"},
    {key: "Density_g_cm3", label: "Density", group: "Performance", better: "lower"},
    {key: "CSC", label: "CSC", group: "Performance", better: "lower"},
    {key: "Conductivity_MS_m", label: "Cond.", group: "Performance", better: "higher"}
];

// Heatmap separates explanatory inputs from final performance outcomes.
const heatmapVars = [
    "KS1295_pct", "Alloy6082_pct", "Alloy2024_pct", "BatBox_pct", "Alloy3003_pct", "Alloy4032_pct",
    "Al", "Si", "Cu", "Mg", "Fe", "Zn",
    "YieldStrength_MPa", "Hardness_HV", "CSC", "Density_g_cm3", "Conductivity_MS_m", "ThermalConductivity_W_mK"
];

const relationshipInputs = [
    {key: "KS1295_pct", label: "KS1295", group: "Scrap ratios (%)"},
    {key: "Alloy6082_pct", label: "6082", group: "Scrap ratios (%)"},
    {key: "Alloy2024_pct", label: "2024", group: "Scrap ratios (%)"},
    {key: "BatBox_pct", label: "bat-box", group: "Scrap ratios (%)"},
    {key: "Alloy3003_pct", label: "3003", group: "Scrap ratios (%)"},
    {key: "Alloy4032_pct", label: "4032", group: "Scrap ratios (%)"},
    {key: "Al", label: "Al", group: "Chemistry (wt%)"},
    {key: "Si", label: "Si", group: "Chemistry (wt%)"},
    {key: "Cu", label: "Cu", group: "Chemistry (wt%)"},
    {key: "Mg", label: "Mg", group: "Chemistry (wt%)"},
    {key: "Fe", label: "Fe", group: "Chemistry (wt%)"},
    {key: "Zn", label: "Zn", group: "Chemistry (wt%)"}
];

const relationshipOutputs = [
    {key: "YieldStrength_MPa", label: "YS"},
    {key: "Hardness_HV", label: "Hardness"},
    {key: "CSC", label: "CSC"},
    {key: "Density_g_cm3", label: "Density"},
    {key: "Conductivity_MS_m", label: "Elec. cond."},
    {key: "ThermalConductivity_W_mK", label: "Therm. cond."}
];

const cleanNumber = d3.format(",.0f");
const oneDecimal = d3.format(".1f");
const twoDecimal = d3.format(".2f");
const rawDatasetRows = 324632;
const rawDatasetSize = "213 MB";

// Startup wiring: initialize UI controls first, then load the default prepared
// dashboard CSV. If loaded through file://, the README explains the server path.
document.addEventListener("DOMContentLoaded", () => {
    setupThemeToggle();
    setupDashboardNavigation();
    setupDashboardDataUpload();
    d3.csv("data.csv", d3.autoType)
        .then(data => initDashboard(data, true))
        .catch(error => {
            d3.select("#dashboardStatus").text("Dashboard data could not load. Start a local web server from Part2_Submission.");
            console.error(error);
    });
});

// Presentation mode supports both dark analysis mode and a clearer light mode
// for projector or high-resolution TV demonstrations.
function setupThemeToggle() {
    document.body.classList.add("lightTheme");
    let toggle = document.getElementById("themeToggle");
    if (!toggle) return;
    toggle.checked = true;
    toggle.addEventListener("change", () => {
        document.body.classList.toggle("lightTheme", toggle.checked);
    });
}

// Optional CSV upload lets the examiner or user replace the default dashboard
// dataset, as long as the same derived columns are present.
function setupDashboardDataUpload() {
    let input = document.getElementById("dashboardDataUpload");
    if (!input) return;

    input.addEventListener("change", event => {
        let file = event.target.files && event.target.files[0];
        if (!file) return;

        let reader = new FileReader();
        reader.onload = () => {
            try {
                let parsed = d3.csvParse(reader.result, d3.autoType);
                dashboardSource = {
                    name: file.name,
                    kind: "Uploaded dashboard CSV",
                    rawRows: parsed.length,
                    validRows: 0,
                    columns: parsed.columns ? parsed.columns.length : Object.keys(parsed[0] || {}).length
                };
                initDashboard(parsed, false);
                d3.select("#dashboardStatus").text("Loaded compatible dashboard CSV: " + file.name + " (" + cleanNumber(alloyData.length) + " valid candidates).");
                d3.select("#dashboardUploadName").text(file.name);
            } catch (error) {
                d3.select("#dashboardStatus").text("Uploaded CSV could not be parsed for the dashboard.");
                console.error(error);
            }
        };
        reader.readAsText(file);
    });
}

// Main entry point after CSV loading. It normalizes rows, keeps only valid
// candidates, initializes controls, and performs the first coordinated render.
function initDashboard(data, isDefaultLoad) {
    if (!isAlloyDataset(data)) {
        if (!isDefaultLoad) {
            d3.select("#dashboardStatus").text("Uploaded data is for Part 1. The dashboard uses Part2_Submission/data.csv.");
        }
        return;
    }

    if (isDefaultLoad) {
        dashboardSource = {
            name: "data.csv",
            kind: "Default preprocessed CSV",
            rawRows: data.length,
            validRows: 0,
            columns: data.columns ? data.columns.length : Object.keys(data[0] || {}).length
        };
    }

    alloyData = data.map(normalizeAlloyRow).filter(d => d.Feasibility === "Valid");
    computeAdjustedScores();
    dashboardSource.validRows = alloyData.length;
    selectedIds = alloyData.slice().sort((a, b) => d3.descending(a.AdjustedScore, b.AdjustedScore)).slice(0, 3).map(d => d.candidate_id);
    brushedIds = null;
    markSectionsDirty();

    setupControls();
    applyFiltersAndRender();
    d3.select("#dashboardStatus").text("Loaded representative dashboard sample: " + cleanNumber(alloyData.length) + " of " + cleanNumber(rawDatasetRows) + " raw alloy candidates.");
}

// A compatible dataset must include the derived fields used by the linked views.
function isAlloyDataset(data) {
    return data && data.length && Object.prototype.hasOwnProperty.call(data[0], "CompositeScore");
}

// Converts raw CSV strings to typed values and fills derived defaults that the
// visualizations rely on for scoring, grouping, and interaction.
function normalizeAlloyRow(row) {
    selectableMetrics.concat(profileMetrics).forEach(metric => {
        if (metric.key in row) row[metric.key] = +row[metric.key];
    });
    parallelAxes.forEach(axis => row[axis.key] = +row[axis.key]);
    heatmapVars.forEach(key => row[key] = +row[key]);
    row.LandscapeX = +row.LandscapeX;
    row.LandscapeY = +row.LandscapeY;
    row.CompositeScore = +row.CompositeScore;
    row.AdjustedScore = row.CompositeScore;
    row.Conductivity_MS_m = +row.Conductivity_MS_m;
    row.Cluster = row.Cluster || "Unclustered";
    return row;
}

// Top-level tab navigation. Sections are rendered lazily so switching views is
// faster after the initial load.
function setupDashboardNavigation() {
    d3.selectAll(".saSectionButton").on("click", function () {
        showDashboardSection(d3.select(this).attr("data-target"));
    });
}

// Marks the active dashboard section and renders it if needed.
function showDashboardSection(target) {
    d3.selectAll(".saSectionButton").classed("active", false);
    d3.selectAll(`.saSectionButton[data-target="${target}"]`).classed("active", true);
    d3.selectAll(".saSection").classed("active", false);
    d3.select("#" + target).classed("active", true);
    markSectionsDirty([target]);
    renderSection(target, true);
}

// Builds all user controls: filters, metric selectors, scoring sliders, and
// interaction-mode buttons.
function setupControls() {
    setupMetricSelect("#colorBy", [
        {key: "AdjustedScore", label: "Adjusted score"},
        {key: "CompositeScore", label: "Composite score"},
        {key: "YieldStrength_MPa", label: "Yield strength"},
        {key: "CSC", label: "CSC"},
        {key: "Density_g_cm3", label: "Density"},
        {key: "Conductivity_MS_m", label: "Electrical conductivity"},
        {key: "ThermalConductivity_W_mK", label: "Thermal conductivity"},
        {key: "BlendFamily", label: "Blend family"},
        {key: "Cluster", label: "k-means cluster"}
    ], "AdjustedScore");

    setupMetricSelect("#sizeBy", [
        {key: "Density_g_cm3", label: "Density"},
        {key: "Conductivity_MS_m", label: "Electrical conductivity"},
        {key: "AdjustedScore", label: "Adjusted score"},
        {key: "CompositeScore", label: "Composite score"}
    ], "Density_g_cm3");

    setupMetricSelect("#tradeoffX", relationshipInputs.concat(selectableMetrics), "Density_g_cm3");
    setupMetricSelect("#tradeoffY", selectableMetrics, "YieldStrength_MPa");
    setupMetricSelect("#histMetric", selectableMetrics, "YieldStrength_MPa");

    let familySelect = d3.select("#familyFilter").html("");
    familySelect.append("option").attr("value", "All").text("All families");
    families.forEach(family => familySelect.append("option").attr("value", family).text(family));

    let clusters = Array.from(new Set(alloyData.map(d => d.Cluster))).sort(d3.ascending);
    clusterColor.domain(clusters);
    let clusterSelect = d3.select("#clusterFilter").html("");
    clusterSelect.append("option").attr("value", "All").text("All clusters");
    clusters.forEach(cluster => clusterSelect.append("option").attr("value", cluster).text(cluster));

    setDefaultRanges();

    d3.selectAll("#familyFilter,#clusterFilter,#colorBy,#sizeBy,#tradeoffX,#tradeoffY,#histMetric")
        .on("change", () => applyFiltersAndRender());
    d3.selectAll("#ysMin,#ysMax,#densityMin,#densityMax,#cscMin,#cscMax")
        .on("input", () => applyFiltersAndRender());
    d3.selectAll(".scoreWeightInput").on("input", () => {
        updateScoreWeightsFromControls();
        computeAdjustedScores();
        applyFiltersAndRender();
    });
    d3.select("#resetScoreWeights").on("click", () => {
        scoreWeights = {...defaultScoreWeights};
        updateScoreWeightControls();
        computeAdjustedScores();
        applyFiltersAndRender();
    });
    d3.select("#resetFilters").on("click", () => {
        brushedIds = null;
        d3.select("#familyFilter").property("value", "All");
        d3.select("#clusterFilter").property("value", "All");
        setDefaultRanges();
        applyFiltersAndRender();
    });
    d3.select("#clearSelection").on("click", () => {
        selectedIds = [];
        brushedIds = null;
        applyFiltersAndRender();
    });
    d3.select("#landscapeZoomMode").on("click", () => {
        landscapeInteractionMode = "zoom";
        renderLandscape();
    });
    d3.select("#landscapeBrushMode").on("click", () => {
        landscapeInteractionMode = "brush";
        renderLandscape();
    });
    d3.select("#landscapeResetView").on("click", () => {
        landscapeTransform = d3.zoomIdentity;
        landscapeInteractionMode = "zoom";
        brushedIds = null;
        applyFiltersAndRender();
    });
    d3.select("#tradeoffSelectMode").on("click", () => {
        tradeoffInteractionMode = "select";
        renderTradeoff();
    });
    d3.select("#tradeoffBrushMode").on("click", () => {
        tradeoffInteractionMode = "brush";
        renderTradeoff();
    });
    d3.select("#resetRelationships").on("click", () => {
        resetRelationshipView();
    });
    updateScoreWeightControls();
}

// Shared dropdown builder for metric selectors.
function setupMetricSelect(selector, values, selected) {
    let select = d3.select(selector).html("");
    values.forEach(v => select.append("option").attr("value", v.key).text(v.label));
    select.property("value", selected);
}

// Default filter ranges are derived from the loaded data so replacement CSVs
// do not require hard-coded min/max values.
function setDefaultRanges() {
    setRangeInput("ys", d3.extent(alloyData, d => d.YieldStrength_MPa), 0);
    setRangeInput("density", d3.extent(alloyData, d => d.Density_g_cm3), 3);
    setRangeInput("csc", d3.extent(alloyData, d => d.CSC), 3);
}

// Writes a rounded extent into a paired min/max input group.
function setRangeInput(prefix, extent, digits) {
    let factor = Math.pow(10, digits);
    let min = Math.floor((+extent[0]) * factor) / factor;
    let max = Math.ceil((+extent[1]) * factor) / factor;
    d3.select("#" + prefix + "Min").property("value", min.toFixed(digits));
    d3.select("#" + prefix + "Max").property("value", max.toFixed(digits));
}

// Reads the score sliders and updates the visible percentage labels.
function updateScoreWeightsFromControls() {
    scoreWeights = {
        NormStrength: +d3.select("#weightStrength").property("value"),
        NormLowDensity: +d3.select("#weightDensity").property("value"),
        NormLowCSC: +d3.select("#weightCsc").property("value"),
        NormElectrical: +d3.select("#weightElectrical").property("value"),
        NormThermal: +d3.select("#weightThermal").property("value")
    };
    updateScoreWeightLabels();
}

// Restores slider positions from the active scoreWeights object.
function updateScoreWeightControls() {
    d3.select("#weightStrength").property("value", scoreWeights.NormStrength);
    d3.select("#weightDensity").property("value", scoreWeights.NormLowDensity);
    d3.select("#weightCsc").property("value", scoreWeights.NormLowCSC);
    d3.select("#weightElectrical").property("value", scoreWeights.NormElectrical);
    d3.select("#weightThermal").property("value", scoreWeights.NormThermal);
    updateScoreWeightLabels();
}

function updateScoreWeightLabels() {
    let labels = [
        ["#weightStrengthValue", scoreWeights.NormStrength],
        ["#weightDensityValue", scoreWeights.NormLowDensity],
        ["#weightCscValue", scoreWeights.NormLowCSC],
        ["#weightElectricalValue", scoreWeights.NormElectrical],
        ["#weightThermalValue", scoreWeights.NormThermal]
    ];
    labels.forEach(([selector, value]) => d3.select(selector).text(value + "%"));
}

// Recalculates the adjustable score from normalized performance components.
// The original composite score stays available for comparison.
function computeAdjustedScores() {
    let weightEntries = Object.entries(scoreWeights);
    let total = d3.sum(weightEntries, ([, value]) => value);
    if (!total) {
        weightEntries = Object.entries(defaultScoreWeights);
        total = d3.sum(weightEntries, ([, value]) => value);
    }

    alloyData.forEach(row => {
        let weighted = d3.sum(weightEntries, ([metric, weight]) => (+row[metric] || 0) * weight);
        row.AdjustedScore = total ? (weighted / total) * 100 : row.CompositeScore;
    });
}

// Central filtering pipeline. Every chart reads from filteredAlloys, so range
// filters, family/cluster filters, and brush selections stay linked.
function applyFiltersAndRender() {
    let family = d3.select("#familyFilter").property("value") || "All";
    let cluster = d3.select("#clusterFilter").property("value") || "All";
    let ysMin = +d3.select("#ysMin").property("value");
    let ysMax = +d3.select("#ysMax").property("value");
    let densityMin = +d3.select("#densityMin").property("value");
    let densityMax = +d3.select("#densityMax").property("value");
    let cscMin = +d3.select("#cscMin").property("value");
    let cscMax = +d3.select("#cscMax").property("value");

    filteredAlloys = alloyData.filter(d => {
        if (family !== "All" && d.BlendFamily !== family) return false;
        if (cluster !== "All" && d.Cluster !== cluster) return false;
        if (d.YieldStrength_MPa < ysMin || d.YieldStrength_MPa > ysMax) return false;
        if (d.Density_g_cm3 < densityMin || d.Density_g_cm3 > densityMax) return false;
        if (d.CSC < cscMin || d.CSC > cscMax) return false;
        if (brushedIds && !brushedIds.has(d.candidate_id)) return false;
        return true;
    });

    // Keep selected candidates valid after filtering. If the selection becomes
    // empty, seed it with the best visible candidates so detail views stay useful.
    let visibleIds = new Set(filteredAlloys.map(d => d.candidate_id));
    selectedIds = selectedIds.filter(id => visibleIds.has(id));
    if (!selectedIds.length && filteredAlloys.length) {
        selectedIds = filteredAlloys.slice().sort((a, b) => d3.descending(a.AdjustedScore, b.AdjustedScore)).slice(0, 3).map(d => d.candidate_id);
    }
    selectedAlloys = selectedIds.map(id => filteredAlloys.find(d => d.candidate_id === id)).filter(Boolean);
    markSectionsDirty(["sectionDiscovery", "sectionRelationships"]);
    renderVisibleSection(false);
}

// Dirty-section tracking avoids redrawing hidden charts until the user opens
// their tab, which keeps section switching responsive.
function markSectionsDirty(sectionIds = dashboardSectionIds) {
    sectionIds.forEach(id => dirtySections.add(id));
}

// Renders only the currently visible tab; hidden tabs are marked dirty instead.
function renderVisibleSection(force = false) {
    let activeSection = d3.select(".saSection.active").attr("id") || "sectionDataLoading";
    renderSection(activeSection, force);
}

// Section-level render router. Each dashboard tab owns its own render function.
function renderSection(sectionId, force = false) {
    if (!force && !dirtySections.has(sectionId)) return;

    if (sectionId === "sectionDataLoading") {
        renderDataLoading();
    } else if (sectionId === "sectionOverview") {
        renderOverview();
    } else if (sectionId === "sectionDiscovery") {
        renderDiscovery();
    } else if (sectionId === "sectionRelationships") {
        renderRelationships();
    }

    dirtySections.delete(sectionId);
}

// Data-loading tab: confirms the loaded file, sample size, and provenance.
function renderDataLoading() {
    d3.select("#dataLoadIndicator")
        .attr("class", "dataLoadIndicator loaded")
        .html(`<b>Representative dashboard sample loaded</b><span>${dashboardSource.name} · ${cleanNumber(dashboardSource.validRows || 0)} valid candidates from ${cleanNumber(rawDatasetRows)} raw rows</span>`);

    let cards = [
        {label: "Raw source", value: cleanNumber(rawDatasetRows), sub: rawDatasetSize + " original TSV rows kept unchanged"},
        {label: "Dashboard file", value: dashboardSource.name, sub: dashboardSource.kind},
        {label: "Interactive sample", value: cleanNumber(dashboardSource.validRows || 0), sub: "representative candidates used for linked views"},
        {label: "Dashboard CSV columns", value: cleanNumber(dashboardSource.columns || 0), sub: "exported fields used by this interface"}
    ];

    d3.select("#loadStatusCards").selectAll(".saCard")
        .data(cards)
        .join("div")
        .attr("class", "saCard")
        .html(d => `<span>${d.label}</span><b>${d.value}</b><small>${d.sub}</small>`);

    renderDataPreview();
}

// Small preview table used to verify that the expected dashboard columns loaded.
function renderDataPreview() {
    let preview = d3.select("#dataPreview").html("");
    if (!alloyData.length) {
        preview.append("p").attr("class", "emptyState").text("No dashboard data loaded yet.");
        return;
    }

    let columns = [
        "candidate_id", "BlendFamily", "Cluster", "CompositeScore", "YieldStrength_MPa",
        "Density_g_cm3", "CSC", "Conductivity_MS_m", "ThermalConductivity_W_mK"
    ];
    let rows = alloyData.slice(0, 3);
    let table = preview.append("table").attr("class", "previewTable");

    table.append("thead").append("tr")
        .selectAll("th")
        .data(columns)
        .join("th")
        .text(shortLabel);

    let bodyRows = table.append("tbody")
        .selectAll("tr")
        .data(rows)
        .join("tr")
        .attr("class", "previewRow")
        .on("mousemove", (event, d) => showTip(event, tooltipHtml(d)))
        .on("mouseout", hideTip)
        .on("click", (event, d) => toggleSelected(d));

    bodyRows
        .selectAll("td")
        .data(row => columns.map(col => formatPreviewValue(row[col], col)))
        .join("td")
        .text(d => d);
}

// Overview tab: summarizes the dataset, attribute groups, user questions, and
// the visual analytics workflow.
function renderOverview() {
    let cards = [
        {label: "Raw candidates", value: "324,632", sub: "full simulation rows"},
        {label: "Raw cleaned columns", value: "70", sub: "usable fields in the source dataset"},
        {label: "Raw TSV", value: "213 MB", sub: "preprocessed for browser use"},
        {label: "Dashboard sample", value: cleanNumber(alloyData.length || 0), sub: `${cleanNumber(dashboardSource.columns || 0)} exported columns for interaction`},
        {label: "Attribute groups", value: "5", sub: "inputs to performance"}
    ];

    d3.select("#overviewCards").selectAll(".saCard")
        .data(cards)
        .join("div")
        .attr("class", "saCard")
        .html(d => `<span>${d.label}</span><b>${d.value}</b><small>${d.sub}</small>`);
}

// Candidate Discovery tab: coordinated views for overview, trade-off analysis,
// recipe inspection, ranking, and selected candidate profiles.
function renderDiscovery() {
    if (!alloyData.length) return;
    renderDiscoverySummary();
    renderLandscape();
    renderTradeoff();
    renderScrapComposition();
    renderRanking();
    renderProfile();
}

// Summary cards update as filters and brushes change the visible population.
function renderDiscoverySummary() {
    let best = d3.max(filteredAlloys, d => d.AdjustedScore) || 0;
    let visibleClusters = new Set(filteredAlloys.map(d => d.Cluster)).size;
    let stats = [
        {label: "Visible candidates", value: cleanNumber(filteredAlloys.length)},
        {label: "Selected", value: selectedAlloys.length},
        {label: "Visible clusters", value: visibleClusters},
        {label: "Best adjusted score", value: oneDecimal(best)},
        {label: "Avg. yield strength", value: oneDecimal(d3.mean(filteredAlloys, d => d.YieldStrength_MPa) || 0) + " MPa"}
    ];
    d3.select("#discoverySummary").selectAll(".saCard")
        .data(stats)
        .join("div")
        .attr("class", "saCard")
        .html(d => `<span>${d.label}</span><b>${d.value}</b>`);
}

// Global t-SNE view. It shows neighbourhood similarity from the high-dimensional
// alloy features and acts as the main overview/brush entry point.
function renderLandscape() {
    let svg = chartSvg("#landscapeChart", 1380, 560);
    let margin = {top: 26, right: 240, bottom: 54, left: 62};
    let w = 1380 - margin.left - margin.right;
    let h = 560 - margin.top - margin.bottom;
    let g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
    let baseX = d3.scaleLinear().domain(d3.extent(alloyData, d => d.LandscapeX)).nice().range([0, w]);
    let baseY = d3.scaleLinear().domain(d3.extent(alloyData, d => d.LandscapeY)).nice().range([h, 0]);
    let x = landscapeTransform.rescaleX(baseX);
    let y = landscapeTransform.rescaleY(baseY);
    let colorMetric = d3.select("#colorBy").property("value") || "AdjustedScore";
    let sizeMetric = d3.select("#sizeBy").property("value") || "Density_g_cm3";
    let color = colorScale(colorMetric, alloyData);
    let size = d3.scaleSqrt().domain(d3.extent(alloyData, d => d[sizeMetric])).range([2.6, 9]);

    d3.select("#landscapeZoomMode").classed("active", landscapeInteractionMode === "zoom");
    d3.select("#landscapeBrushMode").classed("active", landscapeInteractionMode === "brush");

    let clipId = "landscapeClip";
    svg.append("defs").append("clipPath").attr("id", clipId)
        .append("rect").attr("x", 0).attr("y", 0).attr("width", w).attr("height", h);

    let xGrid = g.append("g").attr("class", "saGrid").attr("transform", `translate(0,${h})`);
    let yGrid = g.append("g").attr("class", "saGrid");
    let xAxis = g.append("g").attr("class", "saAxis").attr("transform", `translate(0,${h})`);
    let yAxis = g.append("g").attr("class", "saAxis");
    g.append("text").attr("class", "dashboardAxisLabel").attr("x", w).attr("y", h + 38).attr("text-anchor", "end").text("t-SNE dimension 1");
    g.append("text").attr("class", "dashboardAxisLabel").attr("transform", "rotate(-90)").attr("x", 0).attr("y", -42).attr("text-anchor", "end").text("t-SNE dimension 2");

    function updateAxes(zx, zy) {
        xGrid.call(d3.axisBottom(zx).ticks(6).tickSize(-h).tickFormat(""));
        yGrid.call(d3.axisLeft(zy).ticks(6).tickSize(-w).tickFormat(""));
        xAxis.call(d3.axisBottom(zx).ticks(6));
        yAxis.call(d3.axisLeft(zy).ticks(6));
    }

    updateAxes(x, y);

    // Draw all candidates but fade out those excluded by current filters.
    let active = new Set(filteredAlloys.map(d => d.candidate_id));
    let plotLayer = g.append("g").attr("clip-path", `url(#${clipId})`);
    let points = plotLayer.selectAll("circle.landscapePoint")
        .data(alloyData)
        .join("circle")
        .attr("class", "landscapePoint")
        .attr("cx", d => x(d.LandscapeX))
        .attr("cy", d => y(d.LandscapeY))
        .attr("r", d => size(d[sizeMetric]))
        .attr("fill", d => colorMetric === "BlendFamily" ? familyColor(d.BlendFamily) : colorMetric === "Cluster" ? clusterColor(d.Cluster) : color(d[colorMetric]))
        .attr("opacity", d => active.has(d.candidate_id) ? 0.72 : 0.08)
        .attr("stroke", d => selectedIds.includes(d.candidate_id) ? "#0f172a" : "none")
        .attr("stroke-width", d => selectedIds.includes(d.candidate_id) ? 1.8 : 0)
        .style("pointer-events", d => active.has(d.candidate_id) ? "all" : "none")
        .on("mousemove", (event, d) => showTip(event, tooltipHtml(d)))
        .on("mouseout", hideTip)
        .on("click", (event, d) => focusSelected(d));

    function updateZoomed(transform) {
        landscapeTransform = transform;
        let zx = transform.rescaleX(baseX);
        let zy = transform.rescaleY(baseY);
        updateAxes(zx, zy);
        points
            .attr("cx", d => zx(d.LandscapeX))
            .attr("cy", d => zy(d.LandscapeY));
    }

    if (landscapeInteractionMode === "zoom") {
        // Normal wheel scrolling should still move the page. Zooming requires
        // Ctrl/Cmd+wheel or drag/pan inside the chart.
        let zoom = d3.zoom()
            .scaleExtent([1, 18])
            .translateExtent([[-w * 0.35, -h * 0.35], [w * 1.35, h * 1.35]])
            .extent([[0, 0], [w, h]])
            .filter(event => event.type !== "wheel" || event.ctrlKey || event.metaKey)
            .on("zoom", event => updateZoomed(event.transform));

        svg.call(zoom)
            .call(zoom.transform, landscapeTransform)
            .on("dblclick.zoom", null);
    } else {
        // Brush mode selects a rectangular region and then zooms into that
        // region so the selected neighbourhood can be inspected in more detail.
        let brush = d3.brush()
            .extent([[0, 0], [w, h]])
            .on("end", event => {
                if (!event.selection) {
                    brushedIds = null;
                } else {
                    let [[x0, y0], [x1, y1]] = event.selection;
                    let zx = landscapeTransform.rescaleX(baseX);
                    let zy = landscapeTransform.rescaleY(baseY);
                    brushedIds = new Set(alloyData
                        .filter(d => x0 <= zx(d.LandscapeX) && zx(d.LandscapeX) <= x1 && y0 <= zy(d.LandscapeY) && zy(d.LandscapeY) <= y1)
                        .map(d => d.candidate_id));
                    let pad = 16;
                    let px0 = Math.max(0, x0 - pad);
                    let py0 = Math.max(0, y0 - pad);
                    let px1 = Math.min(w, x1 + pad);
                    let py1 = Math.min(h, y1 + pad);
                    let relativeScale = Math.min(w / Math.max(1, px1 - px0), h / Math.max(1, py1 - py0), 18 / landscapeTransform.k);
                    landscapeTransform = d3.zoomIdentity
                        .translate((landscapeTransform.x - px0) * relativeScale, (landscapeTransform.y - py0) * relativeScale)
                        .scale(landscapeTransform.k * relativeScale);
                    landscapeInteractionMode = "zoom";
                }
                applyFiltersAndRender();
            });
        g.append("g").attr("class", "brush").call(brush);
    }

    drawLegend(svg, colorMetric, color, margin.left + w + 34, margin.top + 4);
}

// Trade-off view compares two quantitative variables. When both variables are
// performance objectives, it overlays a Pareto front and target quartile region.
function renderTradeoff() {
    let svg = chartSvg("#tradeoffChart", 820, 460);
    let margin = {top: 26, right: 176, bottom: 58, left: 68};
    let w = 820 - margin.left - margin.right;
    let h = 460 - margin.top - margin.bottom;
    let g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
    let xKey = d3.select("#tradeoffX").property("value") || "Density_g_cm3";
    let yKey = d3.select("#tradeoffY").property("value") || "YieldStrength_MPa";
    let x = d3.scaleLinear().domain(d3.extent(filteredAlloys, d => d[xKey])).nice().range([0, w]);
    let y = d3.scaleLinear().domain(d3.extent(filteredAlloys, d => d[yKey])).nice().range([h, 0]);
    let color = colorScale("AdjustedScore", filteredAlloys);
    let r = d3.scaleSqrt().domain(d3.extent(filteredAlloys, d => d.Conductivity_MS_m)).range([3, 9]);
    let xMeta = metricInfo(xKey);
    let yMeta = metricInfo(yKey);
    let xIsObjective = selectableMetrics.some(metric => metric.key === xKey);
    let yIsObjective = selectableMetrics.some(metric => metric.key === yKey);
    let showDecisionLayer = xIsObjective && yIsObjective;
    let xThreshold = d3.quantile(filteredAlloys.map(d => d[xKey]).sort(d3.ascending), xMeta.higher ? 0.75 : 0.25);
    let yThreshold = d3.quantile(filteredAlloys.map(d => d[yKey]).sort(d3.ascending), yMeta.higher ? 0.75 : 0.25);
    let paretoData = showDecisionLayer ? paretoFront(filteredAlloys, xKey, yKey) : [];
    let paretoSet = new Set(paretoData.map(d => d.candidate_id));

    d3.select("#tradeoffSelectMode").classed("active", tradeoffInteractionMode === "select");
    d3.select("#tradeoffBrushMode").classed("active", tradeoffInteractionMode === "brush");

    drawGrid(g, x, y, w, h);

    // The target region is only meaningful when both axes represent objectives.
    if (showDecisionLayer && Number.isFinite(xThreshold) && Number.isFinite(yThreshold)) {
        let x0 = xMeta.higher ? x(xThreshold) : 0;
        let x1 = xMeta.higher ? w : x(xThreshold);
        let y0 = yMeta.higher ? 0 : y(yThreshold);
        let y1 = yMeta.higher ? y(yThreshold) : h;
        g.append("rect")
            .attr("x", Math.min(x0, x1))
            .attr("y", Math.min(y0, y1))
            .attr("width", Math.abs(x1 - x0))
            .attr("height", Math.abs(y1 - y0))
            .attr("fill", "#22c55e")
            .attr("opacity", 0.1)
            .attr("stroke", "#16a34a")
            .attr("stroke-dasharray", "5 4");
        g.append("text")
            .attr("class", "heatNote")
            .attr("x", Math.min(x0, x1) + 8)
            .attr("y", Math.min(y0, y1) + 18)
            .text("promising region");
    }

    drawAxis(g, x, y, w, h, metricLabel(xKey), metricLabel(yKey));

    // Pareto-efficient candidates are not dominated on the chosen two metrics.
    if (paretoData.length > 1) {
        let frontierLine = d3.line()
            .x(d => x(d[xKey]))
            .y(d => y(d[yKey]))
            .curve(d3.curveMonotoneX);
        let sortedFrontier = paretoData.slice().sort((a, b) => d3.ascending(a[xKey], b[xKey]));
        g.append("path")
            .datum(sortedFrontier)
            .attr("fill", "none")
            .attr("stroke", "#f59e0b")
            .attr("stroke-width", 3)
            .attr("stroke-linejoin", "round")
            .attr("stroke-linecap", "round")
            .attr("d", frontierLine);
    }

    g.selectAll("circle")
        .data(filteredAlloys)
        .join("circle")
        .attr("cx", d => x(d[xKey]))
        .attr("cy", d => y(d[yKey]))
        .attr("r", d => r(d.Conductivity_MS_m))
        .attr("fill", d => color(d.AdjustedScore))
        .attr("opacity", d => paretoSet.has(d.candidate_id) || selectedIds.includes(d.candidate_id) ? 0.95 : 0.45)
        .attr("stroke", d => paretoSet.has(d.candidate_id) ? "#f59e0b" : selectedIds.includes(d.candidate_id) ? "#111827" : "#ffffff")
        .attr("stroke-width", d => paretoSet.has(d.candidate_id) ? 1.9 : selectedIds.includes(d.candidate_id) ? 1.4 : 0.25)
        .on("mousemove", (event, d) => showTip(event, tooltipHtml(d)))
        .on("mouseout", hideTip)
        .on("click", (event, d) => toggleSelected(d));

    let legend = svg.append("g").attr("class", "tradeoffLegend").attr("transform", `translate(${margin.left + w + 18},${margin.top + 36})`);
    legend.append("text").attr("class", "legendTitle").attr("x", 0).attr("y", -14).text("Encoding");
    legend.append("circle").attr("cx", 7).attr("cy", 0).attr("r", 5).attr("fill", "#f59e0b").attr("stroke", "#92400e");
    legend.append("text").attr("x", 20).attr("y", 4).attr("class", "legendText").text("Pareto front");
    legend.append("rect").attr("x", 2).attr("y", 20).attr("width", 10).attr("height", 10).attr("fill", "#22c55e").attr("opacity", 0.25).attr("stroke", "#16a34a");
    legend.append("text").attr("x", 20).attr("y", 29).attr("class", "legendText").text("target quartile");
    legend.append("circle").attr("cx", 7).attr("cy", 50).attr("r", 6).attr("fill", "#7dd3fc").attr("opacity", 0.45).attr("stroke", "#ffffff");
    legend.append("text").attr("x", 20).attr("y", 54).attr("class", "legendText").text("all candidates");
    legend.append("text").attr("class", "heatNote").attr("x", 0).attr("y", 84).text("Color: score");
    legend.append("text").attr("class", "heatNote").attr("x", 0).attr("y", 100).text("Size: conductivity");

    g.append("text")
        .attr("class", "heatNote")
        .attr("x", 0)
        .attr("y", -4)
        .text(showDecisionLayer ? "Color = adjusted score; size = electrical conductivity" : "Relationship view from heatmap: input variable versus selected performance outcome");

    if (tradeoffInteractionMode === "brush") {
        // Brushing the scatterplot filters the entire dashboard to the selected
        // trade-off region.
        let brush = d3.brush()
            .extent([[0, 0], [w, h]])
            .on("end", event => {
                if (!event.selection) return;
                let [[x0, y0], [x1, y1]] = event.selection;
                brushedIds = new Set(filteredAlloys
                    .filter(d => x0 <= x(d[xKey]) && x(d[xKey]) <= x1 && y0 <= y(d[yKey]) && y(d[yKey]) <= y1)
                    .map(d => d.candidate_id));
                tradeoffInteractionMode = "select";
                applyFiltersAndRender();
            });
        g.append("g").attr("class", "brush tradeoffBrush").call(brush);
    }
}

// Stacked bars show the selected candidates' scrap recipes. Each row sums to
// 100%, making the input mixture easy to compare across candidates.
function renderScrapComposition() {
    let container = d3.select("#scrapCompositionChart").html("");
    if (!selectedAlloys.length) {
        container.append("p").attr("class", "emptyState").text("Select candidates to compare their recycled scrap mixture.");
        return;
    }

    let width = 650;
    let height = 140 + selectedAlloys.length * 78;
    let margin = {top: 46, right: 38, bottom: 60, left: 104};
    let w = width - margin.left - margin.right;
    let h = height - margin.top - margin.bottom;
    let svg = container.append("svg").attr("class", "chartSvg").attr("width", width).attr("height", height).attr("viewBox", `0 0 ${width} ${height}`);
    let g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
    let x = d3.scaleLinear().domain([0, 100]).range([0, w]);
    let y = d3.scaleBand().domain(selectedAlloys.map(d => d.candidate_id)).range([0, h]).padding(0.28);

    g.append("g").attr("class", "saAxis").call(d3.axisLeft(y).tickSize(0));
    g.append("g").attr("class", "saAxis").attr("transform", `translate(0,${h})`).call(d3.axisBottom(x).ticks(5).tickFormat(d => d + "%"));

    selectedAlloys.forEach(candidate => {
        let start = 0;
        scrapRatios.forEach(scrap => {
            let value = Math.max(0, +candidate[scrap.key] || 0);
            let segment = g.append("rect")
                .attr("x", x(start))
                .attr("y", y(candidate.candidate_id))
                .attr("width", x(start + value) - x(start))
                .attr("height", y.bandwidth())
                .attr("fill", scrapColor(scrap.label))
                .attr("opacity", 0.9)
                .on("mousemove", event => showTip(event, `<b>${candidate.candidate_id}</b><br>${scrap.label}: ${oneDecimal(value)}%`))
                .on("mouseout", hideTip);
            if (value >= 12) {
                g.append("text")
                    .attr("x", x(start + value / 2))
                    .attr("y", y(candidate.candidate_id) + y.bandwidth() / 2 + 4)
                    .attr("text-anchor", "middle")
                    .attr("class", "compositionLabel")
                    .attr("fill", "#ffffff")
                    .text(scrap.label);
            }
            start += value;
        });
    });

    svg.append("text").attr("x", margin.left).attr("y", 20).attr("class", "heatNote").text("Each bar sums to 100% scrap input for a selected candidate.");

    let legend = svg.append("g").attr("transform", `translate(${margin.left},${height - 24})`);
    scrapRatios.forEach((scrap, i) => {
        let item = legend.append("g").attr("transform", `translate(${i * 72},0)`);
        item.append("rect").attr("width", 10).attr("height", 10).attr("fill", scrapColor(scrap.label));
        item.append("text").attr("x", 14).attr("y", 9).attr("class", "legendText").text(scrap.label);
    });
}

// Top candidate cards provide a compact shortlist and double as selection
// controls for pinning candidates into the explanation views.
function renderRanking() {
    let data = filteredAlloys.slice().sort((a, b) => d3.descending(a.AdjustedScore, b.AdjustedScore)).slice(0, 6);
    let container = d3.select("#rankingChart").html("").append("div").attr("class", "candidateCardGrid");

    let cards = container.selectAll(".candidateCard")
        .data(data)
        .join("article")
        .attr("class", d => "candidateCard" + (selectedIds.includes(d.candidate_id) ? " selected" : ""))
        .style("border-color", d => selectedIds.includes(d.candidate_id) ? familyColor(d.BlendFamily) : null)
        .on("mousemove", (event, d) => showTip(event, tooltipHtml(d)))
        .on("mouseout", hideTip)
        .on("click", (event, d) => toggleSelected(d));

    cards.html((d, i) => `
        <div class="candidateCardTop">
            <span class="rankBadge">${i + 1}</span>
            <div><b>${d.candidate_id}</b><small>${d.BlendFamily}</small></div>
            <strong>${oneDecimal(d.AdjustedScore)}</strong>
        </div>
        <div class="miniScrapBar">${scrapBarHtml(d)}</div>
        <dl class="candidateMetrics">
            <div><dt>YS</dt><dd>${oneDecimal(d.YieldStrength_MPa)}</dd></div>
            <div><dt>Den</dt><dd>${twoDecimal(d.Density_g_cm3)}</dd></div>
            <div><dt>CSC</dt><dd>${twoDecimal(d.CSC)}</dd></div>
            <div><dt>Cond.</dt><dd>${twoDecimal(d.Conductivity_MS_m)}</dd></div>
        </dl>
        <p class="candidateSelectHint">${selectedIds.includes(d.candidate_id) ? "Pinned for detailed comparison" : "Click to pin for detailed comparison"}</p>
    `);
}

// Candidate profile cards expose normalized strengths and weaknesses for the
// selected candidates, supporting details-on-demand after brushing or clicking.
function renderProfile() {
    let container = d3.select("#profileChart").html("");
    if (!selectedAlloys.length) {
        container.append("p").attr("class", "emptyState").text("Click candidates in the landscape, trade-off chart, or ranking to pin up to three profiles.");
        return;
    }

    let cards = container.append("div").attr("class", "profileCardGrid")
        .selectAll(".profileCard")
        .data(selectedAlloys)
        .join("article")
        .attr("class", "profileCard")
        .style("border-color", d => familyColor(d.BlendFamily));

    cards.html(candidate => `
        <div class="profileCardHeader">
            <div>
                <b>${candidate.candidate_id}</b>
                <small>${candidate.BlendFamily}</small>
            </div>
            <strong>${oneDecimal(candidate.AdjustedScore)}</strong>
        </div>
        <div class="miniScrapBar">${scrapBarHtml(candidate)}</div>
        <dl class="profilePhysicalValues">
            <div><dt>YS</dt><dd>${oneDecimal(candidate.YieldStrength_MPa)} MPa</dd></div>
            <div><dt>Density</dt><dd>${twoDecimal(candidate.Density_g_cm3)} g/cm3</dd></div>
            <div><dt>CSC</dt><dd>${twoDecimal(candidate.CSC)}</dd></div>
            <div><dt>Cond.</dt><dd>${twoDecimal(candidate.Conductivity_MS_m)} MS/m</dd></div>
        </dl>
        <div class="profileScoreBars">
            ${profileMetrics.map(metric => `
                <div class="profileScoreRow">
                    <span>${metric.label}</span>
                    <div class="profileScoreTrack">
                        <i style="width:${Math.max(0, Math.min(1, candidate[metric.key])) * 100}%; background:${familyColor(candidate.BlendFamily)}"></i>
                    </div>
                    <b>${twoDecimal(candidate[metric.key])}</b>
                </div>
            `).join("")}
        </div>
        <p>${candidateInterpretation(candidate)}</p>
    `);
}

// Relationship Analysis tab combines multivariate profile, input-output
// correlation, distribution context, and explanatory candidate cards.
function renderRelationships() {
    if (!alloyData.length) return;
    renderParallel();
    renderHeatmap();
    renderHistogram();
    renderExplanationCards();
}

// Returns the relationship tab to a clean demonstration state without changing
// the loaded data. It clears brush filtering, restores default relationship
// metrics, and lets the render pipeline reseed the top visible candidates.
function resetRelationshipView() {
    brushedIds = null;
    tradeoffInteractionMode = "select";
    d3.select("#tradeoffX").property("value", "Density_g_cm3");
    d3.select("#tradeoffY").property("value", "YieldStrength_MPa");
    d3.select("#histMetric").property("value", "YieldStrength_MPa");
    selectedIds = [];
    applyFiltersAndRender();
}

// Parallel coordinates connect the chosen scrap, chemistry, and performance
// axes. A sampled context layer keeps the chart readable and performant.
function renderParallel() {
    let svg = chartSvg("#parallelChart", 1600, 500);
    let margin = {top: 48, right: 30, bottom: 108, left: 34};
    let w = 1600 - margin.left - margin.right;
    let h = 500 - margin.top - margin.bottom;
    let g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
    let sample = filteredAlloys.length > 520 ? filteredAlloys.filter((d, i) => i % Math.ceil(filteredAlloys.length / 520) === 0) : filteredAlloys;
    let selectedSet = new Set(selectedIds);
    let x = d3.scalePoint().domain(parallelAxes.map(d => d.key)).range([0, w]).padding(0.35);
    let scales = new Map(parallelAxes.map(axis => [axis.key, d3.scaleLinear().domain(d3.extent(alloyData, d => d[axis.key])).nice().range([h, 0])]));
    let line = d3.line();

    // Converts a candidate row into a polyline across the parallel axes.
    function path(d) {
        return line(parallelAxes.map(axis => [x(axis.key), scales.get(axis.key)(d[axis.key])]));
    }

    // Thin context lines show the visible population; selected lines are drawn
    // heavier on top to support comparison without hiding the distribution.
    g.selectAll("path.context")
        .data(sample)
        .join("path")
        .attr("class", "context")
        .attr("d", path)
        .attr("fill", "none")
        .attr("stroke", d => familyColor(d.BlendFamily))
        .attr("stroke-width", 0.7)
        .attr("opacity", 0.14);

    g.selectAll("path.selected")
        .data(selectedAlloys)
        .join("path")
        .attr("class", "selected")
        .attr("d", path)
        .attr("fill", "none")
        .attr("stroke", d => familyColor(d.BlendFamily))
        .attr("stroke-width", 2.6)
        .attr("opacity", 0.95);

    // Transparent wide paths provide an easier hover/click target than the thin
    // visible lines.
    let hitData = Array.from(new Map(sample.concat(selectedAlloys).map(d => [d.candidate_id, d])).values());
    g.selectAll("path.parallelHit")
        .data(hitData)
        .join("path")
        .attr("class", "parallelHit")
        .attr("d", path)
        .attr("fill", "none")
        .attr("stroke", "transparent")
        .attr("stroke-width", 10)
        .attr("pointer-events", "stroke")
        .style("cursor", "pointer")
        .on("mousemove", (event, d) => showTip(event, tooltipHtml(d)))
        .on("mouseout", hideTip)
        .on("click", (event, d) => toggleSelected(d));

    let axisG = g.selectAll("g.dimension")
        .data(parallelAxes)
        .join("g")
        .attr("class", "dimension")
        .attr("transform", d => `translate(${x(d.key)},0)`);

    axisG.each(function(axis) {
        d3.select(this).append("g").attr("class", "saAxis").call(d3.axisLeft(scales.get(axis.key)).ticks(5));
    });
    axisG.append("text")
        .attr("class", "parallelLabel")
        .attr("y", -14)
        .attr("text-anchor", "middle")
        .text(d => d.label);

    axisG.filter(d => d.group === "Performance")
        .append("text")
        .attr("class", "parallelDirection")
        .attr("y", h + 22)
        .attr("text-anchor", "middle")
        .text(d => d.better === "higher" ? "higher better" : "lower better");

    let groups = d3.groups(parallelAxes, d => d.group);
    groups.forEach(([group, axes]) => {
        let first = x(axes[0].key);
        let last = x(axes[axes.length - 1].key);
        g.append("text").attr("x", (first + last) / 2).attr("y", -32).attr("class", "parallelGroup").text(group);
    });

    let legend = svg.append("g").attr("transform", `translate(${margin.left + 4},${margin.top + h + 58})`);
    legend.append("text").attr("class", "legendTitle").attr("y", -12).text("Line color: dominant scrap family");
    svg.append("text")
        .attr("class", "parallelNote")
        .attr("x", margin.left + w - 360)
        .attr("y", margin.top + h + 50)
        .text("Performance axes show desired direction below each axis.");
    families.forEach((family, i) => {
        let col = i % 3;
        let row = Math.floor(i / 3);
        let item = legend.append("g").attr("transform", `translate(${col * 180},${row * 24})`);
        item.append("line")
            .attr("x1", 0)
            .attr("x2", 24)
            .attr("y1", 0)
            .attr("y2", 0)
            .attr("stroke", familyColor(family))
            .attr("stroke-width", 4)
            .attr("stroke-linecap", "round");
        item.append("text").attr("x", 30).attr("y", 4).attr("class", "legendText").text(family);
    });
}

// Input -> performance heatmap. Rows are explanatory scrap/chemistry variables;
// columns are final material properties, and cells encode Pearson correlation.
function renderHeatmap() {
    let inputs = relationshipInputs;
    let outputs = relationshipOutputs;
    let data = filteredAlloys.length > 1200 ? filteredAlloys.filter((d, i) => i % Math.ceil(filteredAlloys.length / 1200) === 0) : filteredAlloys;
    let cells = inputs.flatMap((row, rowIndex) => outputs.map((col, colIndex) => ({
        row,
        col,
        rowIndex,
        colIndex,
        value: correlation(data, row.key, col.key)
    })));

    let cellW = 64;
    let cellH = 34;
    let left = 140;
    let top = 106;
    let svg = chartSvg("#heatmapChart", 610, 610);
    let color = d3.scaleDiverging([-1, 0, 1], d3.interpolateRdBu).clamp(true);
    let matrixW = outputs.length * cellW;
    let matrixH = inputs.length * cellH;

    svg.append("g")
        .attr("transform", `translate(${left},${top})`)
        .selectAll("rect")
        .data(cells)
        .join("rect")
        .attr("x", d => d.colIndex * cellW)
        .attr("y", d => d.rowIndex * cellH)
        .attr("width", cellW - 2)
        .attr("height", cellH - 2)
        .attr("rx", 2)
        .attr("fill", d => color(-d.value))
        .attr("stroke", d => Math.abs(d.value) >= 0.65 ? "#334a62" : "#ffffff")
        .attr("stroke-width", d => Math.abs(d.value) >= 0.65 ? 1.05 : 1)
        .attr("cursor", "pointer")
        .on("mousemove", (event, d) => showTip(event, `${d.row.label} → ${d.col.label}<br/>r = ${twoDecimal(d.value)}<br/><span class="tipMuted">${correlationMeaning(d.value)}</span><br/><span class="tipMuted">Click to inspect in Trade-Off view</span>`))
        .on("mouseout", hideTip)
        .on("click", (event, d) => {
            // Clicking a relationship cell turns it into an x/y trade-off view.
            d3.select("#tradeoffX").property("value", d.row.key);
            d3.select("#tradeoffY").property("value", d.col.key);
            tradeoffInteractionMode = "select";
            showDashboardSection("sectionDiscovery");
        });

    let dividerLayer = svg.append("g").attr("transform", `translate(${left},${top})`);
    dividerLayer.append("line")
        .attr("class", "heatDivider")
        .attr("x1", 0)
        .attr("x2", matrixW)
        .attr("y1", 6 * cellH)
        .attr("y2", 6 * cellH);

    svg.append("g").attr("transform", `translate(${left - 6},${top})`)
        .selectAll("text")
        .data(inputs)
        .join("text")
        .attr("x", 0)
        .attr("y", (d, i) => i * cellH + 22)
        .attr("text-anchor", "end")
        .attr("class", "heatLabel")
        .text(d => d.label);

    svg.append("g").attr("transform", `translate(${left},${top - 8})`)
        .selectAll("text")
        .data(outputs)
        .join("text")
        .attr("transform", (d, i) => `translate(${i * cellW + cellW / 2},0) rotate(-45)`)
        .attr("text-anchor", "start")
        .attr("class", "heatLabel")
        .text(d => d.label);

    let groupLabels = [
        {label: "Scrap ratios", start: 0, end: 6},
        {label: "Chemistry", start: 6, end: 12}
    ];
    svg.append("g").selectAll("text")
        .data(groupLabels)
        .join("text")
        .attr("class", "heatGroupLabel")
        .attr("x", 24)
        .attr("y", d => top + ((d.start + d.end) / 2) * cellH)
        .attr("text-anchor", "start")
        .attr("transform", d => `rotate(-90,24,${top + ((d.start + d.end) / 2) * cellH})`)
        .text(d => d.label);

    svg.append("text")
        .attr("class", "heatGroupLabel")
        .attr("x", left + matrixW / 2)
        .attr("y", 38)
        .attr("text-anchor", "middle")
        .text("Performance outcomes");

    let defs = svg.append("defs");
    let gradient = defs.append("linearGradient").attr("id", "correlationLegendGradient");
    d3.range(0, 1.01, 0.1).forEach(t => {
        let value = -1 + t * 2;
        gradient.append("stop").attr("offset", (t * 100) + "%").attr("stop-color", color(-value));
    });
    let legend = svg.append("g").attr("transform", `translate(${left},${top + matrixH + 36})`);
    legend.append("text").attr("class", "heatNote").attr("x", 0).attr("y", -10).text("Correlation coefficient");
    legend.append("rect").attr("width", 170).attr("height", 12).attr("fill", "url(#correlationLegendGradient)");
    legend.append("text").attr("class", "heatNote").attr("x", 0).attr("y", 30).text("-1");
    legend.append("text").attr("class", "heatNote").attr("x", 82).attr("y", 30).text("0");
    legend.append("text").attr("class", "heatNote").attr("x", 158).attr("y", 30).text("+1");
    legend.append("text").attr("class", "heatNote").attr("x", 205).attr("y", 1).text("Rows are scrap/chemistry inputs.");
    legend.append("text").attr("class", "heatNote").attr("x", 205).attr("y", 18).text("Columns are final material properties.");
}

// Distribution view compares selected candidates against the currently visible
// population for one metric.
function renderHistogram() {
    let key = d3.select("#histMetric").property("value") || "YieldStrength_MPa";
    let width = 610;
    let height = 610;
    let svg = chartSvg("#histogramChart", width, height);
    let margin = {top: 82, right: 28, bottom: 60, left: 66};
    let w = width - margin.left - margin.right;
    let h = height - margin.top - margin.bottom;
    let g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
    let x = d3.scaleLinear().domain(histogramDomain(filteredAlloys, key)).range([0, w]);
    let bins = d3.bin().domain(x.domain()).thresholds(28).value(d => d[key])(filteredAlloys);
    let y = d3.scaleLinear().domain([0, d3.max(bins, d => d.length) || 1]).nice().range([h, 0]);
    let visibleValues = filteredAlloys.map(d => +d[key]).filter(Number.isFinite).sort(d3.ascending);
    let populationQ1 = d3.quantile(visibleValues, 0.25);
    let populationMedian = d3.quantile(visibleValues, 0.5);
    let populationQ3 = d3.quantile(visibleValues, 0.75);

    drawGrid(g, x, y, w, h);
    // The middle 50% band and median give context for whether selected
    // candidates are typical or exceptional for the chosen metric.
    if (Number.isFinite(populationQ1) && Number.isFinite(populationQ3)) {
        g.append("rect")
            .attr("class", "histogramMiddleBand")
            .attr("x", x(populationQ1))
            .attr("y", 0)
            .attr("width", Math.max(0, x(populationQ3) - x(populationQ1)))
            .attr("height", h);
        [populationQ1, populationQ3].forEach(value => {
            g.append("line")
                .attr("class", "histogramQuartileLine")
                .attr("x1", x(value))
                .attr("x2", x(value))
                .attr("y1", 0)
                .attr("y2", h);
        });
    }
    g.append("g").attr("class", "saAxis").attr("transform", `translate(0,${h})`).call(d3.axisBottom(x));
    g.append("g").attr("class", "saAxis").call(d3.axisLeft(y).ticks(5));

    g.selectAll("rect")
        .data(bins)
        .join("rect")
        .attr("x", d => x(d.x0) + 1)
        .attr("y", d => y(d.length))
        .attr("width", d => Math.max(0, x(d.x1) - x(d.x0) - 2))
        .attr("height", d => h - y(d.length))
        .attr("fill", "#1d9fe8")
        .attr("opacity", 0.82);

    if (Number.isFinite(populationMedian)) {
        let medianX = x(populationMedian);
        g.append("line")
            .attr("class", "histogramMedianLine")
            .attr("x1", medianX)
            .attr("x2", medianX)
            .attr("y1", 0)
            .attr("y2", h)
            .attr("stroke", "#334155")
            .attr("stroke-width", 1.8)
            .attr("stroke-dasharray", "7 5")
            .attr("opacity", 0.85);
    }

    if (selectedAlloys.length) {
        let selectedValues = selectedAlloys.map(d => +d[key]).filter(Number.isFinite);
        let selectedMean = d3.mean(selectedValues);
        let comparison = selectedMean < populationMedian ? "below" : selectedMean > populationMedian ? "above" : "near";
        let interpretation = histogramInterpretation(key, comparison);

        if (Number.isFinite(selectedMean)) {
            let selectedMeanX = x(selectedMean);
            g.append("line")
                .attr("class", "histogramSelectedMeanLine")
                .attr("x1", selectedMeanX)
                .attr("x2", selectedMeanX)
                .attr("y1", 0)
                .attr("y2", h)
                .attr("stroke", "#7c3aed")
                .attr("stroke-width", 1.8)
                .attr("stroke-dasharray", "2 3")
                .attr("opacity", 0.85);
        }

        // Selected markers are placed near the baseline to avoid confusing them
        // with population counts in the histogram bars.
        selectedAlloys.forEach((candidate, index) => {
            let xPos = x(candidate[key]);
            let offset = (index - (selectedAlloys.length - 1) / 2) * 8;
            let markerX = Math.max(9, Math.min(w - 9, xPos + offset));
            g.append("circle")
                .attr("class", "histogramSelectedMarker")
                .attr("cx", markerX)
                .attr("cy", h - 13)
                .attr("r", 5.5)
                .attr("fill", familyColor(candidate.BlendFamily))
                .attr("stroke", "#ffffff")
                .attr("stroke-width", 1.7)
                .on("mousemove", event => showTip(event, tooltipHtml(candidate)))
                .on("mouseout", hideTip)
                .on("click", () => toggleSelected(candidate));
        });

        svg.append("text")
            .attr("class", "histogramMarkerLabel")
            .attr("x", margin.left)
            .attr("y", 56)
            .text(interpretation);
    }

    let legend = svg.append("g").attr("class", "histogramLegend").attr("transform", `translate(${margin.left},28)`);
    legend.append("rect").attr("x", 0).attr("y", -8).attr("width", 18).attr("height", 10).attr("fill", "#fef3c7").attr("stroke", "#f59e0b").attr("opacity", 0.9);
    legend.append("text").attr("x", 24).attr("y", 1).text("middle 50% of visible population");
    legend.append("line").attr("x1", 210).attr("x2", 232).attr("y1", -3).attr("y2", -3).attr("stroke", "#334155").attr("stroke-width", 1.8).attr("stroke-dasharray", "7 5");
    legend.append("text").attr("x", 240).attr("y", 1).text("population median");
    if (selectedAlloys.length) {
        legend.append("line").attr("x1", 378).attr("x2", 400).attr("y1", -3).attr("y2", -3).attr("stroke", "#7c3aed").attr("stroke-width", 1.8).attr("stroke-dasharray", "2 3");
        legend.append("text").attr("x", 408).attr("y", 1).text("selected mean");
    }

    g.append("text").attr("class", "dashboardAxisLabel").attr("x", w).attr("y", h + 38).attr("text-anchor", "end").text(metricLabel(key));
    g.append("text").attr("class", "dashboardAxisLabel").attr("transform", "rotate(-90)").attr("x", 0).attr("y", -42).attr("text-anchor", "end").text("Candidate count");
}

// Creates a rounded histogram domain so axes stay readable across metrics with
// very different numeric ranges.
function histogramDomain(data, key) {
    let values = data.map(d => +d[key]).filter(Number.isFinite);
    let extent = d3.extent(values);
    if (!Number.isFinite(extent[0]) || !Number.isFinite(extent[1])) return [0, 1];
    if (extent[0] === extent[1]) return [extent[0] - 1, extent[1] + 1];

    let span = extent[1] - extent[0];
    let roughStep = span / 12;
    let power = Math.pow(10, Math.floor(Math.log10(roughStep)));
    let ratio = roughStep / power;
    let step = ratio >= 5 ? 5 * power : ratio >= 2 ? 2 * power : power;
    return [
        Math.floor(extent[0] / step) * step,
        Math.ceil(extent[1] / step) * step
    ];
}

// Converts selected-vs-population comparison into a short audience-facing note.
function histogramInterpretation(key, comparison) {
    let metric = metricInfo(key);
    let directionText = comparison === "near" ? "near the visible-population median" : `${comparison} the visible-population median`;
    let quality;
    if (comparison === "near") {
        quality = "typical for this metric";
    } else if ((comparison === "above" && metric.higher) || (comparison === "below" && !metric.higher)) {
        quality = "favourable for candidate discovery";
    } else {
        quality = "a trade-off to inspect";
    }
    return `Selected mean is ${directionText}: ${quality}.`;
}

// Final explanation cards summarize selected candidates in plain language.
function renderExplanationCards() {
    let cards = d3.select("#explanationCards").html("");
    if (!selectedAlloys.length) {
        cards.append("p").attr("class", "emptyState").text("Select candidates in Candidate Discovery to explain them here.");
        return;
    }

    let card = cards.selectAll(".explanationCard")
        .data(selectedAlloys)
        .join("article")
        .attr("class", "explanationCard")
        .style("border-color", d => familyColor(d.BlendFamily));

    card.html(d => `
        <h3>${d.candidate_id}</h3>
        <p><b>${d.BlendFamily}</b> · adjusted score ${oneDecimal(d.AdjustedScore)} · original score ${oneDecimal(d.CompositeScore)}</p>
        <dl>
            <dt>Scrap mixture</dt><dd>${scrapText(d)}</dd>
            <dt>Performance</dt><dd>YS ${oneDecimal(d.YieldStrength_MPa)} MPa · density ${twoDecimal(d.Density_g_cm3)} · CSC ${twoDecimal(d.CSC)}</dd>
            <dt>Conductivity</dt><dd>${twoDecimal(d.Conductivity_MS_m)} MS/m electrical · ${oneDecimal(d.ThermalConductivity_W_mK)} W/mK thermal</dd>
            <dt>Interpretation</dt><dd>${candidateInterpretation(d)}</dd>
        </dl>
    `);
}

// Shared SVG factory used by all D3 charts.
function chartSvg(selector, width, height) {
    return d3.select(selector).html("").append("svg")
        .attr("class", "chartSvg")
        .attr("width", width)
        .attr("height", height)
        .attr("viewBox", `0 0 ${width} ${height}`);
}

// Shared grid and axis helpers keep quantitative chart styling consistent.
function drawGrid(g, x, y, w, h) {
    g.append("g").attr("class", "saGrid").attr("transform", `translate(0,${h})`).call(d3.axisBottom(x).ticks(6).tickSize(-h).tickFormat(""));
    g.append("g").attr("class", "saGrid").call(d3.axisLeft(y).ticks(6).tickSize(-w).tickFormat(""));
}

function drawAxis(g, x, y, w, h, xLabel, yLabel) {
    g.append("g").attr("class", "saAxis").attr("transform", `translate(0,${h})`).call(d3.axisBottom(x).ticks(6));
    g.append("g").attr("class", "saAxis").call(d3.axisLeft(y).ticks(6));
    g.append("text").attr("class", "dashboardAxisLabel").attr("x", w).attr("y", h + 38).attr("text-anchor", "end").text(xLabel);
    g.append("text").attr("class", "dashboardAxisLabel").attr("transform", "rotate(-90)").attr("x", 0).attr("y", -42).attr("text-anchor", "end").text(yLabel);
}

// Chooses a color scale based on variable meaning: categorical values use
// ordinal palettes; score and metric values use continuous scales.
function colorScale(metric, data) {
    if (metric === "BlendFamily") return familyColor;
    if (metric === "Cluster") return clusterColor;
    if (metric === "CSC") return d3.scaleSequential(d3.extent(data, d => d[metric]).reverse(), d3.interpolateRdYlGn);
    if (metric === "Density_g_cm3") return d3.scaleSequential(d3.extent(data, d => d[metric]).reverse(), d3.interpolateViridis);
    return d3.scaleSequential(d3.extent(data, d => d[metric]), d3.interpolateTurbo);
}

// Draws either a categorical legend or a continuous color ramp.
function drawLegend(svg, metric, scale, x = 640, y = 24) {
    let g = svg.append("g").attr("transform", `translate(${x},${y})`);
    g.append("text").attr("class", "legendTitle").text("Color: " + legendMetricLabel(metric));
    if (metric === "BlendFamily" || metric === "Cluster") {
        let values = metric === "BlendFamily" ? families : clusterColor.domain();
        let scale = metric === "BlendFamily" ? familyColor : clusterColor;
        values.forEach((value, i) => {
            let row = g.append("g").attr("transform", `translate(0,${22 + i * 18})`);
            row.append("circle").attr("r", 5).attr("fill", scale(value));
            row.append("text").attr("x", 12).attr("y", 4).attr("class", "legendText").text(value);
        });
        return;
    }
    let defs = svg.append("defs");
    let gradient = defs.append("linearGradient").attr("id", "colorLegendGradient");
    d3.range(0, 1.01, 0.1).forEach(t => gradient.append("stop").attr("offset", (t * 100) + "%").attr("stop-color", scale(scale.domain()[0] + t * (scale.domain()[1] - scale.domain()[0]))));
    g.append("rect").attr("y", 18).attr("width", 130).attr("height", 12).attr("fill", "url(#colorLegendGradient)");
    g.append("text").attr("y", 48).attr("class", "legendText").text(oneDecimal(scale.domain()[0]) + " → " + oneDecimal(scale.domain()[1]));
}

function legendMetricLabel(metric) {
    const labels = {
        Conductivity_MS_m: "Elec. conductivity (MS/m)",
        ThermalConductivity_W_mK: "Therm. conductivity (W/mK)"
    };
    return labels[metric] || metricLabel(metric);
}

// Pins/unpins a candidate. We keep at most three selected candidates so detail
// views stay readable on screen.
function toggleSelected(d) {
    if (selectedIds.includes(d.candidate_id)) {
        selectedIds = selectedIds.filter(id => id !== d.candidate_id);
    } else {
        selectedIds = selectedIds.concat(d.candidate_id).slice(-3);
    }
    applyFiltersAndRender();
}

// Focuses the dashboard on a single candidate. The global t-SNE view uses this
// because a point click should mean "inspect this alloy", while ranking cards
// still use toggleSelected for multi-candidate comparison.
function focusSelected(d) {
    selectedIds = [d.candidate_id];
    applyFiltersAndRender();
}

function metricInfo(key) {
    return selectableMetrics.find(metric => metric.key === key) || {key, label: metricLabel(key), higher: true};
}

// Computes a simple 2D Pareto frontier for the selected trade-off variables.
// The direction of "better" is read from metric metadata.
function paretoFront(data, xKey, yKey) {
    let xMeta = metricInfo(xKey);
    let yMeta = metricInfo(yKey);
    let sorted = data
        .filter(d => Number.isFinite(d[xKey]) && Number.isFinite(d[yKey]))
        .slice()
        .sort((a, b) => {
            let ax = xMeta.higher ? a[xKey] : -a[xKey];
            let bx = xMeta.higher ? b[xKey] : -b[xKey];
            let ay = yMeta.higher ? a[yKey] : -a[yKey];
            let by = yMeta.higher ? b[yKey] : -b[yKey];
            return d3.descending(ax, bx) || d3.descending(ay, by);
        });

    let frontier = [];
    let bestY = -Infinity;
    sorted.forEach(d => {
        let yScore = yMeta.higher ? d[yKey] : -d[yKey];
        if (yScore > bestY) {
            frontier.push(d);
            bestY = yScore;
        }
    });
    return frontier;
}

// Pearson correlation used by the input -> performance heatmap. Missing or
// non-finite values are ignored pairwise.
function correlation(data, a, b) {
    let pairs = data
        .map(d => [d[a], d[b]])
        .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
    let n = pairs.length;
    if (n < 3) return 0;
    let xs = pairs.map(d => d[0]);
    let ys = pairs.map(d => d[1]);
    let mx = d3.mean(xs), my = d3.mean(ys);
    let num = 0, dx = 0, dy = 0;
    for (let i = 0; i < n; i++) {
        let vx = xs[i] - mx;
        let vy = ys[i] - my;
        num += vx * vy;
        dx += vx * vx;
        dy += vy * vy;
    }
    return dx && dy ? num / Math.sqrt(dx * dy) : 0;
}

// Tooltip helper for turning a correlation coefficient into a readable phrase.
function correlationMeaning(value) {
    let strength = Math.abs(value) >= 0.65 ? "strong" : Math.abs(value) >= 0.35 ? "moderate" : "weak";
    let direction = value > 0 ? "positive" : value < 0 ? "negative" : "no clear";
    return `${strength} ${direction} association`;
}

// Converts internal column names into presentation labels. Keeping this in one
// place prevents the chart titles, tables, and tooltips from drifting apart.
function metricLabel(key) {
    const labels = {
        AdjustedScore: "Adjusted score",
        CompositeScore: "Composite score",
        YieldStrength_MPa: "Yield strength (MPa)",
        Density_g_cm3: "Density (g/cm3)",
        CSC: "Hot crack susceptibility",
        Hardness_HV: "Hardness (HV)",
        Conductivity_MS_m: "Electrical conductivity (MS/m)",
        ThermalConductivity_W_mK: "Thermal conductivity (W/mK)",
        Cluster: "k-means cluster",
        KS1295_pct: "KS1295",
        Alloy6082_pct: "6082",
        Alloy2024_pct: "2024",
        BatBox_pct: "bat-box",
        Alloy3003_pct: "3003",
        Alloy4032_pct: "4032"
    };
    return labels[key] || key;
}

// Compact labels are used where axis space is limited.
function shortLabel(key) {
    return metricLabel(key).replace("Yield strength (MPa)", "YS").replace("Density (g/cm3)", "Den").replace("Electrical conductivity (MS/m)", "Cond.").replace("Thermal conductivity (W/mK)", "Therm.").replace("Hot crack susceptibility", "CSC");
}

// Keeps preview-table numbers readable without hiding the original precision
// used by the calculations.
function formatPreviewValue(value, key) {
    if (typeof value === "number") {
        if (key === "AdjustedScore" || key === "CompositeScore") return oneDecimal(value);
        if (key === "Density_g_cm3" || key === "CSC" || key === "Conductivity_MS_m") return twoDecimal(value);
        return oneDecimal(value);
    }
    return value;
}

// Summarizes the three largest scrap contributors for a selected candidate.
function scrapText(d) {
    let scraps = [
        ["KS1295", d.KS1295_pct],
        ["6082", d.Alloy6082_pct],
        ["2024", d.Alloy2024_pct],
        ["bat-box", d.BatBox_pct],
        ["3003", d.Alloy3003_pct],
        ["4032", d.Alloy4032_pct]
    ].sort((a, b) => d3.descending(a[1], b[1])).slice(0, 3);
    return scraps.map(s => s[0] + " " + oneDecimal(s[1]) + "%").join(" · ");
}

// Builds the small stacked recipe bar reused in candidate cards.
function scrapBarHtml(d) {
    return scrapRatios.map(scrap => {
        let value = Math.max(0, +d[scrap.key] || 0);
        return `<span title="${scrap.label} ${oneDecimal(value)}%" style="width:${value}%;background:${scrapColor(scrap.label)}"></span>`;
    }).join("");
}

// Generates a short human-readable explanation from the normalized objectives.
// This is intentionally phrased as interpretation, not proof of material quality.
function candidateInterpretation(d) {
    let parts = [];
    if (d.NormStrength > 0.75) parts.push("high strength");
    if (d.NormLowDensity > 0.7) parts.push("low density");
    if (d.NormLowCSC > 0.7) parts.push("low crack risk");
    if (d.NormElectrical > 0.7 || d.NormThermal > 0.7) parts.push("good conductivity");
    return parts.length ? "Promising because it combines " + parts.join(", ") + "." : "Balanced candidate, but not extreme on the main goals.";
}

// Shared tooltip content for candidate-level marks across the dashboard.
function tooltipHtml(d) {
    return `<b>${d.candidate_id}</b><br>${d.BlendFamily}<br>
        Cluster: ${d.Cluster}<br>
        Adjusted score: ${oneDecimal(d.AdjustedScore)}<br>
        Original score: ${oneDecimal(d.CompositeScore)}<br>
        YS: ${oneDecimal(d.YieldStrength_MPa)} MPa<br>
        Density: ${twoDecimal(d.Density_g_cm3)} g/cm3<br>
        CSC: ${twoDecimal(d.CSC)}<br>
        Conductivity: ${twoDecimal(d.Conductivity_MS_m)} MS/m`;
}

// One floating tooltip is reused for all SVG views so the interface stays tidy.
function showTip(event, html) {
    d3.select("body").selectAll(".dashboardTooltip").data([null]).join("div")
        .attr("class", "tooltip dashboardTooltip")
        .style("opacity", 1)
        .html(html)
        .style("left", (event.pageX + 14) + "px")
        .style("top", (event.pageY - 12) + "px");
}

// Hide rather than remove the tooltip, avoiding repeated DOM creation.
function hideTip() {
    d3.select(".dashboardTooltip").style("opacity", 0);
}
