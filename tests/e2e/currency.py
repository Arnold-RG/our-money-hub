"""Playwright checks: display currency converts every amount, stored values stay put, no overflow."""
import json, re, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:4321"
SHOTS = Path("/workspace/omh-fx-fix-2026-12-05")
LEGACY = Path("/workspace/omh-fx-fix-2026-12-05/qa/legacy-real-shape.json").read_text()
RATES = {"RWF": 362, "USD": 0.24, "EUR": 0.22, "GBP": 0.19}
CURRENCIES = ["PLN", "RWF", "USD", "EUR", "GBP"]
results = []

def ok(name, cond, detail=""):
    results.append((name, bool(cond), detail))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail else ""), flush=True)

def convert(amount, frm, to, rates):
    if frm == to:
        return amount
    f = 1 if frm == "PLN" else rates[frm]
    t = 1 if to == "PLN" else rates[to]
    return (amount / f) * t

def fmt_num(n, cur):
    if cur == "RWF":
        return f"{round(n):,}"
    return f"{n:,.2f}".rstrip("0").rstrip(".") if abs(n - round(n, 2)) < 1e-9 else f"{n:,.2f}"

def nb(s):
    return re.sub(r"[\s\u00a0]+", " ", s or "")

def new_ctx(b, w, h, mobile=True):
    return b.new_context(
        viewport={"width": w, "height": h},
        device_scale_factor=3 if mobile else 1,
        is_mobile=mobile,
        has_touch=mobile,
        user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" if mobile else None,
    )

def stub_fx(page):
    payload = {
        "result": "success",
        "time_last_update_unix": 1796428800,
        "rates": {**RATES, "PLN": 1},
    }
    page.route("https://open.er-api.com/**", lambda r: r.fulfill(content_type="application/json", body=json.dumps(payload)))
    page.route("https://api.frankfurter.dev/**", lambda r: r.fulfill(status=500, body="no"))

def seed(page):
    stub_fx(page)
    page.goto(BASE + "/")
    page.wait_for_selector(".welcome, .hero")
    page.evaluate(
        """({ raw, rates }) => {
          localStorage.clear();
          localStorage.setItem('omh-demo-data-v1', raw);
          localStorage.setItem('omh-prefs-v1', JSON.stringify({cur:'PLN'}));
          localStorage.setItem('omh-fx-v2', JSON.stringify({
            rates, source: 'test', asOf: '2026-12-05T00:00:00Z', fetchedAt: '2026-12-05T00:00:00Z', status: 'cached'
          }));
        }""",
        {"raw": LEGACY, "rates": RATES},
    )
    page.goto("about:blank")

def select_currency(page, cur):
    if page.locator(".page-title").count() and "Settings" not in page.inner_text(".page-title"):
        page.goto(BASE + "/#/settings")
        page.wait_for_selector(".cur-grid")
    page.locator(".cur-grid button", has_text=re.compile(f"^{cur}$")).click()
    page.wait_for_function("cur => document.querySelector('.chip-btn')?.textContent.trim() === cur", arg=cur)

def amounts(page):
    return page.evaluate("""() => ({
      chip: document.querySelector('.chip-btn')?.textContent.trim(),
      hero: document.querySelector('.hero-amount')?.textContent.trim() || '',
      kpis: [...document.querySelectorAll('.kpi .value')].map(e => e.textContent.trim()),
      amts: [...document.querySelectorAll('.row .amt')].map(e => e.textContent.trim()),
      body: document.body.innerText
    })""")

def stray_pln(page):
    return page.evaluate("""() => {
      const skip = (el) => el && el.closest('.cur-grid, .fx-table, .sheet');
      const out = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        if (/PLN/.test(n.textContent) && !skip(n.parentElement)) out.push(n.textContent.trim());
      }
      return out.slice(0, 12);
    }""")

def overflow(page):
    return page.evaluate("""() => {
      const W = document.documentElement.clientWidth;
      const bad = [];
      for (const el of document.querySelectorAll('body *')) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const cs = getComputedStyle(el);
        if (cs.position === 'fixed' && el.closest('.bottom-nav')) continue;
        if (el.closest('.filter-row, .sub-tabs')) continue;
        if (r.right > W + 1 || r.left < -1) bad.push((el.className && el.className.baseVal === undefined ? el.className : el.tagName) + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
      }
      return { scrollW: document.documentElement.scrollWidth, W, bad: bad.slice(0, 8) };
    }""")

