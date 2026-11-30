"""Build the fish.db database from the three CSV files in the data folder.

Run this once before starting the website:  python import_data.py
It creates three tables: sites, counts and individual_lengths.
"""
import csv
import sqlite3
from pathlib import Path

# The folder this file is in, so paths work wherever the project is saved.
PROJECT_DIR = Path(__file__).resolve().parent
# Which CSV file goes into which database table.
CSV_FILES = {
    "sites": "FW_Fish_Sites_2026-09-20.csv",
    "counts": "FW_Fish_Counts_2026-09-20.csv",
    "individual_lengths": "FW_Fish_Individual_Lengths_2026-09-20.csv",
}
# Columns that hold whole numbers (INTEGER) or decimal numbers (REAL).
# Every other column is stored as text.
INTEGER_COLUMNS = {"EVENT_DATE_YEAR", "N_SURVEYS", "ALL_RUNS", "RUN1", "RUN2", "RUN3", "RUN4", "RUN5", "RUN6", "NO_OF_RUNS"}
REAL_COLUMNS = {"FISH_LENGTH", "FISH_WEIGHT", "SURVEY_LENGTH", "SURVEY_WIDTH", "SURVEY_AREA", "FISHED_WIDTH", "FISHED_AREA", "SPCSNO", "SPCSPV"}


def quote_identifier(name):
    """Put double quotes around a table or column name so SQL reads it safely.

    Any double quote inside the name is doubled, which is how SQL escapes it.
    """
    return '"' + name.replace('"', '""') + '"'


def convert_csv_value(raw, name):
    """Turn one CSV value into the right Python type.

    Empty cells become None (NULL in the database). Number columns become
    int or float. Everything else stays as text. A bad number stops the
    import with a clear error message.
    """
    if raw is None or not raw.strip():
        return None
    raw = raw.strip()
    try:
        if name in INTEGER_COLUMNS:
            return int(raw)
        if name in REAL_COLUMNS:
            return float(raw)
    except ValueError as error:
        raise ValueError(f"Invalid numeric value for {name}: {raw!r}") from error
    return raw


def import_csv_file(db, table, filename):
    """Read one CSV file and copy all its rows into a new database table.

    db       -- the open database connection
    table    -- name of the table to create
    filename -- the CSV file inside the data folder
    """
    # utf-8-sig removes a hidden marker that some programs add to the start of CSV files.
    with (PROJECT_DIR / "data" / filename).open(encoding="utf-8-sig", newline="") as stream:
        # DictReader reads each row as a dictionary: {column name: value}.
        reader = csv.DictReader(stream)
        # CSV exports contain an unnamed index column; it is not part of the survey data.
        fields = [name for name in (reader.fieldnames or []) if name]
        if not fields:
            raise ValueError(f"No columns found in {filename}")
        # Build the column list for CREATE TABLE, giving each column its type.
        definitions = ', '.join(f'{quote_identifier(name)} {"INTEGER" if name in INTEGER_COLUMNS else "REAL" if name in REAL_COLUMNS else "TEXT"}' for name in fields)
        db.execute(f'CREATE TABLE {quote_identifier(table)} ({definitions})')
        # Build the INSERT query with one ? for each column.
        placeholders = ', '.join('?' for _ in fields)
        columns = ', '.join(quote_identifier(name) for name in fields)
        sql = f'INSERT INTO {quote_identifier(table)} ({columns}) VALUES ({placeholders})'
        # Insert the rows one at a time and count them.
        count = 0
        for row in reader:
            # A row with more values than column names means the CSV is broken.
            if None in row:
                raise ValueError(f"Unexpected extra CSV field in {filename}, row {count + 2}")
            db.execute(sql, [convert_csv_value(row[name], name) for name in fields])
            count += 1
        print(f"{table}: {count} records")


def main():
    """Build the database from all three CSV files."""
    # Build into a temporary file first. If anything goes wrong,
    # the old fish.db is left untouched.
    temp = PROJECT_DIR / "fish_building.db"
    # Delete any half-built file left over from an earlier failed run.
    temp.unlink(missing_ok=True)
    try:
        with sqlite3.connect(temp) as db:
            for table, filename in CSV_FILES.items():
                import_csv_file(db, table, filename)
            # Indexes make searching and joining on these columns much faster.
            for table, field in [
                ("sites", "SITE_ID"), ("sites", "REGION"),
                ("counts", "SITE_ID"), ("counts", "SPECIES_ID"),
                ("counts", "EVENT_DATE_YEAR"), ("counts", "SURVEY_SPECIES_ID"),
                ("individual_lengths", "SURVEY_SPECIES_ID"),
                ("individual_lengths", "SPECIES_ID"),
            ]:
                db.execute(f'CREATE INDEX {quote_identifier("idx_" + table + "_" + field)} ON {quote_identifier(table)} ({quote_identifier(field)})')
        # Everything worked, so swap the new database in as fish.db.
        temp.replace(PROJECT_DIR / "fish.db")
    except Exception:
        # Something failed: delete the temporary file, then show the error.
        temp.unlink(missing_ok=True)
        raise
    print("Created fish.db")


# Only run the import when this file is run directly.
if __name__ == "__main__":
    main()
