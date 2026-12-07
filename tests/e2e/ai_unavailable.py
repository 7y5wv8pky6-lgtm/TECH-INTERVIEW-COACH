import re, json
from playwright.sync_api import sync_playwright, expect
B = "http://localhost:8888"
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={"width":1000,"height":800}).new_page(); pg.set_default_timeout(10000)
    pg.goto(B + "/login"); pg.get_by_label("דוא״ל").fill("noa@example.com"); pg.get_by_label("סיסמה").fill("Secret123")
    pg.get_by_role("button", name="התחברות", exact=True).click(); pg.wait_for_url("**/interview/new")
    pg.get_by_role("button", name="התחלת ראיון").click(); expect(pg.locator("#q-text")).to_be_visible()
    state = {"n": 0}
    def flaky(route):
        state["n"] += 1
        if state["n"] == 1:
            route.fulfill(status=503, content_type="application/json",
              body=json.dumps({"error": {"code": "AI_UNAVAILABLE", "message": "שירות ה-AI אינו זמין כרגע. כל מה שכבר נשמר נשאר שמור, ואפשר לנסות שוב בעוד רגע."}}))
        else: route.continue_()
    pg.route("**/api/interviews/*/next", flaky)
    pg.locator("#answer").fill("תשובה ארוכה מספיק כדי לעבור לשאלה הבאה בלי שאלת המשך, כי היא כוללת הסבר מלא, דוגמה מעשית, שיקולי trade-off ועוד פרטים חשובים רבים, כולל השוואה לגישות חלופיות, מגבלות ביצועים בקנה מידה גדול ומתי לא כדאי להשתמש בפתרון הזה.")
    pg.get_by_role("button", name="שליחה").click()
    expect(pg.get_by_text("שירות ה-AI אינו זמין כרגע")).to_be_visible(); print("✓ AI unavailable → clear message, no crash")
    pg.screenshot(path="/tmp/s4-4-ai-down.png")
    pg.get_by_role("button", name="ניסיון חוזר").click()
    expect(pg.get_by_text("שאלה 2 מתוך")).to_be_visible(); print("✓ retry → interview continues")
    b.close()
