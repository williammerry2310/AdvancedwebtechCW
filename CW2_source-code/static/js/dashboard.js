// dashboard.js - makes the dashboard page work.
// 1. Fills the filter dropdowns with data from the API.
// 2. When a filter changes, asks the API for new data.
// 3. Draws the summary cards and three D3 charts: a bar chart (fish per species),
//    a line chart (fish per year) and a histogram (fish lengths).

// root is a shortcut to the page. format adds commas to numbers (12345 -> 12,345).
// filterIds are the ids of the five dropdowns on the page.
// latestRequest counts refreshes, so out-of-date results can be ignored.
const root = document;
const format = d3.format(",");
const filterIds = ["species", "region", "start", "end", "site"];
let latestRequest = 0;

/**
 * Fetch a URL from our API and return the JSON data.
 * Throws an error if the server replies with an error code (e.g. 400 or 500).
 */
async function getJSON(path) {
    const response = await fetch(path);
    if (!response.ok) {
        throw new Error(`Request failed: ${response.status}`);
    }
    return response.json();
}

/**
 * Show the four summary boxes at the top of the dashboard.
 * stats comes from /api/summary, e.g. {fish: 1200, species: 18, sites: 10, surveys: 30}
 */
function summaryCards(stats) {
    // Each item is [label, value].
    const items = [
        ["Recorded fish", stats.fish],
        ["Species", stats.species],
        ["Sites", stats.sites],
        ["Surveys", stats.surveys]
    ];
    // Turn each item into a small HTML box and put them all on the page.
    root.querySelector("#cards").innerHTML = items
        .map(([label, value]) => `<div class="panel"><strong>${format(value)}</strong>${label}</div>`)
        .join("");
}

/**
 * Draw a horizontal bar chart of how many fish were recorded for each species.
 * target - where to draw it, e.g. "#speciesChart"
 * data   - list from /api/species-counts: [{label: "Brown trout", value: 120}, ...]
 */
function barChart(target, data) {
    // Clear the old chart first. If there is no data, show a message instead.
    const node = d3.select(target);
    node.selectAll("*").remove();
    if (!data.length) return node.append("p").text("No matching records.");

    // Display at most twelve species with positive recorded catches.
    const top = data.filter(d => +d.value > 0).slice(0, 12);
    if (!top.length) return node.append("p").text("No recorded catches.");

    // Chart size. margin leaves room for the axes and labels.
    // The chart gets taller when there are more species.
    // viewBox lets the chart shrink on small screens, and aria-label describes it for screen readers.
    const margin = { top: 15, right: 30, bottom: 40, left: 115 };
    const width = 520;
    const height = Math.max(270, top.length * 30 + margin.top + margin.bottom);
    const svg = node.append("svg")
        .attr("viewBox", `0 0 ${width} ${height}`)
        .attr("role", "img")
        .attr("aria-label", "Bar chart showing recorded catches by species");
    // Scales turn data into pixel positions.
    // x: number of fish -> bar length. y: species name -> which row.
    const x = d3.scaleLinear()
        .domain([0, d3.max(top, d => +d.value)]).nice()
        .range([margin.left, width - margin.right]);
    const y = d3.scaleBand()
        .domain(top.map(d => d.label))
        .range([margin.top, height - margin.bottom]).padding(.2);

    // Draw the bottom axis (numbers) and the left axis (species names).
    svg.append("g")
        .attr("transform", `translate(0,${height - margin.bottom})`)
        .call(d3.axisBottom(x).ticks(5));
    svg.append("g")
        .attr("transform", `translate(${margin.left},0)`)
        .call(d3.axisLeft(y));
    // Label under the bottom axis.
    svg.append("text").attr("x", (margin.left + width - margin.right) / 2)
        .attr("y", height - 5).attr("text-anchor", "middle")
        .attr("font-size", 12).text("Recorded fish (count)");
    // Draw one bar per species. <title> shows a tooltip when you hover over a bar.
    svg.selectAll("rect").data(top).join("rect")
        .attr("x", margin.left)
        .attr("y", d => y(d.label))
        .attr("width", d => x(+d.value) - margin.left)
        .attr("height", y.bandwidth())
        .attr("fill", "#146b83")
        .append("title")
        .text(d => `${d.label}: ${format(d.value)} recorded fish`);
}

/**
 * Draw a line chart of how many fish were recorded in each survey year.
 * target - where to draw it, e.g. "#yearChart"
 * data   - list from /api/yearly-counts: [{year: 2022, value: 300, surveys: 4}, ...]
 */
