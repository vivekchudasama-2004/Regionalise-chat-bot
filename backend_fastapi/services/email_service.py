import os
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import uuid

# SMTP Configuration
SMTP_HOST = "smtp.gmail.com"
SMTP_PORT = 465  # 465 for SSL

def send_email_via_smtp(to_email: str, subject: str, content: str) -> dict:
    """
    Send an email using smtplib with SMTP_SSL.
    
    Args:
        to_email: Recipient email address
        subject: Email subject
        content: Email body content
    
    Returns:
        dict: Success response with message details ({'$id': '...'})
    
    Raises:
        Exception: If email sending fails
    """
    smtp_user = os.getenv("SMTP_USER")
    smtp_password = os.getenv("SMTP_PASSWORD")

    if not smtp_user or not smtp_password:
        print(f"\\n[DEV MODE] SMTP not configured. Mocking email send.")
        print(f"To: {to_email}")
        print(f"Subject: {subject}")
        print(f"Content:\\n{content}\\n")
        print("---------------------------------------------------")
        return {"$id": "mock_email_id_dev_mode"}
    
    # Create message
    message = MIMEMultipart("alternative")
    message["Subject"] = subject
    message["From"] = f"Health Assistant Team <{smtp_user}>"
    message["To"] = to_email
    
    # Add plain text content
    text_part = MIMEText(content, "plain", "utf-8")
    message.attach(text_part)
    
    try:
        # Use SMTP_SSL for port 465 (SSL/TLS)
        with smtplib.SMTP_SSL(SMTP_HOST, SMTP_PORT) as server:
            server.login(smtp_user, smtp_password)
            server.send_message(message)
        
        # Generate a pseudo message ID for consistency
        message_id = str(uuid.uuid4())
        
        return {"$id": message_id}
    
    except smtplib.SMTPAuthenticationError as e:
        raise Exception(f"SMTP Authentication failed: {str(e)}")
    except smtplib.SMTPException as e:
        raise Exception(f"SMTP error occurred: {str(e)}")
    except Exception as e:
        raise Exception(f"Failed to send email: {str(e)}")
