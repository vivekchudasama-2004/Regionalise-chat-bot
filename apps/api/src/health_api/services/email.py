"""Outbound email for OTP + notifications.

Primary path: Brevo SMTP relay (smtp-relay.brevo.com:587, STARTTLS) via
``send_email_via_smtp`` — the name both controllers import. Credentials come
from SMTP_HOST / SMTP_PORT / SMTP_USERNAME / SMTP_PASSWORD (+ SMTP_FROM).

Fallback chain when SMTP is not configured:
  1. Brevo HTTP API (``send_email``) when BREVO_API_KEY is set.
  2. Dev-mode mock (stdout) so local dev never crashes on missing creds.
"""

import os
import smtplib
import uuid
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

import requests

BREVO_API_URL = "https://api.brevo.com/v3/smtp/email"
BREVO_RELAY_HOST = "smtp-relay.brevo.com"
BREVO_RELAY_PORT = 587
SMTP_TIMEOUT_SECONDS = 10


def _smtp_config() -> dict | None:
    """Read Brevo relay credentials; None when SMTP is not configured."""
    username = os.getenv("SMTP_USERNAME") or os.getenv("SMTP_USER")
    password = os.getenv("SMTP_PASSWORD")
    if not username or not password:
        return None
    return {
        "host": os.getenv("SMTP_HOST", BREVO_RELAY_HOST),
        "port": int(os.getenv("SMTP_PORT", str(BREVO_RELAY_PORT))),
        "username": username,
        "password": password,
        "sender": os.getenv("SMTP_FROM", username),
    }


def send_email(to_email: str, subject: str, content: str) -> dict:
    """Brevo HTTP API path (fallback when SMTP is not configured)."""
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


def send_email_via_smtp(to_email: str, subject: str, content: str) -> dict:
    """Send via Brevo SMTP relay; fall back to HTTP API, then dev mock."""
    cfg = _smtp_config()
    if cfg is None:
        return send_email(to_email, subject, content)

    message = MIMEMultipart("alternative")
    message["From"] = f"Health Assistant Team <{cfg['sender']}>"
    message["To"] = to_email
    message["Subject"] = subject
    message.attach(MIMEText(f"<pre>{content}</pre>", "html", "utf-8"))

    try:
        with smtplib.SMTP(cfg["host"], cfg["port"], timeout=SMTP_TIMEOUT_SECONDS) as server:
            server.starttls()
            server.login(cfg["username"], cfg["password"])
            server.sendmail(cfg["sender"], [to_email], message.as_string())
    except Exception as exc:
        # Relay outages must not kill background OTP tasks: fall back to the
        # HTTP API (or dev mock), preserving the old non-crashing behaviour.
        print(f"[EMAIL] SMTP relay failed ({exc}); trying Brevo HTTP API.")
        return send_email(to_email, subject, content)

    return {"$id": str(uuid.uuid4())}
