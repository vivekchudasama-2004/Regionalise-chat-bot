"""
Configuration settings for Flask backend
"""
import os
from pathlib import Path
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

class Config:
    """Base configuration"""
    
    # Flask settings
    FLASK_ENV = os.getenv('FLASK_ENV', 'development')
    FLASK_HOST = os.getenv('FLASK_HOST', '0.0.0.0')
    FLASK_PORT = int(os.getenv('FLASK_PORT', 5000))
    DEBUG = FLASK_ENV == 'development'
    
    # Model settings
    MODEL_PATH = Path(os.getenv('MODEL_PATH', '../model_4bit'))
    MAX_TOKENS_DEFAULT = int(os.getenv('MAX_TOKENS_DEFAULT', 150))
    TEMPERATURE_DEFAULT = float(os.getenv('TEMPERATURE_DEFAULT', 0.7))
    TOP_P_DEFAULT = float(os.getenv('TOP_P_DEFAULT', 0.9))
    
    # Firebase settings
    FIREBASE_SERVICE_ACCOUNT_KEY = os.getenv('FIREBASE_SERVICE_ACCOUNT_KEY')
    FIREBASE_STORAGE_BUCKET = os.getenv('FIREBASE_STORAGE_BUCKET')
    
    # CORS settings
    CORS_ORIGINS = os.getenv('CORS_ORIGINS', 'http://localhost:3000').split(',')
    
    # GPU settings
    CUDA_VISIBLE_DEVICES = os.getenv('CUDA_VISIBLE_DEVICES', '0')
    
    @staticmethod
    def validate():
        """Validate required configuration"""
        if not Config.MODEL_PATH.exists():
            raise ValueError(f"Model path does not exist: {Config.MODEL_PATH}")
        return True
