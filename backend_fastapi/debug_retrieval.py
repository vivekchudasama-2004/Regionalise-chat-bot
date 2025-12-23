from services.rag_service import get_vectorstore
import os

def debug_retrieval():
    print("Initializing Vector Store...")
    try:
        vs = get_vectorstore()
        print(f"Vector Store initialized. Collection count: {vs._collection.count()}")
    except Exception as e:
        print(f"Error initializing vector store: {e}")
        return

    query = "disease outbreaks in Gujarat"
    print(f"\nQuerying: '{query}'")
    
    try:
        results = vs.similarity_search_with_score(query, k=5)
        
        if not results:
            print("No results found.")
        
        for i, (doc, score) in enumerate(results):
            print(f"\n--- Result {i+1} (Score: {score:.4f}) ---")
            print(f"Source: {doc.metadata.get('source', 'Unknown')}")
            print(f"Page: {doc.metadata.get('page', 'Unknown')}")
            print(f"Content Preview: {doc.page_content[:400]}...") # Show first 400 chars
            print("-" * 50)
            
    except Exception as e:
        print(f"Search failed: {e}")

if __name__ == "__main__":
    debug_retrieval()
