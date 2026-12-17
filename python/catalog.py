"""Reads the 911 data file and answers questions about it: compare two cars, check a build."""

import json

MAX_NAME_LENGTH = 40

# field, label, unit, decimals
COMPARED = [
    ("length_mm", "Length", "mm", 0),
    ("width_mm", "Width", "mm", 0),
    ("height_mm", "Height", "mm", 0),
    ("wheelbase_mm", "Wheelbase", "mm", 0),
    ("weight_kg", "Weight", "kg", 0),
    ("power_ps", "Power", "PS", 0),
    ("kg_per_ps", "Weight per PS", "kg", 1),
    ("zero_to_100_s", "0 to 100 km/h", "s", 1),
    ("top_speed_kmh", "Top speed", "km/h", 0),
]


class InvalidBuild(ValueError):
    """The message is written for the person filling in the form."""


class Catalog:
    def __init__(self, path):
        with open(path, encoding="utf-8") as file:
            self.data = json.load(file)
        for car in self.data["generations"]:
            car["kg_per_ps"] = round(car["weight_kg"] / car["power_ps"], 1)
        self.generations = {car["id"]: car for car in self.data["generations"]}
        self.paints = {paint["id"]: paint for paint in self.data["paints"]}
        self.wheels = {wheel["id"]: wheel for wheel in self.data["wheels"]}

    def compare(self, first_id, second_id):
        """Rows for the comparison table, or None if either car is unknown."""
        first = self.generations.get(first_id)
        second = self.generations.get(second_id)
        if not first or not second:
            return None
        rows = [
            {
                "field": field,
                "label": label,
                "unit": unit,
                "decimals": decimals,
                "first": first[field],
                "second": second[field],
                "difference": round(second[field] - first[field], decimals),
            }
            for field, label, unit, decimals in COMPARED
        ]
        return {"first": first_id, "second": second_id, "rows": rows}

    def clean_build(self, payload):
        """Return a safe build dict, or raise InvalidBuild."""
        if not isinstance(payload, dict):
            raise InvalidBuild("Send the build as a JSON object.")

        name = payload.get("name", "")
        if not isinstance(name, str):
            raise InvalidBuild("The name must be text.")
        name = " ".join("".join(c if c.isprintable() else " " for c in name).split())
        if len(name) > MAX_NAME_LENGTH:
            raise InvalidBuild(f"Use {MAX_NAME_LENGTH} characters or fewer for the name.")

        choices = [
            ("generation", self.generations, "Choose one of the eight generations."),
            ("paint", self.paints, "Choose a paint from the list."),
            ("wheels", self.wheels, "Choose a wheel finish from the list."),
        ]
        build = {}
        for key, allowed, message in choices:
            value = payload.get(key)
            if not isinstance(value, str) or value not in allowed:
                raise InvalidBuild(message)
            build[key] = value

        build["name"] = name or f"My {self.generations[build['generation']]['name']}"
        return build
