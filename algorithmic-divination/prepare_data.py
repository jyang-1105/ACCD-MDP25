"""
CSV files of horoscopes  ->  input.txt

  python prepare_data.py horoscope.csv horoscope_chat.csv

Each horoscope becomes one entry with a tag line on top:

    @pisces/general
    There's a great day ahead of you, Pisces. ...

The tag line is what we later use as the prompt: the ritual works out
which tag to ask for, the model writes the rest.

Understands two layouts:
  sign, category, horoscope         (karthiksagarn/astro_horoscope)
  instruction, response             (chloeliu/horoscope-chat; sign and topic are read from the question)
"""
import csv
import random
import re
import sys
import unicodedata
from collections import Counter

SOURCES = sys.argv[1:] or ["horoscope.csv"]
OUT = "input.txt"
SIGNS = ["aries", "taurus", "gemini", "cancer", "leo", "virgo", "libra",
         "scorpio", "sagittarius", "capricorn", "aquarius", "pisces"]
TOPICS = {"love": "love", "career": "career", "work": "career", "money": "career",
          "wellness": "wellness", "health": "wellness", "birthday": "birthday"}

REPLACE = {
    "‘": "'", "’": "'", "“": '"', "”": '"',
    "–": "-", "—": " - ", "…": "...", " ": " ",
}

def clean(text):
    for a, b in REPLACE.items():
        text = text.replace(a, b)
    # keep plain ASCII so the character vocabulary stays small
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", text).strip()

def lower_fields(fields):
    return {f.lower().strip(): f for f in fields}

def read(path):
    with open(path, newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        cols = lower_fields(reader.fieldnames)
        for row in reader:
            if "instruction" in cols and "response" in cols:
                q = clean(row[cols["instruction"]]).lower()
                sign = next((s for s in SIGNS if s in q), None)
                topic = next((t for w, t in TOPICS.items() if w in q), "general")
                yield sign, topic, clean(row[cols["response"]])
            else:
                c_sign = cols.get("sign") or cols.get("zodiac")
                c_cat = cols.get("category") or cols.get("area")
                c_text = cols.get("horoscope") or cols.get("text") or cols.get("prediction")
                if not (c_sign and c_cat and c_text):
                    sys.exit(f"{path}: don't know these columns: {reader.fieldnames}")
                cat = clean(row[c_cat]).lower()
                yield clean(row[c_sign]).lower(), TOPICS.get(cat, "general"), clean(row[c_text])

seen, entries, per_source = set(), [], Counter()
for path in SOURCES:
    for sign, topic, text in read(path):
        if sign not in SIGNS or len(text) < 40 or text in seen:
            continue
        seen.add(text)
        entries.append((sign, topic, text))
        per_source[path] += 1

random.seed(3407)
random.shuffle(entries)

with open(OUT, "w", encoding="utf-8") as f:
    for sign, topic, text in entries:
        f.write(f"@{sign}/{topic}\n{text}\n\n")

data = open(OUT, encoding="utf-8").read()
print("from each file:  ", dict(per_source))
print(f"entries:          {len(entries)}")
print(f"characters:       {len(data):,}")
print(f"unique characters:{len(set(data))}")
print("signs:     ", dict(Counter(e[0] for e in entries)))
print("topics:    ", dict(Counter(e[1] for e in entries)))
print("\nfirst entry:\n" + data[:400])
