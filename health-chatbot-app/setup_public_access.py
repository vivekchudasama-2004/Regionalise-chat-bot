import os

def update_env():
    print("--- Configure Remote Access (ngrok) ---")
    print("Please enter your backend ngrok URL (e.g., https://abc-123.ngrok-free.app)")
    print("If you want to reset to localhost, just press Enter.")
    
    ngrok_url = input("ngrok URL: ").strip()
    
    # Strip trailing slash if present
    if ngrok_url.endswith('/'):
        ngrok_url = ngrok_url[:-1]
        
    env_file = '.env.local'
    
    # Default to localhost if empty
    if not ngrok_url:
        print("Resetting to Localhost...")
        new_api_url = "http://127.0.0.1:8001/api"
    else:
        # Ensure URL starts with http
        if not ngrok_url.startswith('http'):
            ngrok_url = 'https://' + ngrok_url
        new_api_url = f"{ngrok_url}/api"

    print(f"Updating NEXT_PUBLIC_API_URL to: {new_api_url}")

    try:
        # Read existing file
        lines = []
        if os.path.exists(env_file):
            with open(env_file, 'r') as f:
                lines = f.readlines()

        new_lines = []
        param_found = False

        # Filter out duplicates and update key
        seen_keys = set()
        
        for line in lines:
            if line.strip().startswith('#') or not '=' in line:
                 new_lines.append(line)
                 continue
                 
            key = line.split('=')[0].strip()
            
            # Skip if we already processed this key (removes duplicates)
            if key in seen_keys:
                continue
                
            if key == 'NEXT_PUBLIC_API_URL':
                new_lines.append(f"NEXT_PUBLIC_API_URL={new_api_url}\n")
                param_found = True
                seen_keys.add(key)
            else:
                new_lines.append(line)
                seen_keys.add(key)

        if not param_found:
            new_lines.append(f"\nNEXT_PUBLIC_API_URL={new_api_url}\n")

        with open(env_file, 'w') as f:
            f.writelines(new_lines)

        print("✅ Success! .env.local updated.")
        print("⚠️  IMPORTANT: You must RESTART the frontend terminal (Ctrl+C, then npm run dev) for changes to take effect.")

    except Exception as e:
        print(f"Error updating file: {e}")

if __name__ == "__main__":
    update_env()
