"""
Health check routes
"""
from flask import Blueprint, jsonify, current_app
import torch
import time

health_bp = Blueprint('health', __name__)

@health_bp.route('/health', methods=['GET'])
def health_check():
    """Basic health check endpoint"""
    model = getattr(current_app, 'model', None)
    
    if model is None:
        return jsonify({
            "status": "unhealthy",
            "error": "Model not loaded"
        }), 503
    
    # Calculate uptime
    uptime = time.time() - model.start_time
    
    # Get device info
    device_name = str(model.device)
    if torch.cuda.is_available() and 'cuda' in device_name:
        gpu_name = torch.cuda.get_device_name(0)
        memory_allocated = torch.cuda.memory_allocated(0) / 1e9
        memory_reserved = torch.cuda.memory_reserved(0) / 1e9
        device_info = {
            "type": "cuda",
            "name": gpu_name,
            "memory_allocated_gb": round(memory_allocated, 2),
            "memory_reserved_gb": round(memory_reserved, 2)
        }
    else:
        device_info = {
            "type": "cpu",
            "name": "CPU"
        }
    
    return jsonify({
        "status": "healthy",
        "model": {
            "loaded": True,
            "name": "BioMistral-7B-4bit",
            "device": device_info
        },
        "uptime_seconds": round(uptime, 2)
    }), 200

@health_bp.route('/health/model', methods=['GET'])
def model_info():
    """Detailed model information"""
    model = getattr(current_app, 'model', None)
    
    if model is None:
        return jsonify({
            "success": False,
            "error": "Model not loaded"
        }), 503
    
    return jsonify({
        "success": True,
        "model": {
            "name": "BioMistral-7B",
            "quantization": "4-bit",
            "path": str(model.model_path),
            "device": str(model.device),
            "loaded_at": time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(model.start_time))
        }
    }), 200
