"""Run against a running local server or a public deployment."""

import os
from pathlib import Path

from playwright.sync_api import sync_playwright

url = os.getenv("BASE_URL", "http://127.0.0.1:8011")
pages = [
    "Overview",
    "Conversations",
    "Failure Analysis",
    "Prompt Lab",
    "Experiments",
    "Playground",
    "Security and Audit",
    "Architecture and Methodology",
]
with sync_playwright() as w:
    kwargs = {"args": ["--disable-dev-shm-usage"]}
    if os.getenv("CHROME"):
        kwargs["executable_path"] = os.environ["CHROME"]
    if os.getenv("TEST_PROXY"):
        kwargs["proxy"] = {"server": os.environ["TEST_PROXY"]}
    browser = w.chromium.launch(**kwargs)
    page = browser.new_page(
        ignore_https_errors=bool(os.getenv("TEST_PROXY")),
        viewport={"width": 1440, "height": 980},
    )
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

    def click(text):
        page.get_by_role("button", name=text, exact=True).click(timeout=8000)

    def verify(text):
        page.get_by_text(text, exact=True).first.wait_for(timeout=12000)

    def role(name):
        page.get_by_label("Demo role").select_option(name)
        page.wait_for_function(
            "(name)=>document.querySelector('header select').value===name",
            arg=name,
            timeout=10000,
        )

    assert page.goto(url, timeout=100000).status == 200
    verify("ShopEase support agent")
    print("home OK", flush=True)
    for width in [1440, 768, 375]:
        page.set_viewport_size({"width": width, "height": 980})
        for i, name in enumerate(pages):
            if width < 1050:
                click("Menu")
            click(name)
            page.get_by_role("heading", name=name, exact=True).wait_for()
            page.wait_for_timeout(1950 if width == 1440 or i == 0 else 350)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), (
                width,
                name,
            )
            if not os.getenv("TEST_PROXY") and (width == 1440 or i == 0):
                Path("docs/screenshots").mkdir(parents=True, exist_ok=True)
                page.screenshot(
                    path=f"docs/screenshots/{name.lower().replace(' ', '-')}-{width}.jpg",
                    quality=83,
                )
            if width != 1440:
                continue
            if i == 1:
                click("SE-1001")
                verify("Policy evidence")
                click("Replay conversation")
                click("Reveal reply")
                click("Show evaluation")
                page.keyboard.press("Escape")
            if i == 3:
                role("admin")
                promote = page.get_by_role(
                    "button", name="Approve and promote", exact=True
                )
                promote.wait_for()
                if page.get_by_text("Gate blocked", exact=False).count():
                    assert promote.is_disabled()
                    click("Reject")
                else:
                    click("Approve and promote")
                    verify("Promoted v2")
                    click("Roll back to v1")
                verify("Rejected v2")
            if i == 5:
                role("analyst")
                click("Run analysis")
                verify("Evaluation report")
                assert "7 days" in page.locator("body").inner_text()
            if i == 6:
                click("Preview masking")
                page.wait_for_function(
                    "document.querySelector('textarea[readonly]').value.includes('[EMAIL]')"
                )
                verify("Analysis completed")
                role("viewer")
            if i == 7:
                click("Toggle theme")
                page.keyboard.press("Control+k")
                page.get_by_placeholder("Search pages").fill("over")
                page.keyboard.press("Escape")
                click("Toggle theme")
        print(width, "all pages OK", flush=True)
    print("Console errors:", errors, flush=True)
    assert not errors
    browser.close()
