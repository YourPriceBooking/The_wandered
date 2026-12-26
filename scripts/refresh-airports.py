"""Refresh public/data/airports-v1.json manually with Python 3.10+.

Fetch only public directories and the small set of unmatched OurAirports pages.
Run from the repository root. No build, browser search or CI job needs network
access to these providers. Pass --audit-faa to recheck each US report in turn.
"""
import argparse
import csv
import io
import json
import re
import time
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path
from urllib.request import Request, urlopen

OUT = Path("public/data/airports-v1.json")
CSV = "https://davidmegginson.github.io/ourairports-data/"
FAA = "https://www.fly.faa.gov/fly/flyfaa/"
STATS = "https://www.flightstats.com/v2/sitemap"
FIDS = "https://www.fids.live/sitemap/xml/en"
INFO = "https://airportinfo.live/sitemap_airports_en.xml"
VIEW = "https://www.flightview.com/sitemap-{}.xml"
TYPES = {"large_airport": 0, "medium_airport": 1, "small_airport": 2}


def read(url):
    with urlopen(Request(url, headers={"User-Agent": "TheWandered/1.0 (https://www.thewandered.com/)"}), timeout=45) as res:
        return res.read().decode("utf-8-sig")


def sitemap(url):
    return {node.text for node in ET.fromstring(read(url)).findall(".//{*}loc")}


def check_faa(code):
    time.sleep(1)
    html = read(f"{FAA}flyfaaindex?ARPT={code}&p=1")
    return all(field in html for field in (f"({code}) Real-time Status", "General Arrival Delays",
                                          "General Departure Delays", "This information was last updated"))


def build(verified):
    countries = {r["code"]: r["name"] for r in csv.DictReader(io.StringIO(read(CSV + "countries.csv")))}
    airports = csv.DictReader(io.StringIO(read(CSV + "airports.csv")))
    stats = read(STATS)
    conditions = set(re.findall(r'href="/v2/airport-conditions/([A-Z]{3})"', stats))
    for direction in ("arrivals", "departures"):
        conditions &= set(re.findall(r'href="/v2/flight-tracker/' + direction + r'/([A-Z]{3})"', stats))

    # FIDS publishes http links in the index. Only link to their HTTPS counterparts.
    fids = {url.replace("http://", "https://", 1) for url in sitemap(FIDS)}
    info = sitemap(INFO)
    pairs = {}
    for url in info:
        match = re.fullmatch(r"https://airportinfo\.live/arrivals/([a-z]{3})/(airport-[a-z0-9.%_-]+)", url)
        if match and url.replace("/arrivals/", "/departures/") in info:
            pairs[match[1].upper()] = match[2]
    view = sitemap(VIEW.format(0)) | sitemap(VIEW.format(1))
    if min(len(conditions), len(fids) // 10, len(pairs), len(view) // 10) < 600:
        raise ValueError("Incomplete board directories. Inspect source format before refreshing.")

    if verified is None:
        mapped = set()
        for region in ("nw", "nc", "ne", "sw", "sc", "se", "fw"):
            mapped.update(re.findall(r"goAirportMap\('([A-Z]{3})'\)", read(FAA + region + "map")))
        if len(mapped) < 250:
            raise ValueError("Incomplete FAA map coverage")
        verified = {code for code in sorted(mapped) if check_faa(code)}

    result = []
    for row in airports:
        iata, ident = row["iata_code"], row["ident"]
        if row["scheduled_service"] != "yes" or row["type"] not in TYPES:
            continue
        # Ignore the seasonal fictional North Pole entry and never guess an IATA code.
        if iata == "XXX" or not re.fullmatch("[A-Z]{3}", iata):
            continue
        lat, lon = float(row["latitude_deg"]), float(row["longitude_deg"])
        if not (-90 <= lat <= 90 and -180 <= lon <= 180 and row["name"]):
            raise ValueError(iata)
        us = row["iso_country"] == "US"
        faa = us and iata in verified and row["local_code"] == iata
        has_view = "https://www.flightview.com/airport/" + iata in view
        slug = ""
        if iata in conditions:
            board = "stats"
        elif all(f"https://www.fids.live/{iata.lower()}/{side}" in fids for side in ("arrivals", "departures")):
            board = "fids"
        elif iata in pairs:
            board, slug = "info", pairs[iata]
        elif has_view:
            board = "view"
        else:
            if not re.fullmatch(r"[A-Z0-9-]+", ident):
                raise ValueError(ident)
            time.sleep(1)
            html = read(f"https://ourairports.com/airports/{ident}/flights.html")
            if not re.search(r"<iframe[^>]+/widget/en/" + iata + r"/arrivals['\"]", html):
                raise ValueError(f"Missing arrivals board for {iata}")
            board, slug = "our", ident

        region = row["iso_region"].split("-")[-1] if row["iso_country"] in ("US", "CA", "AU") else ""
        result.append([iata, row["icao_code"], row["name"], row["municipality"], countries[row["iso_country"]],
                       region, row["keywords"], TYPES[row["type"]], round(lat, 5), round(lon, 5), faa, board, slug,
                       has_view and board in ("fids", "info")])
    return sorted(result)


def save(rows):
    counts = Counter(r[11] for r in rows)
    if len(rows) < 3900 or len(rows) != len({r[0] for r in rows}) or sum(r[10] for r in rows) < 250:
        raise ValueError("Incomplete or duplicate airport list")
    print(len(rows), "airports,", sum(r[10] for r in rows), "FAA reports,", counts)
    lines = [json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in rows]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text("[\n" + ",\n".join(lines) + "\n]\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--audit-faa", action="store_true")
    args = parser.parse_args()
    known = None if args.audit_faa else {r[0] for r in json.loads(OUT.read_text(encoding="utf-8")) if r[10]}
    save(build(known))
