from tests.conftest import auth_headers


def register(client, email="owner@example.com", password="strongpass1", name="Patil General Store"):
    return client.post("/api/auth/register", json={
        "email": email, "password": password, "owner_name": "Owner", "business_name": name,
        "business_type": "grocery", "currency": "INR"})


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_register_login_me(client):
    r = register(client)
    assert r.status_code == 201
    tok = r.json()["access_token"]
    assert "password_hash" not in str(r.json())
    assert register(client).status_code == 409  # duplicate email
    bad = client.post("/api/auth/login", json={"email": "owner@example.com", "password": "wrongpass"})
    assert bad.status_code == 401
    ok = client.post("/api/auth/login", json={"email": "OWNER@example.com", "password": "strongpass1"})
    assert ok.status_code == 200
    me = client.get("/api/auth/me", headers=auth_headers(ok.json()["access_token"]))
    assert me.json()["business"]["name"] == "Patil General Store"
    assert client.get("/api/auth/me", headers=auth_headers(tok)).status_code == 200


def test_validation_and_auth_required(client):
    assert client.post("/api/auth/register", json={"email": "bad", "password": "x"}).status_code == 422
    assert client.get("/api/products").status_code == 401
    assert client.get("/api/products", headers=auth_headers("garbage")).status_code == 401


def test_demo_dashboard(client, h):
    s = client.get("/api/dashboard/summary", headers=h).json()
    assert s["is_sample_data"] is True
    assert s["total_products"] == 25
    assert s["monthly_revenue"] > 0
    assert s["low_stock_count"] > 0
    assert len(s["recent_transactions"]) == 8
    a = client.get("/api/dashboard/analytics", headers=h).json()
    assert len(a["daily_revenue"]) == 30
    assert len(a["monthly"]) == 6
    assert a["category_sales"]


def test_product_crud_and_filters(client, h):
    body = {"name": "Test Ghee 1L", "sku": "GHE-001", "category": "Dairy", "purchase_price": 500,
            "selling_price": 600, "quantity": 2, "min_stock": 5}
    r = client.post("/api/products", json=body, headers=h)
    assert r.status_code == 201
    p = r.json()
    assert p["stock_status"] == "low_stock"
    assert p["margin_pct"] == 16.7
    assert client.post("/api/products", json=body, headers=h).status_code == 409
    upd = client.put(f"/api/products/{p['id']}", json={"quantity": 50}, headers=h).json()
    assert upd["stock_status"] == "in_stock"
    lst = client.get("/api/products?q=ghee", headers=h).json()
    assert lst["count"] == 1
    low = client.get("/api/products?status=out_of_stock", headers=h).json()
    assert all(i["quantity"] == 0 for i in low["items"])
    assert client.delete(f"/api/products/{p['id']}", headers=h).status_code == 200
    assert client.get(f"/api/products/{p['id']}", headers=h).status_code == 404
    bad = dict(body, sku="X1", selling_price=-1)
    assert client.post("/api/products", json=bad, headers=h).status_code == 422


def test_sale_updates_stock(client, h):
    prods = client.get("/api/products?q=SLT-001", headers=h).json()["items"]
    p = prods[0]
    r = client.post("/api/transactions", json={"type": "sale", "items": [{"product_id": p["id"], "quantity": 3}]}, headers=h)
    assert r.status_code == 201
    assert r.json()["total"] == 3 * p["selling_price"]
    after = client.get(f"/api/products/{p['id']}", headers=h).json()
    assert after["quantity"] == p["quantity"] - 3
    too_many = client.post("/api/transactions", json={"items": [{"product_id": p["id"], "quantity": 100000}]}, headers=h)
    assert too_many.status_code == 400


def test_expenses(client, h):
    r = client.post("/api/expenses", json={"category": "Repairs", "amount": 1234}, headers=h)
    assert r.status_code == 201
    lst = client.get("/api/expenses", headers=h).json()
    assert lst["summary"]["by_category"]["Repairs"] == 1234


def test_tenant_isolation(client, h):
    other = register(client, email="other@example.com", name="Other Shop").json()
    oh = auth_headers(other["access_token"])
    assert client.get("/api/products", headers=oh).json()["count"] == 0
    mine = client.get("/api/products", headers=h).json()["items"][0]
    assert client.get(f"/api/products/{mine['id']}", headers=oh).status_code == 404
    assert client.put(f"/api/products/{mine['id']}", json={"quantity": 1}, headers=oh).status_code == 404
    assert client.delete(f"/api/products/{mine['id']}", headers=oh).status_code == 404
    sale = client.post("/api/transactions", json={"items": [{"product_id": mine["id"], "quantity": 1}]}, headers=oh)
    assert sale.status_code == 404
    assert client.get("/api/dashboard/summary", headers=oh).json()["total_sales"] == 0


def test_rate_limit(client, monkeypatch):
    from app.core.config import get_settings
    monkeypatch.setattr(get_settings(), "rate_limit_per_minute", 3)
    codes = [client.get("/api/products").status_code for _ in range(5)]
    assert 429 in codes
