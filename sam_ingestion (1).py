"""
SAM.gov Contract Intelligence - Initial Ingestion Script
---------------------------------------------------------
Pulls awarded contracts and active opportunities from SAM.gov
for all company NAICS codes. Saves raw JSON to data lake folder
and outputs a summary CSV for quick review.

Requirements:
    pip install requests pandas python-dotenv

Setup:
    1. Get your free API key at https://sam.gov/data-services
    2. Create a .env file with: SAM_API_KEY=your_key_here
    3. Run: python sam_ingestion.py
"""

import os
import json
import time
import requests
import pandas as pd
from datetime import datetime, timedelta
from dotenv import load_dotenv
from pathlib import Path

load_dotenv()

# ── Configuration ─────────────────────────────────────────────────────────────

SAM_API_KEY = os.getenv("SAM_API_KEY")
BASE_URL = "https://api.sam.gov/opportunities/v2/search"

# All company NAICS codes from SAM registration
NAICS_CODES = [
    "335999",  # PRIMARY - All Other Miscellaneous Electrical Equipment & Component Mfg
    "221310",  # Water Supply And Irrigation Systems
    "314910",  # Textile Bag And Canvas Mills
    "314999",  # All Other Miscellaneous Textile Product Mills
    "325211",  # Plastics Material And Resin Manufacturing
    "325998",  # All Other Miscellaneous Chemical Product And Preparation Manufacturing
    "332311",  # Prefabricated Metal Building And Component Manufacturing
    "332312",  # Fabricated Structural Metal Manufacturing
    "332439",  # Other Metal Container Manufacturing
    "332710",  # Machine Shops
    "332999",  # All Other Miscellaneous Fabricated Metal Product Manufacturing
    "333414",  # Heating Equipment (Except Warm Air Furnaces) Manufacturing
    "333415",  # Air-Conditioning And Warm Air Heating Equipment And Commercial And Industrial Refrigeration Equipment Manufacturing
    "335311",  # Power, Distribution, And Specialty Transformer Manufacturing
    "335312",  # Motor And Generator Manufacturing
    "335313",  # Switchgear And Switchboard Apparatus Manufacturing
    "335991",  # Carbon And Graphite Product Manufacturing
    "336212",  # Truck Trailer Manufacturing
    "336413",  # Other Aircraft Parts And Auxiliary Equipment Manufacturing
    "339113",  # Surgical Appliance And Supplies Manufacturing
    "423730",  # Warm Air Heating And Air-Conditioning Equipment And Supplies Merchant Wholesalers
    "488190",  # Other Support Activities For Air Transportation
    "541330",  # Engineering Services
    "541715",  # Research And Development In The Physical, Engineering, And Life Sciences
    "624221",  # Temporary Shelters
]

# Contract types to pull
NOTICE_TYPES = [
    "o",   # Solicitation
    "p",   # Presolicitation  ← high value: catch before award
    "r",   # Sources Sought   ← highest value: government gauging interest
    "k",   # Combined Synopsis/Solicitation
    "a",   # Award Notice
]

# Output paths (replace with your actual data lake paths)
OUTPUT_DIR = Path("./data_lake/raw")
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

TODAY = datetime.utcnow().strftime("%Y-%m-%d")
FIVE_YEARS_FROM_NOW = (datetime.utcnow() + timedelta(days=5*365)).strftime("%Y%m%d")

# ── API Helpers ────────────────────────────────────────────────────────────────

def fetch_opportunities(naics_code: str, notice_type: str, offset: int = 0) -> dict:
    """Fetch a page of opportunities from SAM.gov for one NAICS + notice type."""
    params = {
        "api_key": SAM_API_KEY,
        "naicsCode": naics_code,
        "ntype": notice_type,
        "limit": 100,
        "offset": offset,
        "postedFrom": "01/01/2019",   # pull last ~6 years for context
        "postedTo": datetime.utcnow().strftime("%m/%d/%Y"),
    }
    try:
        response = requests.get(BASE_URL, params=params, timeout=30)
        response.raise_for_status()
        return response.json()
    except requests.exceptions.HTTPError as e:
        print(f"  HTTP error for NAICS {naics_code} / type {notice_type}: {e}")
        return {}
    except Exception as e:
        print(f"  Error: {e}")
        return {}


def fetch_all_for_naics(naics_code: str) -> list[dict]:
    """Paginate through all results for a given NAICS code across all notice types."""
    all_records = []
    for notice_type in NOTICE_TYPES:
        offset = 0
        while True:
            data = fetch_opportunities(naics_code, notice_type, offset)
            opportunities = data.get("opportunitiesData", [])
            if not opportunities:
                break
            all_records.extend(opportunities)
            total = data.get("totalRecords", 0)
            offset += 100
            if offset >= total or offset >= 1000:  # SAM.gov caps at 1000/query
                break
            time.sleep(0.5)  # be polite to the API
    return all_records