def clipped_text(page):
    return page.evaluate("""() => [...document.querySelectorAll('.kpi .value, .hero-amount, .stat .v, .alloc .v, .row .amt')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim()).slice(0,8)""")

def stored_paycheck(page):
    return page.evaluate("""() => {
      const b = JSON.parse(localStorage.getItem('omh-v2'));
      const e = b.entries.find(x => x.label === 'Paycheck');
      const r = b.recurring.find(x => x.label === 'Paycheck') || b.recurring[0];
      return { display: b.settings.displayCurrency, entry: e && { amount: e.amount, currency: e.currency, date: e.date }, rule: r && { amount: r.amount, currency: r.currency, day: r.day } };
    }""")

def expect_amount(text, cur, pln_value, label):
    shown = convert(pln_value, "PLN", cur, RATES)
    if cur == "RWF":
        needle = f"{round(shown):,}"
    else:
        # allow either 1,598.40 or 1,598
        needle = f"{shown:,.2f}"
        if needle.endswith("00"):
            alt = f"{int(round(shown)):,}"
        else:
            alt = needle
        needle = alt if cur != "PLN" and abs(shown - round(shown)) < 0.005 else needle
        if cur == "PLN" and abs(shown - round(shown)) < 0.005:
            needle = f"{int(round(shown)):,}"
    ok(f"{label} shows {cur} {needle}", needle in nb(text).replace(" ", ""), f"got: {nb(text)[:120]}")

