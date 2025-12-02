"""
BioMistral Model Loader - Complete Implementation
Adapted from ui.py with thread-safe inference and robust error handling
"""
import torch
from transformers import AutoTokenizer, AutoModelForCausalLM, BitsAndBytesConfig
from pathlib import Path
import time
import threading
from typing import Dict
import uuid

class BioMistralModel:
    """Singleton model loader with thread-safe inference"""
    _instance = None
    _lock = threading.Lock()
    
    def __new__(cls, model_path: Path):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance._initialized = False
        return cls._instance
    
    def __init__(self, model_path: Path):
        if self._initialized:
            return
        
        self.model_path = model_path
        self.model = None
        self.tokenizer = None
        self.device = None
        self.start_time = time.time()
        self._initialized = True
        self._load_model()
    
    def _load_model(self):
        """Load the model with CPU/GPU fallback logic from ui.py"""
        print("Loading medical AI model...")
        
        if not self.model_path.exists():
            raise FileNotFoundError(f"Model not found at: {self.model_path}")
        
        # Check if CUDA is available
        has_cuda = torch.cuda.is_available()
        print(f"CUDA available: {has_cuda}")
        
        if has_cuda:
            print(f"GPU: {torch.cuda.get_device_name(0)}")
            print(f"GPU Memory: {torch.cuda.get_device_properties(0).total_memory / 1e9:.1f} GB")
        
        try:
            # Load tokenizer first
            self.tokenizer = AutoTokenizer.from_pretrained(str(self.model_path))
            if self.tokenizer.pad_token is None:
                self.tokenizer.pad_token = self.tokenizer.eos_token
            print("✓ Tokenizer loaded")
            
            if has_cuda:
                # Try GPU with 4-bit quantization
                print("Loading on GPU with 4-bit quantization...")
                bnb_config = BitsAndBytesConfig(
                    load_in_4bit=True,
                    bnb_4bit_compute_dtype=torch.float16,
                    llm_int8_enable_fp32_cpu_offload=True
                )
                
                self.model = AutoModelForCausalLM.from_pretrained(
                    str(self.model_path),
                    quantization_config=bnb_config,
                    device_map="auto",
                    trust_remote_code=True,
                    low_cpu_mem_usage=True,
                    max_memory={0: "10GB", "cpu": "30GB"}
                )
            else:
                # Load on CPU
                print("Loading on CPU (this may be slower)...")
                self.model = AutoModelForCausalLM.from_pretrained(
                    str(self.model_path),
                    device_map="cpu",
                    trust_remote_code=True,
                    low_cpu_mem_usage=True,
                    torch_dtype=torch.float32
                )
            
            self.model.eval()
            self.device = next(self.model.parameters()).device
            print(f"✓ Model loaded successfully on {self.device}!")
            
        except Exception as e:
            print(f"GPU loading failed, trying CPU fallback...")
            print(f"Error was: {e}")
            
            # Fallback to CPU
            try:
                self.model = AutoModelForCausalLM.from_pretrained(
                    str(self.model_path),
                    device_map="cpu",
                    trust_remote_code=True,
                    low_cpu_mem_usage=True,
                    torch_dtype=torch.float32
                )
                self.model.eval()
                self.device = next(self.model.parameters()).device
                print("✓ Model loaded on CPU")
            except Exception as e2:
                print(f"✗ CPU loading also failed: {e2}")
                raise
    
    def warmup(self):
        """Warmup the model with a test inference"""
        print("Warming up model...")
        try:
            result = self.generate("Hello", max_tokens=10)
            if result.get("success"):
                print("✓ Model warmup complete")
            else:
                print("⚠ Model warmup returned error")
        except Exception as e:
            print(f"⚠ Model warmup failed: {e}")
    
    def generate(self, message: str, max_tokens: int = 150, temperature: float = 0.7, top_p: float = 0.9) -> Dict:
        """Generate response with thread-safe inference"""
        if self.model is None or self.tokenizer is None:
            return {
                "success": False,
                "error": {
                    "code": "MODEL_ERROR",
                    "message": "Model not loaded",
                    "details": "Model or tokenizer is None"
                }
            }
        
        if not message.strip():
            return {
                "success": False,
                "error": {
                    "code": "INVALID_INPUT",
                    "message": "Empty message provided",
                    "details": "Message cannot be empty"
                }
            }
        
        # Thread-safe inference
        with self._lock:
            try:
                # Build prompt with chat template (same as ui.py)
                prompt = f"<|user|>\n{message}\n<|assistant|>\n"
                
                # Tokenize
                inputs = self.tokenizer(
                    prompt,
                    return_tensors="pt",
                    truncation=True,
                    max_length=512
                ).to(self.device)
                
                # Generate
                with torch.no_grad():
                    outputs = self.model.generate(
                        **inputs,
                        max_new_tokens=int(max_tokens),
                        temperature=float(temperature),
                        do_sample=True if temperature > 0 else False,
                        top_p=float(top_p),
                        use_cache=True,
                        pad_token_id=self.tokenizer.pad_token_id,
                        eos_token_id=self.tokenizer.eos_token_id
                    )
                
                response_time = time.time() - self.start_time
                
                # Decode response
                response = self.tokenizer.decode(outputs[0], skip_special_tokens=True)
                
                # Extract just the assistant's response
                if "<|assistant|>" in response:
                    response = response.split("<|assistant|>")[-1].strip()
                
                return {
                    "success": True,
                    "response": response,
                    "metadata": {
                        "model": "BioMistral-7B",
                        "tokens_generated": len(outputs[0]) - len(inputs["input_ids"][0]),
                        "inference_time": response_time,
                        "device": str(self.device)
                    }
                }
                
            except Exception as e:
                return {
                    "success": False,
                    "error": {
                        "code": "INFERENCE_ERROR",
                        "message": str(e),
                        "details": "Error during model generation"
                    }
                }
