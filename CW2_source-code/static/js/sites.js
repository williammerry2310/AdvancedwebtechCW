// sites.js - live search for the Survey Sites table.
// As the user types, rows that do not contain the search text are hidden.
const siteSearch = document.querySelector("#siteSearch");

// Run this every time the text in the search box changes.
siteSearch.addEventListener("input", () => {
    let visibleCount = 0;
    // Make it lower case so the search ignores capital letters.
    const searchTerm = siteSearch.value.trim().toLowerCase();

    // Check every row. A row stays visible if any of its text matches,
    // so this searches the site name, region and area together.
    for (const row of document.querySelectorAll("#siteRows tr")) {
        const matches = row.textContent.toLowerCase().includes(searchTerm);
        row.hidden = !matches;
        if (matches) visibleCount++;
    }

    // Tell the user how many sites match.
    document.querySelector("#siteMessage").textContent =
        visibleCount + " sites shown";
});
