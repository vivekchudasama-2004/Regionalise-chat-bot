from fastapi import APIRouter, UploadFile, File, HTTPException
from services.rag_service import ingest_document
from services.data_service import save_csv
import shutil
import os
from typing import List

router = APIRouter()

UPLOAD_DIR = "backend_fastapi/data"

@router.post("/upload")
async def upload_document(file: UploadFile = File(...)):
    """
    Upload a document (PDF, TXT, CSV).
    - PDF/TXT: Ingested into Vector Store.
    - CSV: Saved for Data Analysis.
    """
    file_extension = file.filename.split(".")[-1].lower()
    
    if file_extension not in ["pdf", "txt", "csv"]:
        raise HTTPException(status_code=400, detail="Unsupported file type. Use PDF, TXT, or CSV.")

    if not os.path.exists(UPLOAD_DIR):
        os.makedirs(UPLOAD_DIR)

    file_path = os.path.join(UPLOAD_DIR, file.filename)
    
    # Save file locally
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    try:
        if file_extension == "csv":
            # Just save CSV for the agent to use later
            return {"message": f"CSV {file.filename} uploaded successfully for analysis.", "type": "csv", "path": file_path}
        
        else:
            # Ingest PDF/TXT into Vector Store
            num_chunks = await ingest_document(file_path)
            return {"message": f"Document {file.filename} ingested successfully.", "chunks": num_chunks, "type": "text"}
            
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error processing file: {str(e)}")

@router.get("/files")
async def list_files():
    """List all uploaded files."""
    if not os.path.exists(UPLOAD_DIR):
        return []
    
    files = []
    for filename in os.listdir(UPLOAD_DIR):
        file_path = os.path.join(UPLOAD_DIR, filename)
        if os.path.isfile(file_path):
            stats = os.stat(file_path)
            files.append({
                "name": filename,
                "size": stats.st_size,
                "type": filename.split(".")[-1].lower()
            })
    return files