function lineChart(target, data) {
    // Clear the old chart first. If there is no data, show a message instead.
    const node = d3.select(target);
    node.selectAll("*").remove();
    if (!data.length) return node.append("p").text("No matching survey years.");

    // Chart size and room for the axes.
    const margin = { top: 20, right: 25, bottom: 45, left: 65 };
    const width = 520;
    const height = 320;
    const svg = node.append("svg")
        .attr("viewBox", `0 0 ${width} ${height}`)
        .attr("role", "img")
        .attr("aria-label", "Line chart of recorded fish by survey year");
    // x: year -> position left to right. y: number of fish -> height.
    const x = d3.scaleLinear()
        .domain(d3.extent(data, d => +d.year))
        .range([margin.left, width - margin.right]);
    // If there is only one year, widen the axis a little so the chart can still be drawn.
    if (x.domain()[0] === x.domain()[1]) {
        x.domain([x.domain()[0] - .5, x.domain()[1] + .5]);
    }
    const y = d3.scaleLinear()
        .domain([0, d3.max(data, d => +d.value) || 1]).nice()
        .range([height - margin.bottom, margin.top]);

    // Draw the axes. format("d") shows years as 2024, not 2,024.
    svg.append("g")
        .attr("transform", `translate(0,${height - margin.bottom})`)
        .call(d3.axisBottom(x).tickFormat(d3.format("d")).ticks(Math.min(6, data.length)));
    svg.append("g")
        .attr("transform", `translate(${margin.left},0)`)
        .call(d3.axisLeft(y).ticks(5));

    // Axis labels. The left label is rotated so it runs up the side.
    svg.append("text").attr("x", width / 2).attr("y", height - 5)
        .attr("text-anchor", "middle").attr("font-size", 12).text("Survey year");
    svg.append("text").attr("transform", `translate(15,${height / 2}) rotate(-90)`)
        .attr("text-anchor", "middle").attr("font-size", 12).text("Recorded fish (count)");
    // A missing year means no survey, not zero fish. So the data is split into
    // groups of back-to-back years, and each group gets its own line.
    // This leaves a gap in the line where a year is missing.
    const chunks = [];
    let current = [];
    for (const point of data) {
        if (current.length && +point.year - +current[current.length - 1].year > 1) {
            chunks.push(current);
            current = [];
        }
        current.push(point);
    }
    if (current.length) chunks.push(current);

    // Draw one line for each group of years.
    for (const chunk of chunks) {
        svg.append("path").datum(chunk)
            .attr("fill", "none")
            .attr("stroke", "#35845b")
            .attr("stroke-width", 3)
            .attr("d", d3.line().x(d => x(+d.year)).y(d => y(+d.value)));
    }
    // Draw a dot for every year, with a hover tooltip.
    svg.selectAll("circle").data(data).join("circle")
        .attr("cx", d => x(+d.year))
        .attr("cy", d => y(+d.value))
        .attr("r", 5)
        .attr("fill", "#146b83")
        .append("title")
        .text(d => `${d.year}: ${format(d.value)} recorded fish; ${d.surveys} surveys`);
}

/**
 * Draw a histogram: how many measured fish fall into each length range.
 * target - where to draw it, e.g. "#lengthChart"
 * data   - list from /api/length-distribution: [{length: 154}, {length: 201}, ...]
 */
function histogram(target, data) {
    // Clear the old chart first.
    const node = d3.select(target);
    node.selectAll("*").remove();
    // Keep only real numbers above 0. If none are left, show a message.
    const values = data.map(d => +d.length)
        .filter(d => Number.isFinite(d) && d > 0);
    if (!values.length) {
        return node.append("p").text("No individual length measurements for this selection.");
    }

    // Chart size. This chart is wider because it fills the whole row.
    const margin = { top: 20, right: 25, bottom: 45, left: 65 };
    const width = 850;
    const height = 300;
    const svg = node.append("svg")
        .attr("viewBox", `0 0 ${width} ${height}`)
        .attr("role", "img")
        .attr("aria-label", "Histogram of measured fish lengths in millimetres");
    // x: fish length -> position left to right.
    const x = d3.scaleLinear()
        .domain([0, d3.max(values)]).nice()
        .range([margin.left, width - margin.right]);
    // Group the lengths into bins (ranges such as 0-20 mm, 20-40 mm).
    // The bin edges line up with about 15 marks on the x axis.
    const bins = d3.bin().domain(x.domain()).thresholds(x.ticks(15))(values);
    // y: number of fish in a bin -> bar height.
    const y = d3.scaleLinear()
        .domain([0, d3.max(bins, d => d.length) || 1]).nice()
        .range([height - margin.bottom, margin.top]);

    // Draw the axes and their labels.
    svg.append("g")
        .attr("transform", `translate(0,${height - margin.bottom})`)
        .call(d3.axisBottom(x));
    svg.append("g")
        .attr("transform", `translate(${margin.left},0)`)
        .call(d3.axisLeft(y).ticks(5));
    svg.append("text").attr("x", width / 2).attr("y", height - 5)
        .attr("text-anchor", "middle").attr("font-size", 12).text("Fish length (mm)");
    svg.append("text").attr("transform", `translate(15,${height / 2}) rotate(-90)`)
        .attr("text-anchor", "middle").attr("font-size", 12).text("Measured fish (count)");
    // Draw one bar per bin. Taking away 2 pixels leaves a small gap between bars.
    svg.selectAll("rect").data(bins).join("rect")
        .attr("x", d => x(d.x0) + 1)
        .attr("y", d => y(d.length))
        .attr("width", d => Math.max(0, x(d.x1) - x(d.x0) - 2))
        .attr("height", d => y(0) - y(d.length))
        .attr("fill", "#35845b")
        .append("title")
        .text(d => `${d.x0}–${d.x1} mm: ${d.length} measured fish`);
}

