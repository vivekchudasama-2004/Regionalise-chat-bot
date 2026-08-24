import os

file_path = '.env.local'
new_url = 'https://unrefrigerated-zula-apelike.ngrok-free.dev'
new_api_url = f'{new_url}/api'

try:
    with open(file_path, 'r') as f:
        lines = f.readlines()

    new_lines = []
    lightning_found = False
    api_found = False

    for line in lines:
        if line.startswith('NEXT_PUBLIC_LIGHTNING_API_URL='):
            new_lines.append(f'NEXT_PUBLIC_LIGHTNING_API_URL={new_url}\n')
            lightning_found = True
        elif line.startswith('NEXT_PUBLIC_API_URL='):
            new_lines.append(f'NEXT_PUBLIC_API_URL={new_api_url}\n')
            api_found = True
        else:
            new_lines.append(line)
    
    if not lightning_found:
        new_lines.append(f'NEXT_PUBLIC_LIGHTNING_API_URL={new_url}\n')
    if not api_found:
        new_lines.append(f'NEXT_PUBLIC_API_URL={new_api_url}\n')

    with open(file_path, 'w') as f:
        f.writelines(new_lines)

    print("Successfully updated .env.local")

except Exception as e:
    print(f"Error updating env: {e}")
