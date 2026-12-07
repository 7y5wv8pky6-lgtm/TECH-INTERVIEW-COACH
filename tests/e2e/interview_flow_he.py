import re
from playwright.sync_api import sync_playwright, expect
B = "http://localhost:8888"
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={"width": 1100, "height": 950}, locale="he-IL")
    pg = ctx.new_page(); pg.set_default_timeout(10000)
    pg.on("console", lambda m: m.type == "error" and errors.append(m.text))
    step = lambda s: print("✓", s)

    # register + profile
    pg.goto(B + "/register")
    pg.get_by_label("שם").fill("נועה"); pg.get_by_label("דוא״ל").fill("noa@example.com"); pg.get_by_label("סיסמה").fill("Secret123")
    pg.get_by_role("button", name="יצירת חשבון").click(); expect(pg).to_have_url(B + "/profile")
    pg.get_by_label("תפקיד יעד *").fill("Backend Developer"); pg.get_by_text("0–2").click()
    pg.get_by_role("button", name="OOP", exact=True).click(); pg.get_by_role("button", name="מבני נתונים").click()
    pg.get_by_role("button", name="שמירה").click(); expect(pg.get_by_text("✓ נשמר")).to_be_visible()
    pg.get_by_role("link", name="המשך להגדרת ראיון").click()

    # setup
    expect(pg.get_by_role("heading", name="הגדרת ראיון")).to_be_visible()
    pg.get_by_text("10 דקות").click(); pg.get_by_text("קל", exact=True).click()
    pg.screenshot(path="/tmp/s4-1-setup.png", full_page=True)
    pg.get_by_role("button", name="התחלת ראיון").click()
    expect(pg).to_have_url(re.compile(r"/interview/[0-9a-f-]{36}$"))
    expect(pg.locator("#q-text")).to_contain_text("OOP"); step("start → question 1 on topic OOP")
    expect(pg.get_by_text("שאלה 1 מתוך 4")).to_be_visible(); step("progress shows 1 of 4 (10 minutes)")

    # T-04 client
    pg.get_by_role("button", name="שליחה").click()
    expect(pg.get_by_text("נא לכתוב תשובה או לדלג על השאלה")).to_be_visible(); step("T-04 empty answer blocked in UI")

    # draft survives reload
    pg.locator("#answer").fill("טיוטה שלא תאבד")
    expect(pg.get_by_text("טיוטה נשמרה במכשיר")).to_be_visible()
    pg.reload(); expect(pg.locator("#answer")).to_have_value("טיוטה שלא תאבד"); step("draft survives page reload")

    # network drop on submit → draft kept, resend works
    pg.route("**/api/interviews/*/answer", lambda r: r.abort())
    pg.locator("#answer").fill("לא יודע")
    pg.get_by_role("button", name="שליחה").click()
    expect(pg.get_by_text("אין חיבור לשרת")).to_be_visible()
    expect(pg.locator("#answer")).to_have_value("לא יודע"); step("network drop → message, draft kept")
    pg.unroute("**/api/interviews/*/answer")
    pg.get_by_role("button", name="שליחה מחדש").click()

    # short answer → clarification (mock: <15 chars)
    expect(pg.get_by_text("בקשת הבהרה")).to_be_visible(); step("unclear answer → respectful clarification")
    pg.locator("#answer").fill("ירושה היא is-a, הרכבה היא has-a ולכן הרכבה גמישה יותר")
    pg.get_by_role("button", name="שליחה").click()
    expect(pg.locator("#q-text")).to_contain_text("מבני נתונים"); step("after clarification → next main question (topic rotates)")
    expect(pg.get_by_text("שאלה 2 מתוך 4")).to_be_visible()

    # medium answer on first turn → follow-up (mock: 15..160 chars)
    pg.locator("#answer").fill("Hash Map שומר זוגות מפתח-ערך עם גישה ממוצעת של O(1)")
    pg.get_by_role("button", name="שליחה").click()
    expect(pg.get_by_text("שאלת המשך")).to_be_visible(); step("relevant answer → follow-up question")
    pg.screenshot(path="/tmp/s4-2-room.png", full_page=True)
    pg.locator("#answer").fill("היתרון הוא מהירות; החיסרון הוא צריכת זיכרון ואין סדר בין המפתחות, ובמקרה הגרוע O(n) בהתנגשויות.")
    pg.get_by_role("button", name="שליחה").click()
    expect(pg.get_by_text("שאלה 3 מתוך 4")).to_be_visible()

    # skip
    pg.get_by_role("button", name="דילוג").click()
    expect(pg.get_by_text("שאלה 4 מתוך 4")).to_be_visible(); step("skip → next question")

    # finish with confirm
    pg.get_by_role("button", name="סיום הראיון").click()
    pg.get_by_role("button", name="כן, לסיים").click()
    expect(pg).to_have_url(re.compile(r"/report$"), timeout=15000)
    expect(pg.get_by_role("heading", name="דוח משוב")).to_be_visible()
    expect(pg.get_by_role("img", name=re.compile("ציון כולל"))).to_be_visible()
    for h in ["נקודות חוזק", "פערים לשיפור", "המלצות לתרגול", "פירוט לפי שאלה"]:
        expect(pg.get_by_role("heading", name=h)).to_be_visible()
    step("T-10 finish → report with score, dimensions, strengths, gaps, recommendations")
    pg.locator("details").first.click()
    pg.screenshot(path="/tmp/s4-3-report.png", full_page=True)
    expect(pg.get_by_text("דילגתם")).to_be_visible(); step("per-question breakdown incl. skipped")

    # report persists; another user can't open it
    url = pg.url; pg.reload(); expect(pg.get_by_role("heading", name="דוח משוב")).to_be_visible()
    pg2 = b.new_context().new_page(); pg2.goto(B + "/register")
    pg2.get_by_label("שם").fill("x"); pg2.get_by_label("דוא״ל").fill("other@example.com"); pg2.get_by_label("סיסמה").fill("Secret123")
    pg2.get_by_role("button", name="יצירת חשבון").click(); expect(pg2).to_have_url(B + "/profile")
    pg2.goto(url); expect(pg2.get_by_text("הראיון לא נמצא")).to_be_visible(); step("T-08 another user cannot open the report")
    b.close()
print("console errors:", [e for e in errors if "status of 4" not in e and "ERR_FAILED" not in e] or "none")
