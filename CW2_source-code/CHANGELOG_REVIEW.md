# Version 4 readability and documentation revision

This revision retains the existing website pages, API routes, query parameters, filters, chart types, site search, visual styling and source datasets.

## Changes made
- Removed staged-version language from the application description and README.
- Renamed internal Python helpers/constants for clarity; URL routes and response fields remain unchanged.
- Added concise comments about SQL parameter binding, database rebuilds, chart calculations and missing survey years.
- Reformatted HTML, CSS and D3 JavaScript for easier reading.
- Moved the site table's inline search script into `static/js/sites.js` without changing its matching logic.
- Rewrote README around purpose, architecture, setup, endpoints, interpretation and manual verification.
- Preserved existing visible design and page layout; no new features were added.
- Corrected dashboard request-status handling on errors and prevented stale responses from replacing newer filter results. These affect error/race-condition behaviour only, not normal dashboard features.

## Deliberately not changed
- No dependent filter dropdowns, new chart labels, database constraints, additional charts, or new pages were introduced, because these would change the project's functionality or data model.
- `debug=True` remains for the same local development workflow.
- The supplied CSV files are unchanged.

## Verification
- Python files were checked for syntax using `py_compile`.
- JavaScript files were checked using `node --check`.
- Source CSV files were compared byte-for-byte with the original ZIP.
- Manual browser verification is still recommended after extracting and installing the Flask dependency.
