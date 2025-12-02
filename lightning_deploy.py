        with self._lock:
            try:
                prompt = f"<|user|>\n{message}\n<|assistant|>\n"
                inputs = self.tokenizer(prompt, return_tensors="pt", truncation=True, max_length=512).to(self.device)
                
                streamer = TextIteratorStreamer(self.tokenizer, skip_prompt=True, skip_special_tokens=True)
                
                generation_kwargs = dict(
                    inputs,
                    streamer=streamer,
                    max_new_tokens=int(max_tokens),
                    temperature=float(temperature),
                    do_sample=True if temperature > 0 else False,
                    top_p=float(top_p),
                    use_cache=True,
                    pad_token_id=self.tokenizer.pad_token_id,
                    eos_token_id=self.tokenizer.eos_token_id
                )

                thread = Thread(target=self.model.generate, kwargs=generation_kwargs)
                thread.start()

                for new_text in streamer:
                    if "<|assistant|>" in new_text:
                        continue
                    yield new_text

            except Exception as e:
                yield f"Error: {str(e)}"

# ... (Flask App Setup)

@app.route('/api/chat/stream', methods=['POST'])
def chat_stream():
    global model_instance
    if not model_instance:
        return jsonify({"success": False, "error": "Model initializing..."}), 503
        
    data = request.json
    message = data.get('message', '')
    
    # Dynamic Token Logic (Same as before)
    message_lower = message.lower()
    max_tokens = 1024 # Default
    
    if any(t in message_lower for t in ["short", "brief", "summary"]):
        max_tokens = 150
    elif any(t in message_lower for t in ["detail", "explain", "list"]) or len(message) > 100:
        max_tokens = 2048

    def generate():
        for token in model_instance.generate_stream(message, max_tokens=max_tokens):
            yield token

    return Response(stream_with_context(generate()), mimetype='text/plain')


# ==========================================
# CONFIGURATION
# ==========================================
# Path provided by user
MODEL_PATH = "/teamspace/studios/this_studio/model_4bit"

# Replace with your NGROK AUTHTOKEN
# Get it from: https://dashboard.ngrok.com/get-started/your-authtoken
NGROK_AUTH_TOKEN = "36EjWcZo8NTBeYtSA0D4LZdkba3_5GvCdtBhmixcz3JeKtWUm" 

# ==========================================
# MODEL LOADER CLASS
# ==========================================
class BioMistralModel:
    """Singleton model loader with thread-safe inference"""
    _instance = None
    _lock = threading.Lock()
    
    def __new__(cls, model_path):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance._initialized = False
        return cls._instance
    
    def __init__(self, model_path):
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
        print(f"Loading medical AI model from {self.model_path}...")
        
        if not os.path.exists(self.model_path):
            raise FileNotFoundError(f"Model not found at: {self.model_path}")

        has_cuda = torch.cuda.is_available()
        print(f"CUDA available: {has_cuda}")
        
        try:
            self.tokenizer = AutoTokenizer.from_pretrained(str(self.model_path))
            if self.tokenizer.pad_token is None:
                self.tokenizer.pad_token = self.tokenizer.eos_token
            print("✓ Tokenizer loaded")
            
            if has_cuda:
                print("Loading on GPU with 4-bit quantization...")
                bnb_config = BitsAndBytesConfig(
# ==========================================
# MAIN EXECUTION
# ==========================================
if __name__ == "__main__":
    print("="*50)
    print("STARTING LIGHTNING AI DEPLOYMENT")
    print("="*50)

    # 1. Install Dependencies (if running in a fresh studio)
    # You should run this in the terminal:
    # pip install flask flask-cors pyngrok torch transformers accelerate bitsandbytes
    
    # 2. Setup Ngrok
    if NGROK_AUTH_TOKEN == "YOUR_NGROK_AUTH_TOKEN_HERE":
        print("⚠️ ERROR: Please edit this file and set your NGROK_AUTH_TOKEN!")
        exit(1)
    
    ngrok.set_auth_token(NGROK_AUTH_TOKEN)
    
    # 3. Initialize Model
    try:
        model_instance = BioMistralModel(MODEL_PATH)
    except Exception as e:
        print(f"Failed to load model: {e}")
        exit(1)

    # 4. Start Tunnel
    public_url = ngrok.connect(5000).public_url
    print("\n" + "="*50)
    print(f"🚀 PUBLIC API URL: {public_url}")
    print("Copy this URL to your frontend .env.local file as NEXT_PUBLIC_API_URL")
    print("="*50 + "\n")
    
    # 5. Run Server
    app.run(host='0.0.0.0', port=5000)
