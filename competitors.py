"""
competitors.py
--------------
Define your competitor list here. The competitor_match.py script
uses this to flag any SAM.gov award where the awardee name matches
one of these companies.

HOW TO FIND COMPETITOR UEIs:
  1. Go to sam.gov
  2. Search for the company name under "Entity Information"
  3. Copy their UEI (Unique Entity Identifier) — more reliable than name matching

Add as many competitors as you need. UEI is preferred but name fallback works too.
"""

COMPETITORS = [
    # Format: {"name": "Company Name", "uei": "XXXXXXXXXXX"}
    # UEI is optional but strongly recommended for accurate matching

    {"HDT": "HDT EXPEDITIONARY SYSTEMS INC",       "uei": "MNS7TJ9KVTJ1"},   # ← fill in
    {"name": "Competitor Two LLC",       "uei": ""},   # ← fill in
    {"name": "Competitor Three Corp",    "uei": ""},   # ← fill in

    # Example of a real entry (replace with actual competitors):
    # {"name": "Acme Electrical Systems", "uei": "ABCDE1234567"},
]

# Keywords that indicate a contract is in your wheelhouse
# even if the NAICS code isn't an exact match
OPPORTUNITY_KEYWORDS = [
    "electrical equipment",
    "power distribution",
    "transformer",
    "switchgear",
    "HVAC",
    "heating cooling",
    "refrigeration",
    "prefabricated",
    "metal fabrication",
    "engineering services",
    "motor generator",
]
