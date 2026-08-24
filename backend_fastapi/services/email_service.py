import os
import requests
import uuid

BREVO_API_URL = "https://api.brevo.com/v3/smtp/email"


def send_email(to_email: str, subject: str, content: str) -> dict:
    api_key = os.getenv("BREVO_API_KEY")
    sender_email = os.getenv("BREVO_SENDER_EMAIL")

    if not api_key or not sender_email:
        print("\n[DEV MODE] Email not configured. Mocking send.")
        print(f"To: {to_email}")
        print(f"Subject: {subject}")
        print(f"Content:\n{content}\n")
        return {"$id": "mock_email_id"}

    payload = {
        "sender": {
            "name": "Health Assistant Team",
            "email": sender_email
        },
        "to": [{"email": to_email}],
        "subject": subject,
        "htmlContent": f"<pre>{content}</pre>"
    }

    headers = {
        "accept": "application/json",
        "content-type": "application/json",
        "api-key": api_key
    }

    response = requests.post(BREVO_API_URL, json=payload, headers=headers)

    if response.status_code not in (200, 201, 202):
        raise Exception(f"Brevo failed: {response.text}")

    return {"$id": str(uuid.uuid4())}


# ✅ IMPORTANT: expose the name expected by imports
def send_email_via_smtp(to_email: str, subject: str, content: str) -> dict:
    return send_email(to_email, subject, content)
