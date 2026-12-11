"""Exercise the editable request card against a simulated guest and preview API."""

from playwright.sync_api import expect


def check_preview(browser, origin, make_page):
    question = "Which measurements help identify a nearby planet?"
    fixture_host = "https://placeholder.supabase.co"
    preview_path = "/functions/v1/research-api/v1/runs/preview"
    token = "local-preview-test-token"
    context = browser.new_context(service_workers="block", reduced_motion="reduce")
    failures = []
    attempts = []
    guest_requests = []
    page = make_page(context, origin, failures)

    def signup(route):
        if route.request.method != "POST":
            return route.fallback()
        guest_requests.append("signup")
        return route.fulfill(json={
            "access_token": token, "token_type": "bearer",
            "refresh_token": "local-preview-test-refresh", "expires_in": 3600,
            "user": {"id": "00000000-0000-4000-8000-000000000001", "is_anonymous": True},
        })

    def preview(route):
        request = route.request
        if request.method != "POST":
            return route.fallback()
        if request.headers.get("authorization") != f"Bearer {token}":
            failures.append("Preview did not use the simulated guest credential")
            return route.abort()
        body = request.post_data_json
        attempts.append(body)
        if len(attempts) == 1:
            return route.fulfill(status=422, json={"error": {
                "code": "invalid_request", "message": "Fixture could not validate this draft.",
                "retryable": False,
            }})
        normalized = {
            **body, "context": body.get("context"),
            "budget": {**body["budget"], "max_duration_seconds": 600, "max_searches": 24},
        }
        return route.fulfill(json={"mode": "preview", "request": normalized})

    context.route(fixture_host + "/auth/v1/signup", signup)
    context.route(fixture_host + preview_path, preview)
    try:
        page.goto(origin)
        page.get_by_label("What are you curious about?").fill(question)
        page.get_by_role("button", name="I already have a precise question").first.click()
        editor = page.get_by_role("textbox", name="Question", exact=True)
        expect(editor).to_have_value(question)
        card = page.get_by_role("region", name="Request preview")
        card.get_by_role("button", name="Preview request").click()
        expect(card.get_by_role("alert")).to_have_text("Fixture could not validate this draft.")
        expect(editor).to_have_value(question)
        card.get_by_role("button", name="Retry preview").click()
        expect(card.get_by_text(question, exact=True)).to_be_visible()
        expect(card.get_by_text("Rabbithole confirmed these settings.", exact=False)).to_be_visible()
        assert guest_requests == ["signup"], "Expected one simulated guest signup"
        assert len(attempts) == 2 and attempts[0] == attempts[1], "Retry changed the submitted draft"
        assert attempts[1]["question"] == question
    finally:
        context.close()
        if failures:
            raise AssertionError("\n".join(failures))
    print("PASS manual request: draft preserved after 422, two previews, one simulated guest")
