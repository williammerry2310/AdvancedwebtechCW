"""Main Flask app for the Freshwater Fish Discovery England website.

This file does two jobs:
1. It shows the web pages (Home, Dashboard, Survey Sites, About).
2. It gives the dashboard its data through small API links (the /api/... routes).
   These read from the fish.db database and send the results back as JSON.

Run "python import_data.py" once first to create fish.db, then run "python app.py".
"""
# sqlite3 lets Python read the database. Path builds file paths that work on any computer.
import sqlite3
from pathlib import Path
from flask import Flask, abort, jsonify, render_template, request

# Create the Flask app, and find fish.db in the same folder as this file.
app = Flask(__name__)
DATABASE_PATH = Path(__file__).resolve().parent / "fish.db"


def fetch_rows(sql, params=()):
    """Run a SELECT query on the database and return the results.

    sql    -- the SQL query, with a ? wherever a value goes
    params -- the values to put in place of each ?
    Each row comes back as a dictionary, e.g. {"SITE_NAME": "...", "REGION": "..."},
    so Flask can turn it straight into JSON.
    """
    # Stop with a clear message if the database has not been built yet.
    if not DATABASE_PATH.exists():
        raise RuntimeError("Database missing. Run python import_data.py")
    # Open the database and run the query. 'with' closes it again automatically.
    with sqlite3.connect(DATABASE_PATH) as db:
        # row_factory lets us read each column by its name instead of its number.
        db.row_factory = sqlite3.Row
        return [dict(row) for row in db.execute(sql, params)]


def get_request_filters():
    """Read the filters from the web address and check they are safe to use.

    The dashboard sends filters like /api/summary?species=X&start=2022.
    Returns a tuple: (species, region, site, start, end). Empty text means "no filter".
    If a value is not valid, it stops and sends back a 400 error instead.
    """
    # Get each filter from the URL. .strip() removes extra spaces.
    species = request.args.get("species", "").strip()
    region = request.args.get("region", "").strip()
    site = request.args.get("site", "").strip()
    start = request.args.get("start", "").strip()
    end = request.args.get("end", "").strip()
    # Very long values cannot be real filters, so reject them.
    if len(species) > 100 or len(region) > 100 or len(site) > 50:
        abort(400, description="Filter value is too long")
    # Years must be exactly four digits, like 2024.
    for year in (start, end):
        if year and (not year.isdigit() or len(year) != 4):
            abort(400, description="Years must be four digits")
    # The 'from' year cannot be later than the 'to' year.
    if start and end and int(start) > int(end):
        abort(400, description="From year cannot be after to year")
    return species, region, site, start, end


def build_filter_conditions(alias, year_column, selected):
    """Turn the chosen filters into a SQL WHERE clause.

    alias       -- short name for the table in the query ("c" = counts, "l" = lengths)
    year_column -- where the year is stored (this is different in each table)
    selected    -- the filters returned by get_request_filters()

    Returns (where_text, params). The user's values never go straight into the SQL.
    They go into params and replace each ? safely, which stops SQL injection.
    """
    species, region, site, start, end = selected
    # clauses holds each condition, params holds the matching values.
    clauses = []
    params = []
    # Only add a condition for the filters the user actually picked.
    if species:
        clauses.append(f"{alias}.SPECIES_ID = ?")
        params.append(species)
    if region:
        clauses.append("s.REGION = ?")
        params.append(region)
    if site:
        clauses.append(f"{alias}.SITE_ID = ?")
        params.append(site)
    if start:
        clauses.append(f"{year_column} >= ?")
        params.append(int(start))
    if end:
        clauses.append(f"{year_column} <= ?")
        params.append(int(end))
    # Join the conditions with AND. If nothing was picked, return no WHERE clause.
    return (" WHERE " + " AND ".join(clauses)) if clauses else "", params


def query_counts(select_sql, suffix=""):
    """Run a query on the counts table with the user's filters added.

    select_sql -- the SELECT part of the query (what to count or add up)
    suffix     -- extra SQL for the end, such as GROUP BY or ORDER BY
    The sites table is joined on so that we can filter by region.
    """
    where, params = build_filter_conditions("c", "c.EVENT_DATE_YEAR", get_request_filters())
    return fetch_rows(select_sql + " FROM counts c LEFT JOIN sites s ON c.SITE_ID = s.SITE_ID" + where + suffix, params)

# ---------- Web pages ----------
# Each route below shows one HTML page. The title appears in the browser tab.

