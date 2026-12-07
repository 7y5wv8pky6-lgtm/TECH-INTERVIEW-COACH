import re
from playwright.sync_api import sync_playwright, expect
B = "http://localhost:8888"
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={"width": 1100, "height": 950})
    pg = ctx.new_page(); pg.set_default_timeout(10000)
    pg.on("console", lambda m: m.type == "error" and errors.append(m.text))
    step = lambda s: print("✓", s)

    pg.goto(B); expect(pg.locator("html")).to_have_attribute("dir", "rtl")
    pg.get_by_role("button", name="Switch to English").click()
    expect(pg.locator("html")).to_have_attribute("dir", "ltr"); expect(pg.locator("html")).to_have_attribute("lang", "en")
    expect(pg.get_by_role("link", name="Sign up free")).to_be_visible(); step("toggle → English, dir=ltr")
    pg.screenshot(path="/tmp/s5-1-landing-en.png", full_page=True)

    pg.reload(); expect(pg.locator("html")).to_have_attribute("dir", "ltr"); step("language choice persists after reload")

    pg.goto(B + "/register"); pg.get_by_role("button", name="Create account").click()
    expect(pg.get_by_text("Please enter your name")).to_be_visible(); step("client validation in English")
    pg.get_by_label("Name").fill("Dana"); pg.get_by_label("Email").fill("dana@example.com"); pg.get_by_label("Password").fill("Secret123")
    pg.get_by_role("button", name="Create account").click(); expect(pg).to_have_url(B + "/profile")
    expect(pg.get_by_text("Account created!")).to_be_visible()

    pg.get_by_label("Target role *").fill("Frontend Developer"); pg.get_by_text("3–5").click()
    pg.locator("label", has_text="English").click()
    pg.get_by_role("button", name="React", exact=True).click(); pg.get_by_role("button", name="Data structures").click()
    pg.get_by_role("button", name="Save").click(); expect(pg.get_by_text("✓ Saved")).to_be_visible(); step("profile in English (English topics)")
    pg.screenshot(path="/tmp/s5-2-profile-en.png", full_page=True)

    def interview(answers):
        pg.goto(B + "/interview/new"); pg.get_by_text("10 minutes").click()
        pg.get_by_role("button", name="Start interview").click()
        expect(pg.locator("#q-text")).to_be_visible()
        for a in answers:
            pg.locator("#answer").fill(a); pg.get_by_role("button", name="Send").click()
            pg.wait_for_timeout(300); expect(pg.locator("#answer")).to_be_visible()
        pg.get_by_role("button", name="End interview").click(); pg.get_by_role("button", name="Yes, end it").click()
        expect(pg).to_have_url(re.compile(r"/report$"), timeout=15000)
        expect(pg.get_by_role("heading", name="Feedback report")).to_be_visible()

    interview(["short"])
    expect(pg.get_by_text("Sample report generated")).to_be_visible(); step("interview + report in English (AI language = profile)")
    pg.screenshot(path="/tmp/s5-3-report-en.png", full_page=True)
    interview(["A Hash Map stores key-value pairs and gives average O(1) lookup thanks to hashing; collisions degrade it, and ordering is not guaranteed, which matters when iteration order is important for the caller."])
    interview(["React re-renders a component when its state or props change, then reconciles the virtual DOM with the real DOM, applying only the minimal set of changes; keys help it match list items between renders efficiently."])

    pg.get_by_role("link", name="History").first.click(); expect(pg).to_have_url(B + "/history")
    expect(pg.get_by_role("heading", name="Interview history")).to_be_visible()
    expect(pg.get_by_text("Completed interviews")).to_be_visible()
    expect(pg.get_by_role("heading", name="Scores over time")).to_be_visible()
    expect(pg.locator(".history__item")).to_have_count(3); step("history: 3 interviews, metrics, trend chart")
    pg.locator(".trend rect").nth(1).hover(); expect(pg.locator(".trend__tip")).to_be_visible(); step("chart hover tooltip")
    pg.screenshot(path="/tmp/s5-4-history-en.png", full_page=True)

    pg.locator(".history__item").first.get_by_role("button", name="Delete").click()
    pg.get_by_role("button", name="Yes, delete").click()
    expect(pg.get_by_text("Interview deleted.")).to_be_visible(); expect(pg.locator(".history__item")).to_have_count(2); step("delete interview from history (T-09)")
    pg.reload(); expect(pg.locator(".history__item")).to_have_count(2); step("deletion persisted")
    pg.locator(".history__item").first.get_by_role("link", name="View report").click()
    expect(pg.get_by_role("heading", name="Feedback report")).to_be_visible(); step("open past report from history")

    # server messages in English
    pg.get_by_role("button", name="Sign out").click(); expect(pg).to_have_url(B + "/"); expect(pg.get_by_role("link", name="Sign up free")).to_be_visible()
    pg.goto(B + "/login"); pg.get_by_label("Email").fill("dana@example.com"); pg.get_by_label("Password").fill("wrong999")
    pg.get_by_role("button", name="Sign in", exact=True).click()
    expect(pg.get_by_role("alert").filter(has_text="Incorrect email or password")).to_be_visible(); step("API error message arrives in English")

    # switch back to Hebrew
    pg.get_by_role("button", name="החלפה לעברית").click()
    expect(pg.locator("html")).to_have_attribute("dir", "rtl"); expect(pg.get_by_role("heading", name="התחברות")).to_be_visible(); step("switch back → Hebrew, dir=rtl")
    pg.get_by_label("דוא״ל").fill("dana@example.com"); pg.get_by_label("סיסמה").fill("Secret123")
    pg.get_by_role("button", name="התחברות", exact=True).click(); pg.wait_for_url("**/interview/new")
    pg.goto(B + "/history"); expect(pg.get_by_role("heading", name="היסטוריית ראיונות")).to_be_visible()
    pg.screenshot(path="/tmp/s5-5-history-he.png", full_page=True); step("history in Hebrew")

    # delete account
    pg.goto(B + "/profile"); pg.get_by_role("button", name="מחיקת החשבון…").click()
    pg.get_by_label("לאישור, הזינו את הסיסמה").fill("bad"); pg.get_by_role("button", name="מחיקה לצמיתות").click()
    expect(pg.get_by_text("הסיסמה שגויה")).to_be_visible(); step("account deletion rejects wrong password")
    pg.get_by_label("לאישור, הזינו את הסיסמה").fill("Secret123"); pg.get_by_role("button", name="מחיקה לצמיתות").click()
    expect(pg).to_have_url(B + "/login"); expect(pg.get_by_text("החשבון וכל הנתונים נמחקו.")).to_be_visible()
    pg.goto(B + "/history"); expect(pg).to_have_url(B + "/login"); step("FR-09 account deleted → signed out")
    b.close()
print("console errors:", [e for e in errors if "status of 4" not in e] or "none")
