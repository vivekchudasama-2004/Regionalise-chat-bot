try:
    with open('.env.local', 'r') as f:
        print(f.read())
except Exception as e:
    print(f"Error: {e}")
