import ai_service


def test_configured_gemini_key_is_not_reported_as_verified(monkeypatch):
    monkeypatch.setattr(ai_service, "GEMINI_API_KEY", "configured")
    monkeypatch.setattr(ai_service, "_gemini_status", "unverified")

    assert ai_service.gemini_status() == "unverified"

    monkeypatch.setattr(ai_service, "_gemini_status", "unavailable")
    assert ai_service.gemini_status() == "unavailable"


def test_placeholder_gemini_key_uses_local_fallback(monkeypatch):
    monkeypatch.setattr(ai_service, "GEMINI_API_KEY", "your_gemini_api_key_here")
    monkeypatch.setattr(ai_service, "_gemini_model", None)
    monkeypatch.setattr(ai_service, "_gemini_status", "unverified")

    assert ai_service.gemini_configured() is False
    assert ai_service.gemini_status() == "not_configured"
    assert ai_service._call_gemini("test prompt") is None
    assert ai_service.gemini_status() == "not_configured"
