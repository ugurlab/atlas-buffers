"""Research validation for the published ATLaS pH tables."""
import csv
import json
import statistics
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def coordinates(table, rows):
    basic_key = (
        "stock_a_mL" if table["stocks"][0]["role"] == "basic" else "stock_b_mL"
    )
    points = [
        (row[basic_key] / (row["stock_a_mL"] + row["stock_b_mL"]), row["ph"])
        for row in rows
    ]
    if len(points) < 2 or any(
        previous[0] >= current[0] or previous[1] >= current[1]
        for previous, current in zip(points, points[1:])
    ):
        raise ValueError("The table must increase strictly in fraction and pH.")
    return points


def interpolate(pairs, target):
    if not pairs[0][0] <= target <= pairs[-1][0]:
        raise ValueError("Target falls outside the published interval.")
    for (x0, y0), (x1, y1) in zip(pairs, pairs[1:]):
        if x0 <= target <= x1:
            return y0 + (target - x0) / (x1 - x0) * (y1 - y0)
    raise ValueError("The target has no adjacent bracket.")


def check_csv(table):
    with (ROOT / "ph-tables" / (table["id"] + ".csv")).open(
        encoding="utf-8", newline=""
    ) as stream:
        csv_rows = list(csv.DictReader(stream))
    expected = [
        {key: "" if value is None else str(value) for key, value in row.items()}
        for row in table["rows"]
    ]
    # Compare numerically because JSON and CSV may render integral numbers differently.
    if len(expected) != len(csv_rows):
        raise AssertionError("CSV/JSON row counts differ.")
    for expected_row, csv_row in zip(expected, csv_rows):
        if set(expected_row) != set(csv_row):
            raise AssertionError("CSV/JSON fields differ.")
        for key, value in expected_row.items():
            found = csv_row[key]
            if found != value and (not found or not value or float(found) != float(value)):
                raise AssertionError(f"CSV/JSON entry differs: {key}")


def validate_recipes():
    raw_json = (ROOT / "recipes.json").read_text(encoding="utf-8")
    raw_csv = (ROOT / "recipes.csv").read_text(encoding="utf-8")
    counts = raw_json.count("\ufffd"), raw_csv.count("\ufffd")
    if any(counts):
        raise AssertionError(f"Replacement character counts: {counts}")
    entries = json.loads(raw_json)
    with (ROOT / "recipes.csv").open(encoding="utf-8", newline="") as stream:
        csv_entries = list(csv.DictReader(stream))
    if len(entries) != len(csv_entries):
        raise AssertionError("Recipe row counts differ.")
    for entry, record in zip(entries, csv_entries):
        if entry["target_ph"] is not None and entry["ph_at_temperature_C"] is None:
            raise AssertionError(f'Unspecified temperature field: {entry["id"]}')
        for key, value in entry.items():
            if key == "components":
                assert value == json.loads(record[key])
            else:
                assert ("" if value is None else str(value)) == record[key]
    print(f"Recipe parity: {len(entries)} rows. U+FFFD: JSON {counts[0]}, CSV {counts[1]}.")


def check_rejections():
    try:
        interpolate([(0.2, 4.0), (0.8, 6.0)], 0.1)
    except ValueError:
        pass
    else:
        raise AssertionError("Out-of-table value was accepted.")
    try:
        coordinates(
            {"stocks": [{"role": "basic"}, {"role": "acidic"}]},
            [
                {"stock_a_mL": 1, "stock_b_mL": 4, "ph": 6},
                {"stock_a_mL": 2, "stock_b_mL": 3, "ph": 5},
            ],
        )
    except ValueError:
        pass
    else:
        raise AssertionError("Nonmonotonic table was accepted.")


def run():
    check_rejections()
    validate_recipes()
    tables = json.loads((ROOT / "ph-tables.json").read_text(encoding="utf-8"))
    print("table,temperature_C,held_out,mean_abs_pH,max_abs_pH,worst_source_row,worst_published_pH,predicted_pH")
    for table in tables:
        check_csv(table)
        pooled = []
        for temperature in table["temperature_C"]:
            rows = [row for row in table["rows"] if row["temperature_C"] == temperature]
            points = coordinates(table, rows)
            results = []
            for index in range(1, len(points) - 1):
                fraction, published = points[index]
                predicted = interpolate(points[index - 1:index + 2:2], fraction)
                results.append((abs(predicted - published), rows[index], predicted))
            pooled.extend(results)
            display(temperature, results, table["id"])
        if len(table["temperature_C"]) > 1:
            display("pooled", pooled, table["id"])


def display(temperature, results, table_id):
    max_error, row, prediction = max(results, key=lambda item: item[0])
    mean = statistics.mean(item[0] for item in results)
    label = "not given" if temperature is None else temperature
    print(
        f'{table_id},{label},{len(results)},{mean:.5f},{max_error:.5f},'
        f'{row["source_row"]},{row["ph"]:.2f},{prediction:.5f}'
    )


if __name__ == "__main__":
    run()
