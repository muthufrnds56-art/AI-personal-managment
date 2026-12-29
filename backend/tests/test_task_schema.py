from routes.tasks import TaskUpdate


def test_task_update_accepts_partial_payloads():
    payload = TaskUpdate.model_validate({"completed": True})

    assert payload.model_dump(exclude_none=True) == {"completed": True}
