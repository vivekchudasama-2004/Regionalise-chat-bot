import os
from langchain_community.document_loaders import PyPDFLoader

DATA_DIR = "data"

def check_text():
    files = [f for f in os.listdir(DATA_DIR) if f.endswith(".pdf")]
    print(f"Checking {len(files)} PDFs for 'Gujarat'...")
    
    found_count = 0
    for filename in files:
        path = os.path.join(DATA_DIR, filename)
        try:
            loader = PyPDFLoader(path)
            pages = loader.load()
            full_text = "\n".join([p.page_content for p in pages])
            
            if "Valsad" in full_text: # Case sensitive matching for now
                print(f"[MATCH] Found 'Valsad' in {filename}")
                # Print context
                idx = full_text.find("Valsad")
                print(f"Context: ...{full_text[idx-50:idx+50].replace(chr(10), ' ')}...")
                found_count += 1
            else:
                 # Try lowercase just in case
                if "valsad" in full_text.lower():
                     print(f"[MATCH-LOWER] Found 'valsad' in {filename}")
                     found_count += 1
        except Exception as e:
            print(f"Error reading {filename}: {e}")

    print(f"Total files with 'Gujarat': {found_count}")

if __name__ == "__main__":
    check_text()
