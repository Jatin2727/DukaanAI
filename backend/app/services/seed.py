"""Sample (demo) data generator. Every seeded record is flagged `sample: true`."""
import random
from datetime import timedelta

from app.core.db import get_db, new_id, utcnow

# name, sku, category, purchase, selling, qty, min, unit, supplier
GROCERY = [
    ("Aashirvaad Atta 5kg", "ATT-005", "Staples", 215, 265, 42, 10, "bag", "Sharma Wholesale"),
    ("India Gate Basmati Rice 1kg", "RIC-001", "Staples", 98, 135, 6, 15, "pack", "Sharma Wholesale"),
    ("Tata Salt 1kg", "SLT-001", "Staples", 20, 28, 80, 20, "pack", "Sharma Wholesale"),
    ("Fortune Sunflower Oil 1L", "OIL-001", "Edible Oil", 128, 155, 4, 12, "bottle", "Gupta Traders"),
    ("Saffola Gold Oil 1L", "OIL-002", "Edible Oil", 165, 199, 18, 8, "bottle", "Gupta Traders"),
    ("Toor Dal 1kg", "DAL-001", "Pulses", 118, 150, 25, 10, "pack", "Sharma Wholesale"),
    ("Moong Dal 1kg", "DAL-002", "Pulses", 105, 135, 3, 8, "pack", "Sharma Wholesale"),
    ("Amul Butter 500g", "DRY-001", "Dairy", 245, 285, 12, 6, "pack", "Amul Distributor"),
    ("Amul Taaza Milk 1L", "DRY-002", "Dairy", 58, 68, 30, 20, "pack", "Amul Distributor"),
    ("Mother Dairy Curd 400g", "DRY-003", "Dairy", 38, 50, 8, 10, "cup", "Amul Distributor"),
    ("Tata Tea Gold 500g", "BEV-001", "Beverages", 245, 305, 15, 6, "pack", "Gupta Traders"),
    ("Nescafe Classic 100g", "BEV-002", "Beverages", 260, 330, 9, 5, "jar", "Gupta Traders"),
    ("Coca-Cola 750ml", "BEV-003", "Beverages", 32, 45, 48, 24, "bottle", "Metro Beverages"),
    ("Parle-G Biscuits 800g", "SNK-001", "Snacks", 72, 90, 36, 12, "pack", "Metro Beverages"),
    ("Lay's Classic Salted 52g", "SNK-002", "Snacks", 16, 20, 2, 20, "pack", "Metro Beverages"),
    ("Haldiram Bhujia 400g", "SNK-003", "Snacks", 88, 115, 22, 8, "pack", "Metro Beverages"),
    ("Maggi Noodles 12-pack", "SNK-004", "Snacks", 140, 168, 14, 6, "pack", "Gupta Traders"),
    ("Surf Excel Matic 2kg", "HHD-001", "Household", 410, 499, 7, 5, "pack", "Clean Home Supplies"),
    ("Vim Dishwash Bar 3-pack", "HHD-002", "Household", 52, 65, 40, 10, "pack", "Clean Home Supplies"),
    ("Harpic Toilet Cleaner 1L", "HHD-003", "Household", 165, 199, 0, 5, "bottle", "Clean Home Supplies"),
    ("Colgate Strong Teeth 200g", "PRC-001", "Personal Care", 92, 115, 26, 10, "tube", "Clean Home Supplies"),
    ("Dove Soap 4-pack", "PRC-002", "Personal Care", 175, 216, 11, 6, "pack", "Clean Home Supplies"),
    ("Head & Shoulders 340ml", "PRC-003", "Personal Care", 310, 375, 5, 5, "bottle", "Clean Home Supplies"),
    ("Kissan Tomato Ketchup 1kg", "CND-001", "Condiments", 118, 145, 19, 6, "bottle", "Gupta Traders"),
    ("MDH Garam Masala 100g", "CND-002", "Condiments", 68, 86, 33, 10, "box", "Sharma Wholesale"),
]

