import fileinput
import sys
import os

env_file = '.env.local'
updated = False

# Read all lines first
try:
    with open(env_file, 'r') as f:
        lines = f.readlines()
except FileNotFoundError:
    print(f"{env_file} not found")
    sys.exit(1)

new_lines = []
api_url_found = False

for line in lines:
    if line.strip().startswith('NEXT_PUBLIC_API_URL='):
        new_lines.append('NEXT_PUBLIC_API_URL=http://127.0.0.1:8001/api\n')
        api_url_found = True
    else:
        new_lines.append(line)

if not api_url_found:
    new_lines.append('\nNEXT_PUBLIC_API_URL=http://127.0.0.1:8001/api\n')

with open(env_file, 'w') as f:
    f.writelines(new_lines)

print("Updated NEXT_PUBLIC_API_URL in .env.local")
