# Backend API for Health Chatbot

Flask backend API serving the BioMistral-7B model to the Next.js frontend.

## Setup Instructions

### 1. Install Dependencies

```bash
cd backend
pip install -r requirements.txt
```

### 2. Configure Environment Variables

Create a `.env` file in the `backend` directory:

```bash
cp .env.example .env
```

Edit `.env` and set your configuration:

```env
# Flask Configuration
FLASK_ENV=development
FLASK_PORT=5000
FLASK_HOST=0.0.0.0

# Model Configuration
MODEL_PATH=C:\Users\Vivek\PycharmProjects\Health-Assistance\model_4bit
MAX_TOKENS_DEFAULT=150
TEMPERATURE_DEFAULT=0.7
TOP_P_DEFAULT=0.9

# CORS (for Next.js frontend)
CORS_ORIGINS=http://localhost:3000

# GPU Configuration
CUDA_VISIBLE_DEVICES=0
```

### 3. Fix Model Loader (if needed)

If `model_loader.py` is truncated, run the fix script:

```bash
python fix_model_loader.py
```

### 4. Run the Server

```bash
python app.py
```

The server will start on `http://localhost:5000`

## API Endpoints

### Health Check

**GET** `/api/health`

Check API and model status.

**Response:**
```json
{
  "status": "healthy",
  "model": {
    "loaded": true,
    "name": "BioMistral-7B-4bit",
    "device": {"type": "cuda", "name": "NVIDIA GeForce RTX 3060"}
  },
  "uptime_seconds": 3600
}
```

### Chat Message

**POST** `/api/chat/message`

Generate AI response for user message.

**Request:**
```json
{
  "message": "What are the symptoms of diabetes?",
  "sessionId": "session_123",
  "userId": "user_abc",
  "maxTokens": 150,
  "temperature": 0.7,
  "topP": 0.9
}
```

**Response:**
```json
{
  "success": true,
  "response": "Diabetes symptoms include...",
  "sessionId": "session_123",
  "userId": "user_abc",
  "messageId": "msg_456",
  "metadata": {
    "model": "BioMistral-7B-4bit",
    "tokensGenerated": 87,
    "inferenceTime": 2.3
  }
}
```

## Project Structure

```
backend/
├── app.py                  # Main Flask application
├── config.py               # Configuration settings
├── requirements.txt        # Python dependencies
├── .env.example           # Environment variables template
├── fix_model_loader.py    # Script to fix model_loader.py truncation
├── models/
│   ├── __init__.py
│   └── model_loader.py    # Model loading and inference
├── routes/
│   ├── __init__.py
│   ├── chat.py           # Chat endpoints
│   └── health.py         # Health check endpoints
├── services/             # Business logic (future)
└── utils/                # Utilities (future)
```

## Testing

### Test Health Endpoint

```bash
curl http://localhost:5000/api/health
```

### Test Chat Endpoint

```bash
curl -X POST http://localhost:5000/api/chat/message \
  -H "Content-Type: application/json" \
  -d "{\"message\": \"What is diabetes?\", \"sessionId\": \"test\", \"userId\": \"test\"}"
```

## Development

- **Model Loading**: Model is loaded once on startup and kept in memory
- **Thread Safety**: Inference is thread-safe using locks
- **CORS**: Enabled for Next.js frontend (localhost:3000)
- **Error Handling**: Consistent error response format

## Deployment

For production deployment:

1. Set `FLASK_ENV=production` in `.env`
2. Use a production WSGI server like Gunicorn:
   ```bash
   gunicorn -w 4 -b 0.0.0.0:5000 app:app
   ```
3. Configure CORS for your production domain
4. Set up reverse proxy (Nginx) if needed

## Troubleshooting

### Model Not Loading

- Check that `MODEL_PATH` in `.env` points to the correct `model_4bit` directory
- Ensure you have enough GPU/CPU memory
- Check console output for specific error messages

### CORS Errors

- Verify `CORS_ORIGINS` in `.env` includes your frontend URL
- Check that frontend is making requests to the correct backend URL

### Port Already in Use

- Change `FLASK_PORT` in `.env` to a different port
- Or kill the process using port 5000:
  ```bash
  # Windows
  netstat -ano | findstr :5000
  taskkill /PID <PID> /F
  ```
