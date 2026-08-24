# Knowledge Base

Curated source documents that feed the RAG pipeline. **This folder is the
upstream library — it is not read by the API at runtime.**

## Layout

```
knowledge-base/
├── raw/
│   ├── government/   # IDSP/TB weekly notifications, MoHFW FAQs, guidelines
│   ├── medical/      # clinical reference material
│   └── disease/      # disease-specific documents
└── processed/        # (optional) pre-chunked text + metadata exports
```

## Flow into the API

1. Drop PDFs/TXTs into the appropriate `raw/` subfolder.
2. Copy them into the API's runtime data dir (or symlink):
   - Windows: `Copy-Item knowledge-base\raw\government\*.pdf apps\api\data\`
3. Rebuild the index:
   ```
   cd apps/api
   python reingest_documents.py            # add --clear to rebuild from scratch
   ```
4. The ChromaDB index lives in `apps/api/chroma_db/` (runtime state, gitignored).

Large binaries are intentionally not committed to git.