# Home page.
@app.get("/")
def home():
    return render_template("home.html", title="Home")

# Dashboard page. The charts are drawn afterwards by dashboard.js.
@app.get("/dashboard")
def dashboard():
    return render_template("dashboard.html", title="Dashboard")

# Survey Sites page. The list of sites is read from the database here
# and put straight into the HTML table.
@app.get("/sites")
def sites():
    return render_template("sites.html", title="Survey Sites", sites=fetch_rows("SELECT SITE_ID,SITE_NAME,REGION,AREA,N_SURVEYS FROM sites ORDER BY SITE_NAME"))

# About page: explains where the data comes from and its limits.
@app.get("/about")
def about():
    return render_template("about.html", title="About the Data")

# ---------- API routes ----------
# These send back data as JSON (not HTML). dashboard.js calls them to fill
# the filter dropdowns and to draw the charts.

# Every species, for the Species dropdown.
@app.get("/api/species")
def species():
    return jsonify(fetch_rows("SELECT DISTINCT SPECIES_ID AS id, SPECIES_NAME AS name FROM counts ORDER BY name"))

# Every region, for the Region dropdown.
@app.get("/api/regions")
def regions():
    return jsonify(fetch_rows("SELECT DISTINCT REGION AS name FROM sites WHERE REGION IS NOT NULL ORDER BY name"))

# Every survey year, for the From year and To year dropdowns.
@app.get("/api/years")
def years():
    return jsonify(fetch_rows("SELECT DISTINCT EVENT_DATE_YEAR AS year FROM counts WHERE EVENT_DATE_YEAR IS NOT NULL ORDER BY year"))

# Every site, for the Site dropdown.
@app.get("/api/sites")
def api_sites():
    return jsonify(fetch_rows("SELECT SITE_ID AS id, SITE_NAME AS name, REGION AS region, AREA AS area FROM sites ORDER BY name"))

# Totals for the four summary cards. COALESCE turns an empty total into 0.
@app.get("/api/summary")
def summary():
    return jsonify(query_counts("""SELECT COUNT(DISTINCT c.SITE_ID) AS sites,
        COUNT(DISTINCT c.SURVEY_ID) AS surveys, COUNT(DISTINCT c.SPECIES_ID) AS species,
        COALESCE(SUM(c.ALL_RUNS),0) AS fish""")[0])

# Total fish recorded for each species, biggest first (for the bar chart).
@app.get("/api/species-counts")
def species_counts():
    return jsonify(query_counts("""SELECT c.SPECIES_NAME AS label,
        SUM(COALESCE(c.ALL_RUNS,0)) AS value""",
        " GROUP BY c.SPECIES_ID,c.SPECIES_NAME ORDER BY value DESC, label"))

# Total fish and number of surveys for each year (for the line chart).
@app.get("/api/yearly-counts")
def yearly_counts():
    return jsonify(query_counts("""SELECT c.EVENT_DATE_YEAR AS year,
        SUM(COALESCE(c.ALL_RUNS,0)) AS value,
        COUNT(DISTINCT c.SURVEY_ID) AS surveys""",
        " GROUP BY c.EVENT_DATE_YEAR ORDER BY c.EVENT_DATE_YEAR"))

# Every measured fish length (for the histogram).
@app.get("/api/length-distribution")
def length_distribution():
    # Lengths come from their own table and are NOT joined to the counts table.
    # Joining them would repeat each measurement and give wrong totals.
    # This table has no year column, so the year is taken from the first
    # four characters of EVENT_DATE (e.g. "2024-06-01" gives 2024).
    selected = get_request_filters()
    where, params = build_filter_conditions("l", "CAST(substr(l.EVENT_DATE,1,4) AS INTEGER)", selected)
    sql = """SELECT l.FISH_LENGTH AS length FROM individual_lengths l
        LEFT JOIN sites s ON l.SITE_ID = s.SITE_ID""" + where
    # Only keep real lengths (above 0). Use AND if there is already a WHERE, otherwise start one.
    sql += " AND l.FISH_LENGTH > 0" if where else " WHERE l.FISH_LENGTH > 0"
    return jsonify(fetch_rows(sql, params))

# If a filter check fails with a 400 error, send the reason back as JSON
# so the dashboard can show it.
@app.errorhandler(400)
def bad_request(error):
    return jsonify(error=error.description), 400

# Start the website when this file is run directly: http://127.0.0.1:5000
# debug=True shows errors and reloads on changes. Only use it on your own computer.
if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)  # Local development only
