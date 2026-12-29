from ml_service import model_status, predict_completion_risk


def test_model_is_trained_and_describes_its_demo_data():
    status = model_status()

    assert status["available"] is True
    assert status["model"] == "Random Forest"
    assert status["training_samples"] >= 1000
    assert "synthetic" in status["training_data"]
    assert {"priority", "days_until_due", "completion_rate"} <= set(status["features"])


def test_prediction_has_valid_risk_and_probability():
    prediction = predict_completion_risk(
        {
            "title": "Submit overdue report",
            "description": "Complete the report and send it to the manager.",
            "priority": "high",
            "category": "work",
            "due_date": "2020-01-01",
        },
        {"completion_rate": 40, "pending_tasks": 12},
    )

    assert prediction["risk"] in {"low", "medium", "high"}
    assert 0 <= prediction["probability"] <= 100
    assert prediction["model"] == "Random Forest"
    assert prediction["source"] == "random_forest"