/**
 * Get fresh data for the chosen filters and redraw everything.
 * query     - filter text for the URL, e.g. "?species=X&start=2022"
 * requestId - which refresh this is, used to ignore out-of-date replies
 * Returns true if it worked, false if it failed, or null if the reply was out of date.
 */
async function updateCharts(query = "", requestId = latestRequest) {
    try {
        // Ask for all four sets of data at the same time.
        // Promise.all waits until every one has arrived.
        const [summary, species, year, lengths] = await Promise.all([
            getJSON("/api/summary" + query),
            getJSON("/api/species-counts" + query),
            getJSON("/api/yearly-counts" + query),
            getJSON("/api/length-distribution" + query)
        ]);
        // If the user changed a filter while we were waiting, a newer request
        // is on its way, so throw these old results away.
        if (requestId !== latestRequest) return null;
        // Draw the cards and the three charts with the new data.
        summaryCards(summary);
        barChart("#speciesChart", species);
        lineChart("#yearChart", year);
        histogram("#lengthChart", lengths);
        return true;
    } catch (error) {
        if (requestId !== latestRequest) return null;
        // Show the error on the page in place of the cards.
        document.querySelector("#cards").textContent =
            "Unable to load chart data: " + error.message;
        return false;
    }
}

/**
 * Read the five dropdowns and build the filter text for the URL.
 * Only dropdowns with a value are included, e.g. "?species=X&site=Y".
 * Returns "" if no filters are chosen.
 */
function getSelectedFilters() {
    const params = new URLSearchParams();
    for (const filterId of filterIds) {
        const value = document.getElementById(filterId).value;
        if (value) params.set(filterId, value);
    }
    return params.toString() ? "?" + params.toString() : "";
}

/**
 * Runs whenever a filter changes. Shows a loading message,
 * redraws the charts, then says whether it worked.
 */
async function refresh() {
    // Give this refresh a new number, so older replies can be spotted and ignored.
    const requestId = ++latestRequest;
    const status = document.getElementById("status");
    status.textContent = "Loading filtered results…";
    const result = await updateCharts(getSelectedFilters(), requestId);
    if (result === true) status.textContent = "Showing results for the selected filters.";
    if (result === false) status.textContent = "Unable to load filtered results.";
}

/**
 * Set up the dashboard when the page first opens:
 * fill the dropdowns, connect the filters, then draw the first charts.
 */
async function initialise() {
    // Load the options for every dropdown at the same time.
    const [species, regions, years, sites] = await Promise.all([
        getJSON("/api/species"),
        getJSON("/api/regions"),
        getJSON("/api/years"),
        getJSON("/api/sites")
    ]);

    // Add one <option> to a dropdown for each item in the list.
    // valueKey is what gets sent to the API. labelKey is the text the user sees.
    function addOptions(id, data, valueKey, labelKey) {
        const select = document.getElementById(id);
        for (const item of data) {
            const option = document.createElement("option");
            option.value = item[valueKey];
            option.textContent = item[labelKey];
            select.append(option);
        }
    }

    // Fill each dropdown. Both year dropdowns use the same list of years.
    addOptions("species", species, "id", "name");
    addOptions("region", regions, "name", "name");
    addOptions("start", years, "year", "year");
    addOptions("end", years, "year", "year");
    addOptions("site", sites, "id", "name");

    // If the user came from the Survey Sites page (e.g. /dashboard?site=123),
    // select that site, but only if it really is in the list.
    const fromUrl = new URLSearchParams(window.location.search).get("site");
    if (fromUrl && [...document.getElementById("site").options]
        .some(option => option.value === fromUrl)) {
        document.getElementById("site").value = fromUrl;
    }

    // Redraw the charts whenever any dropdown changes.
    for (const filterId of filterIds) {
        document.getElementById(filterId).addEventListener("change", refresh);
    }
    // Reset button: clear every dropdown, remove ?site=... from the address bar,
    // and redraw with no filters.
    document.getElementById("reset").addEventListener("click", () => {
        for (const filterId of filterIds) {
            document.getElementById(filterId).value = "";
        }
        history.replaceState(null, "", window.location.pathname);
        refresh();
    });
    // Draw the charts for the first time.
    refresh();
}

// Start everything. If the dropdowns cannot be loaded, show the error.
initialise().catch(error => {
    document.getElementById("status").textContent =
        "Unable to load filters: " + error.message;
});
