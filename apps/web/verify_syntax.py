
try:
    prefix = f"""
    Example: `print({{{{"message": "test"}})`
    """
    print("SUCCESS: Syntax is valid")
    print(f"OUTPUT: {prefix}")
except Exception as e:
    print(f"ERROR: {e}")