# ── Main Pipeline ──────────────────────────────────────────────────────────────

def run_ingestion():
    print(f"\n{'='*60}")
    print(f"  SAM.gov Contract Ingestion — {TODAY}")
    print(f"  Pulling {len(NAICS_CODES)} NAICS codes")
    print(f"{'='*60}\n")

    all_records = []

    for i, naics in enumerate(NAICS_CODES, 1):
        print(f"[{i}/{len(NAICS_CODES)}] Fetching NAICS {naics}...")
        records = fetch_all_for_naics(naics)
        print(f"  → {len(records)} records found")
        all_records.extend(records)
        time.sleep(1)  # rate limit buffer between NAICS codes

    # Deduplicate by opportunity ID
    seen = set()
    unique_records = []
    for r in all_records:
        oid = r.get("noticeId") or r.get("solicitationNumber")
        if oid and oid not in seen:
            seen.add(oid)
            unique_records.append(r)

    print(f"\n✓ Total unique opportunities: {len(unique_records)}")

    # Save raw JSON to data lake
    raw_path = OUTPUT_DIR / f"sam_raw_{TODAY}.json"
    with open(raw_path, "w") as f:
        json.dump(unique_records, f, indent=2)
    print(f"✓ Raw JSON saved → {raw_path}")

    # ── Transform to flat CSV for analysis ──
    rows = []
    for r in unique_records:
        award = r.get("award", {}) or {}
        rows.append({
            "notice_id":            r.get("noticeId"),
            "title":                r.get("title"),
            "notice_type":          r.get("type", {}).get("value") if isinstance(r.get("type"), dict) else r.get("type"),
            "naics_code":           r.get("naicsCode"),
            "posted_date":          r.get("postedDate"),
            "response_deadline":    r.get("responseDeadLine"),
            "archive_date":         r.get("archiveDate"),
            "agency":               r.get("fullParentPathName"),
            "office":               r.get("officeAddress", {}).get("city"),
            "state":                r.get("officeAddress", {}).get("state"),
            "set_aside":            r.get("typeOfSetAside"),
            "contract_value":       award.get("amount"),
            "award_date":           award.get("date"),
            "awardee_name":         award.get("awardee", {}).get("name"),
            "awardee_uei":          award.get("awardee", {}).get("ueiSAM"),
            "solicitation_number":  r.get("solicitationNumber"),
            "ui_link":              r.get("uiLink"),
            "active":               r.get("active"),
            "description":          (r.get("description") or "")[:500],  # truncate for CSV
        })

    df = pd.DataFrame(rows)

    # ── Flag high-priority records ──

    # 1. Pre-award notices (sources sought, presolicitations) — catch early
    df["flag_pre_award"] = df["notice_type"].isin(["Sources Sought", "Presolicitation"])

    # 2. Awards expiring within 5 years (archive date as proxy)
    df["archive_date_parsed"] = pd.to_datetime(df["archive_date"], errors="coerce")
    expiry_cutoff = datetime.utcnow() + timedelta(days=5*365)
    df["flag_expiring_5yr"] = (
        df["archive_date_parsed"].notna() &
        (df["archive_date_parsed"] <= expiry_cutoff) &
        (df["archive_date_parsed"] >= datetime.utcnow())
    )

    # 3. High-value contracts (over $1M)
    df["contract_value_num"] = pd.to_numeric(df["contract_value"], errors="coerce")
    df["flag_high_value"] = df["contract_value_num"] >= 1_000_000

    # Save enriched CSV
    csv_path = OUTPUT_DIR / f"sam_opportunities_{TODAY}.csv"
    df.to_csv(csv_path, index=False)
    print(f"✓ CSV saved → {csv_path}")

    # ── Print summary ──
    print(f"\n{'─'*60}")
    print("  SUMMARY")
    print(f"{'─'*60}")
    print(f"  Total records:            {len(df)}")
    print(f"  Pre-award notices:        {df['flag_pre_award'].sum()}")
    print(f"  Expiring within 5 years:  {df['flag_expiring_5yr'].sum()}")
    print(f"  High value (>$1M):        {df['flag_high_value'].sum()}")
    print(f"\n  Top NAICS by volume:")
    print(df["naics_code"].value_counts().head(5).to_string())
    print(f"\n  Top awarding agencies:")
    print(df["agency"].value_counts().head(5).to_string())
    print(f"{'─'*60}\n")

    print("Next step: Add your competitors to competitors.py and run competitor_match.py\n")
    return df


if __name__ == "__main__":
    if not SAM_API_KEY:
        print("ERROR: SAM_API_KEY not set. Add it to your .env file.")
        print("Get your key at: https://sam.gov/data-services\n")
        exit(1)
    run_ingestion()
