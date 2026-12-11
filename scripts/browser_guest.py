"""Provide a synthetic guest session to local browser journeys."""


def mock_guest(context):
    token = "local-browser-guest-token"
    signups = []

    def signup(route):
        if route.request.method != "POST":
            return route.fallback()
        signups.append("signup")
        return route.fulfill(json={
            "access_token": token, "token_type": "bearer",
            "refresh_token": "local-browser-refresh", "expires_in": 3600,
            "user": {"id": "00000000-0000-4000-8000-000000000001", "is_anonymous": True},
        })

    context.route("https://placeholder.supabase.co/auth/v1/signup", signup)
    return token, signups
