from playwright.sync_api import sync_playwright, expect
B = "http://localhost:8888"
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={"width": 1100, "height": 900}, locale="he-IL")
    pg = ctx.new_page()
    pg.on("console", lambda m: m.type == "error" and errors.append(m.text))
    step = lambda s: print("✓", s)

    pg.goto(B); expect(pg.get_by_role("heading", name="TECH INTERVIEW COACH")).to_be_visible()
    pg.screenshot(path="/tmp/1-landing.png", full_page=True); step("landing")

    pg.goto(B + "/interview/new"); expect(pg).to_have_url(B + "/login"); step("protected route → /login when signed out")

    pg.goto(B + "/register")
    pg.get_by_role("button", name="יצירת חשבון").click()
    expect(pg.get_by_text("נא להזין שם")).to_be_visible(); step("client-side validation messages")
    pg.get_by_label("שם").fill("נועה כהן"); pg.get_by_label("דוא״ל").fill("noa@example.com"); pg.get_by_label("סיסמה").fill("Secret123")
    pg.get_by_role("button", name="יצירת חשבון").click()
    expect(pg).to_have_url(B + "/profile"); expect(pg.get_by_text("החשבון נוצר!")).to_be_visible(); step("T-01 register → profile")

    cookies = ctx.cookies(); c = [x for x in cookies if x["name"] == "tic_session"][0]
    assert c["httpOnly"] and c["sameSite"] == "Lax", c
    assert pg.evaluate("document.cookie").find("tic_session") == -1; step("cookie is HttpOnly (invisible to JS)")

    pg.goto(B + "/interview/new"); expect(pg).to_have_url(B + "/profile")
    expect(pg.get_by_text("כדי להתחיל ראיון צריך להשלים")).to_be_visible(); step("T-03 incomplete profile → redirected to /profile")

    pg.get_by_role("button", name="שמירה").click()
    expect(pg.get_by_text("נא לבחור תפקיד יעד")).to_be_visible(); step("profile required-field errors")
    pg.get_by_label("תפקיד יעד *").fill("Backend Developer")
    pg.get_by_text("0–2 שנים").click()
    pg.get_by_role("button", name="OOP", exact=True).click(); pg.get_by_role("button", name="מבני נתונים").click()
    pg.get_by_label("הוספת נושא משלכם").fill("Docker"); pg.get_by_role("button", name="הוספה").click()
    pg.get_by_role("button", name="שמירה").click()
    expect(pg.get_by_text("✓ נשמר")).to_be_visible()
    pg.screenshot(path="/tmp/2-profile.png", full_page=True); step("profile saved")

    pg.reload(); expect(pg.get_by_label("תפקיד יעד *")).to_have_value("Backend Developer")
    expect(pg.get_by_role("button", name="Docker")).to_have_attribute("aria-pressed", "true"); step("profile persists after reload")

    pg.get_by_role("link", name="המשך להגדרת ראיון").click(); expect(pg).to_have_url(B + "/interview/new")
    pg.screenshot(path="/tmp/3-setup.png", full_page=True); step("complete profile → interview setup")

    pg.get_by_role("button", name="התנתקות").click(); expect(pg).to_have_url(B + "/")
    pg.goto(B + "/profile"); expect(pg).to_have_url(B + "/login"); step("logout ends the session")

    pg.get_by_label("דוא״ל").fill("NOA@example.com"); pg.get_by_label("סיסמה").fill("wrong1234")
    pg.get_by_role("button", name="התחברות", exact=True).click()
    expect(pg.get_by_role("alert").filter(has_text="דוא״ל או סיסמה שגויים")).to_be_visible()
    pg.screenshot(path="/tmp/4-login-error.png", full_page=True); step("wrong password → clear error")

    pg.get_by_label("סיסמה").fill("Secret123"); pg.get_by_role("button", name="התחברות", exact=True).click()
    expect(pg).to_have_url(B + "/profile")  # 'from' was /profile
    expect(pg.get_by_label("תפקיד יעד *")).to_have_value("Backend Developer"); step("re-login → profile values kept (PRD §9)")

    pg.goto(B + "/register"); expect(pg).to_have_url(B + "/interview/new"); step("signed-in user cannot open /register")

    pg2 = ctx.browser.new_context().new_page(); pg2.goto(B + "/register")
    pg2.get_by_label("שם").fill("x"); pg2.get_by_label("דוא״ל").fill("noa@example.com"); pg2.get_by_label("סיסמה").fill("Secret123")
    pg2.get_by_role("button", name="יצירת חשבון").click()
    expect(pg2.get_by_text("כבר קיים חשבון עם כתובת הדוא״ל הזו")).to_be_visible(); step("T-02 duplicate email shown on the field")
    b.close()
print("console errors:", [e for e in errors if "401" not in e] or "none")
