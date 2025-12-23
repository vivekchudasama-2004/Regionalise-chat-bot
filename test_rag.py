import sys
import os
sys.path.append(os.getcwd())

from backend_fastapi.services.rag_service import get_retriever
from langchain.chains import RetrievalQA
from langchain_google_genai import ChatGoogleGenerativeAI
from dotenv import load_dotenv

load_dotenv("backend_fastapi/.env")

def test_rag():
    print("Initializing RAG...")
    llm = ChatGoogleGenerativeAI(model="gemini-flash-latest", temperature=0)
    retriever = get_retriever()
    qa_chain = RetrievalQA.from_chain_type(
        llm=llm,
        chain_type="stuff",
        retriever=retriever,
        return_source_documents=True
    )
    
    query = "medical practitioner starting treatment of a TB patient expected to notify the case even if already notified by a Laboratory?"
    print(f"\nQuery: {query}")
    
    try:
        response = qa_chain.invoke(query)
        print(f"\nAnswer: {response['result']}")
        print("\nSource Documents:")
        for doc in response['source_documents']:
            print(f"- {doc.page_content[:200]}...")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    test_rag()