def shot(page, name, full=False):
    SHOTS.mkdir(parents=True, exist_ok=True)
    page.add_style_tag(content=".toasts{display:none!important}")
    page.wait_for_timeout(200)
    page.add_style_tag(content='.toasts{display:none!important}') or page.screenshot(path=str(SHOTS / f"{name}.png"), full_page=full)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--force-color-profile=srgb"])
    errors = []
    ctx = new_ctx(b, 390, 844)
    page = ctx.new_page()
    page.clock.set_fixed_time("2026-12-05T17:45:00")
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    seed(page)
    page.goto(BASE + "/#/")
    page.wait_for_selector(".hero")

    # PLN baseline
    hero_pln = nb(page.inner_text(".hero-amount"))
    ok("start in PLN", page.inner_text(".chip-btn").strip() == "PLN", page.inner_text(".chip-btn"))
    ok("overview hero is in PLN", "PLN" in hero_pln, hero_pln)
    coming = page.locator("text=Payday").locator("xpath=ancestor::li").inner_text()
    ok("coming-up paycheck in PLN before switch", "6,660" in coming and "PLN" in coming, nb(coming))

    # Settings: switch to RWF
    page.goto(BASE + "/#/settings")
    page.wait_for_selector(".cur-grid")
    before = stored_paycheck(page)
    page.locator(".cur-grid button", has_text=re.compile(r"^RWF$")).click()
    page.wait_for_function("() => document.querySelector('.chip-btn')?.textContent.trim() === 'RWF'")
    after = stored_paycheck(page)
    ok("header chip is RWF after Settings pick", page.inner_text(".chip-btn").strip() == "RWF")
    ok("setting persisted as RWF", after["display"] == "RWF", json.dumps(after))
    ok("stored paycheck still 6660 PLN", after["entry"]["amount"] == 6660 and after["entry"]["currency"] == "PLN" and after["rule"]["amount"] == 6660 and after["rule"]["currency"] == "PLN", json.dumps(after))
    pay_row = page.locator("button.row", has_text="Paycheck").first
    pay_txt = nb(pay_row.inner_text())
    ok("settings paycheck converted to RWF", "RWF" in pay_txt and "2,410,920" in pay_txt and "PLN" not in pay_txt, pay_txt)
    sub = pay_row.locator(".sub").inner_text()
    ok("subtitle shows day 10 fully", "day 10" in sub, sub)
    clipped_sub = page.evaluate("""() => {
      const e = [...document.querySelectorAll('button.row .sub')].find(x => /Paycheck|day /.test(x.previousElementSibling?.textContent || '') || /day 10/.test(x.textContent));
      if (!e) return 'missing';
      const cs = getComputedStyle(e);
      const cut = cs.whiteSpace === 'nowrap' && e.scrollWidth > e.clientWidth + 1;
      return cut ? e.textContent : '';
    }""")
    ok("subtitle is not ellipsized mid-number", clipped_sub in ("", None), repr(clipped_sub))
    page.evaluate("""() => document.querySelectorAll('.toast').forEach(e => e.remove())""")
    page.wait_for_timeout(200)
    shot(page, "settings-rwf-iphone-390-screen")
    page.add_style_tag(content='.toasts{display:none!important}') or page.screenshot(path=str(SHOTS / "settings-rwf-iphone-390-full.png"), full_page=True)

    # Overview in RWF
    page.goto(BASE + "/#/")
    page.wait_for_selector(".hero")
    body = nb(page.inner_text("body"))
    hero = nb(page.inner_text(".hero-amount"))
    ok("overview hero in RWF", "RWF" in hero and "PLN" not in hero, hero)
    # leftover 204 PLN * 362 = 73,848
    ok("overview leftover converted", "73,848" in hero.replace(" ", "") or "73,848" in hero, hero)
    kpis = " ".join(page.locator(".kpi .value").all_inner_texts())
    ok("overview income KPI is 2,410,920", "2,410,920" in kpis.replace(" ", ""), kpis)
    coming = page.locator("text=Payday").locator("xpath=ancestor::li").inner_text()
    ok("coming-up paycheck in RWF", "2,410,920" in coming and "PLN" not in coming, nb(coming))
    stray = stray_pln(page)
    ok("overview has no leftover PLN amounts", stray == [], json.dumps(stray))
    shot(page, "overview-rwf-iphone-390-screen")
    page.add_style_tag(content='.toasts{display:none!important}') or page.screenshot(path=str(SHOTS / "overview-rwf-iphone-390-full.png"), full_page=True)

    # Money list
    page.goto(BASE + "/#/transactions")
    page.wait_for_selector(".row .amt")
    money_txt = nb(page.inner_text("body"))
    ok("money list paycheck in RWF", "2,410,920" in money_txt, money_txt[:200])
    stray = stray_pln(page)
    ok("money list has no leftover PLN amounts", stray == [], json.dumps(stray))
    shot(page, "money-rwf-iphone-390-screen")
    page.add_style_tag(content='.toasts{display:none!important}') or page.screenshot(path=str(SHOTS / "money-rwf-iphone-390-full.png"), full_page=True)

    # Advisor
    page.goto(BASE + "/#/advisor")
    page.wait_for_selector(".score, .card")
    adv = nb(page.inner_text("body"))
    ok("advisor uses RWF amounts", "RWF" in adv and "2,410,920" in adv, adv[:240])
    stray = stray_pln(page)
    ok("advisor has no leftover PLN amounts", stray == [], json.dumps(stray))
    shot(page, "advisor-rwf-iphone-390-screen")
    page.add_style_tag(content='.toasts{display:none!important}') or page.screenshot(path=str(SHOTS / "advisor-rwf-iphone-390-full.png"), full_page=True)

    # Open paycheck edit sheet: original currency + converted hint, no stored mutation
    page.goto(BASE + "/#/transactions")
    page.wait_for_selector(".row")
    page.locator("button.row", has_text="Paycheck").first.click()
    page.wait_for_selector(".sheet, .form, .amount-field")
    sheet = nb(page.locator(".sheet, dialog, .form").first.inner_text())
    amt_val = page.locator(".amount-field input").input_value()
    sheet_cur = page.locator(".amount-field select").input_value()
    ok("edit sheet keeps amount in PLN", (amt_val.replace(",", "") == "6660" and sheet_cur == "PLN"), f"value={amt_val} currency={sheet_cur}")
    ok("edit sheet shows RWF hint", "2,410,920" in sheet and "RWF" in sheet, sheet[:240])
    page.locator("button", has_text=re.compile(r"Close|Cancel|×|^$")).first.click() if False else page.keyboard.press("Escape")
    page.wait_for_timeout(200)
    st = stored_paycheck(page)
    ok("editing did not mutate stored paycheck", st["entry"]["amount"] == 6660 and st["entry"]["currency"] == "PLN")

    # Cycle PLN → RWF → USD → EUR → GBP → PLN via the header chip / settings
    prev_hero = None
    for cur in ["RWF", "USD", "EUR", "GBP", "PLN"]:
        page.goto(BASE + "/#/settings")
        page.wait_for_selector(".cur-grid")
        page.locator(".cur-grid button", has_text=re.compile(f"^{cur}$")).click()
        page.wait_for_function("cur => document.querySelector('.chip-btn')?.textContent.trim() === cur", arg=cur)
        ok(f"chip and picker agree on {cur}", page.inner_text(".chip-btn").strip() == cur and page.locator(f".cur-grid button[aria-pressed='true']").inner_text().strip() == cur)
        page.goto(BASE + "/#/")
        page.wait_for_selector(".hero-amount")
        hero = nb(page.inner_text(".hero-amount"))
        inc = " ".join(page.locator(".kpi .value").all_inner_texts())
        body = nb(page.inner_text("main, .main, body"))
        shown = convert(6660, "PLN", cur, RATES)
        needle = f"{round(shown):,}" if cur == "RWF" else (f"{int(round(shown)):,}" if abs(shown - round(shown)) < 0.005 else f"{shown:,.2f}")
        ok(f"overview income in {cur} is {needle}", needle in inc.replace("\u00a0"," ") or needle in inc, inc)
        if cur != "PLN":
            ok(f"overview in {cur} does not say PLN", stray_pln(page) == [], json.dumps(stray_pln(page)))
            symbols = {"USD": "US$", "EUR": "€", "GBP": "£", "RWF": "RWF"}
            ok(f"overview in {cur} names {cur} or bare number", symbols.get(cur, cur) in hero or needle in hero, hero)
        else:
            ok("back to PLN, hero says PLN", "PLN" in hero, hero)
        if prev_hero is not None:
            ok(f"hero changed when switching to {cur}", hero != prev_hero, f"{prev_hero} -> {hero}")
        prev_hero = hero
        st = stored_paycheck(page)
        ok(f"stored values unchanged after {cur}", st["entry"]["amount"] == 6660 and st["entry"]["currency"] == "PLN" and st["display"] == cur, json.dumps(st))

    # Overflow at 360 / 390 / 412 in RWF (long numbers)
    ctx.close()
    for w in (360, 390, 412):
        ctx = new_ctx(b, w, 800)
        page = ctx.new_page()
        page.clock.set_fixed_time("2026-12-05T17:45:00")
        seed(page)
        page.goto(BASE + "/#/settings")
        page.wait_for_selector(".cur-grid")
        page.locator(".cur-grid button", has_text=re.compile(r"^RWF$")).click()
        page.wait_for_function("() => document.querySelector('.chip-btn')?.textContent.trim() === 'RWF'")
        for route, name in [("#/", "overview"), ("#/transactions", "money"), ("#/settings", "settings"), ("#/advisor", "advisor")]:
            page.goto(BASE + "/" + route)
            page.evaluate("""() => document.querySelectorAll('.toast').forEach(e => e.remove())""")
            page.wait_for_timeout(300)
            o = overflow(page)
            c = clipped_text(page)
            ok(f"no overflow {w}px {name}", o["scrollW"] <= o["W"] + 1 and not o["bad"], json.dumps(o))
            ok(f"no clipped numbers {w}px {name}", not c, json.dumps(c))
            if w in (360, 390):
                shot(page, f"{name}-rwf-{'iphone-390' if w==390 else 'android-360'}-screen")
                if w == 360:
                    page.add_style_tag(content='.toasts{display:none!important}') or page.screenshot(path=str(SHOTS / f"{name}-rwf-android-360-full.png"), full_page=True)
        ctx.close()

    ok("no page errors", errors == [], json.dumps(errors[:4]))
    failed = [r for r in results if not r[1]]
    print(f"\n{len(results)-len(failed)}/{len(results)} checks passed")
    if failed:
        sys.exit(1)
