"""
Chat routes
"""
from flask import Blueprint, request, jsonify, current_app
from config import Config
import uuid

chat_bp = Blueprint('chat', __name__)

@chat_bp.route('/chat/message', methods=['POST'])
def chat_message():
    """Generate AI response for user message"""
    model = getattr(current_app, 'model', None)
    
    if model is None:
        return jsonify({
            "success": False,
            "error": {
                "code": "MODEL_ERROR",
                "message": "Model not loaded",
                "details": "Server is initializing or model failed to load"
            }
        }), 503
    
    # Get request data
    data = request.get_json()
    
    if not data:
        return jsonify({
            "success": False,
            "error": {
                "code": "INVALID_REQUEST",
                "message": "No JSON data provided",
                "details": "Request body must be valid JSON"
            }
        }), 400
    
    # Extract parameters
    message = data.get('message', '').strip()
    session_id = data.get('sessionId', str(uuid.uuid4()))
    user_id = data.get('userId', 'anonymous')
    max_tokens = data.get('maxTokens', Config.MAX_TOKENS_DEFAULT)
    temperature = data.get('temperature', Config.TEMPERATURE_DEFAULT)
    top_p = data.get('topP', Config.TOP_P_DEFAULT)
    
    # Validate message
    if not message:
        return jsonify({
            "success": False,
            "error": {
                "code": "INVALID_INPUT",
                "message": "Message cannot be empty",
                "details": "Please provide a valid message"
            }
        }), 400
    
    # Generate response
    try:
        result = model.generate(
            message=message,
            max_tokens=int(max_tokens),
            temperature=float(temperature),
            top_p=float(top_p)
        )
        
        if not result.get('success'):
            return jsonify(result), 500
        
        # Add session info
        result['sessionId'] = session_id
        result['userId'] = user_id
        result['messageId'] = str(uuid.uuid4())
        
        return jsonify(result), 200
        
    except Exception as e:
        return jsonify({
            "success": False,
            "error": {
                "code": "GENERATION_ERROR",
                "message": "Failed to generate response",
                "details": str(e)
            }
        }), 500