MEDICAL = [
    ("Paracetamol 650mg (15 tabs)", "MED-001", "Pain Relief", 18, 30, 120, 40, "strip", "HealthLine Pharma"),
    ("Crocin Advance (20 tabs)", "MED-002", "Pain Relief", 24, 38, 14, 30, "strip", "HealthLine Pharma"),
    ("Cetirizine 10mg (10 tabs)", "MED-003", "Allergy", 12, 22, 60, 20, "strip", "HealthLine Pharma"),
    ("Azithromycin 500mg (3 tabs)", "MED-004", "Antibiotics", 62, 95, 9, 10, "strip", "MediCore Distributors"),
    ("Amoxicillin 500mg (10 caps)", "MED-005", "Antibiotics", 55, 82, 25, 10, "strip", "MediCore Distributors"),
    ("ORS Electral Powder", "MED-006", "Rehydration", 16, 22, 4, 25, "sachet", "HealthLine Pharma"),
    ("Digene Antacid Gel 200ml", "MED-007", "Digestive", 98, 132, 17, 8, "bottle", "MediCore Distributors"),
    ("Vicks VapoRub 50ml", "MED-008", "Cold & Cough", 112, 145, 21, 8, "jar", "HealthLine Pharma"),
    ("Benadryl Cough Syrup 150ml", "MED-009", "Cold & Cough", 98, 128, 3, 10, "bottle", "HealthLine Pharma"),
    ("Dettol Antiseptic 250ml", "MED-010", "First Aid", 98, 125, 30, 10, "bottle", "Care Surgicals"),
    ("Band-Aid Strips (100)", "MED-011", "First Aid", 120, 160, 12, 6, "box", "Care Surgicals"),
    ("Digital Thermometer", "MED-012", "Devices", 140, 220, 6, 4, "pcs", "Care Surgicals"),
    ("BP Monitor (Omron)", "MED-013", "Devices", 1650, 2199, 2, 2, "pcs", "Care Surgicals"),
    ("N95 Masks (5-pack)", "MED-014", "Protective", 110, 175, 40, 15, "pack", "Care Surgicals"),
    ("Hand Sanitizer 500ml", "MED-015", "Protective", 95, 140, 0, 10, "bottle", "Care Surgicals"),
    ("Vitamin C 500mg (60 tabs)", "MED-016", "Supplements", 165, 240, 18, 8, "bottle", "Wellness Hub"),
    ("Multivitamin (30 caps)", "MED-017", "Supplements", 280, 399, 11, 6, "bottle", "Wellness Hub"),
    ("Volini Pain Spray 100g", "MED-018", "Pain Relief", 175, 230, 8, 6, "can", "HealthLine Pharma"),
]

EXPENSE_PLAN = [
    ("Rent", 15000, "monthly"), ("Salaries", 18000, "monthly"), ("Electricity", 3200, "monthly"),
    ("Internet & Phone", 999, "monthly"), ("Transport", 350, "weekly"), ("Packaging", 600, "weekly"),
    ("Maintenance", 1500, "monthly"),
]


async def seed_business(business_id: str, business_type: str = "grocery", days: int = 182,
                        rng_seed: int = 42) -> None:
    db = get_db()
    rng = random.Random(rng_seed)
    catalog = MEDICAL if business_type == "medical" else GROCERY
    now = utcnow()
    products = []
    for name, sku, cat, pp, sp, qty, mn, unit, sup in catalog:
        products.append({
            "_id": new_id(), "business_id": business_id, "name": name, "sku": sku, "category": cat,
            "purchase_price": float(pp), "selling_price": float(sp), "quantity": qty, "min_stock": mn,
            "unit": unit, "supplier": sup, "supplier_phone": f"+91 98{rng.randint(10000000, 99999999)}",
            "description": None, "image": None, "sample": True, "created_at": now, "updated_at": now,
        })
    await db.products.insert_many(products)

    # popularity weights so some products clearly outsell others
    weights = [rng.uniform(0.3, 3.0) for _ in products]
    txns = []
    for d in range(days, -1, -1):
        day = (now - timedelta(days=d)).replace(hour=9, minute=0, second=0, microsecond=0)
        weekend = day.weekday() >= 5
        n_orders = rng.randint(26, 38) + (8 if weekend else 0)
        for _ in range(n_orders):
            ts = day + timedelta(minutes=rng.randint(0, 12 * 60))
            if ts > now:
                continue
            chosen = rng.choices(products, weights=weights, k=rng.randint(1, 4))
            items, seen = [], set()
            for p in chosen:
                if p["_id"] in seen:
                    continue
                seen.add(p["_id"])
                q = rng.randint(1, 3)
                items.append({"product_id": p["_id"], "name": p["name"], "category": p["category"],
                              "quantity": q, "unit_price": p["selling_price"], "unit_cost": p["purchase_price"]})
            total = round(sum(i["quantity"] * i["unit_price"] for i in items), 2)
            txns.append({"_id": new_id(), "business_id": business_id, "type": "sale", "items": items,
                         "total": total, "payment_method": rng.choices(["upi", "cash", "card", "credit"], [5, 3, 1.5, 0.5])[0],
                         "customer": None, "note": None, "sample": True, "created_at": ts})
    await db.transactions.insert_many(txns)

    expenses = []
    for d in range(days, -1, -1):
        day = (now - timedelta(days=d)).replace(hour=11, minute=0, second=0, microsecond=0)
        for cat, amt, freq in EXPENSE_PLAN:
            due = (freq == "monthly" and day.day == {"Rent": 1, "Salaries": 1, "Electricity": 5,
                                                     "Internet & Phone": 7, "Maintenance": 15}[cat]) or \
                  (freq == "weekly" and day.weekday() == 0)
            if due:
                expenses.append({"_id": new_id(), "business_id": business_id, "category": cat,
                                 "amount": float(round(amt * rng.uniform(0.9, 1.1))),
                                 "note": f"{cat} ({freq})", "date": day, "sample": True, "created_at": day})
    if expenses:
        await db.expenses.insert_many(expenses)
