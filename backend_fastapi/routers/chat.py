from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from services.rag_service import get_retriever
from services.data_service import list_csvs, get_csv_path
from langchain.chains import RetrievalQA
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_experimental.agents import create_pandas_dataframe_agent
import pandas as pd
import json
import os

router = APIRouter()

class ChatRequest(BaseModel):
    message: str

class ChatResponse(BaseModel):
    message: str
    chart_data: dict = None

# Initialize LLM
llm = ChatGoogleGenerativeAI(model="gemini-pro", temperature=0, convert_system_message_to_human=True)

@router.post("/", response_model=ChatResponse)
async def chat_endpoint(request: ChatRequest):
    query = request.message.lower()
    
    # Simple Router Logic (Can be improved with an Agent)
    # Check if the user is asking for data analysis or charts
    is_data_query = any(keyword in query for keyword in ["chart", "plot", "graph", "trend", "analysis", "csv", "data"])
    
    csv_files = list_csvs()
    
    if is_data_query and csv_files:
        # Use Pandas Agent
        # For simplicity, we pick the first CSV. In a real app, we might let the user select or infer it.
        csv_path = get_csv_path(csv_files[0])
        df = pd.read_csv(csv_path)
        
        # System Prompt for Chart Generation
        prefix = """
        You are a data analysis agent. 
        If the user asks for a chart, graph, or plot, you MUST return a JSON object in the following format:
        {
            "message": "Here is the chart...",
            "chart_data": {
                "type": "bar", # or line, pie, etc.
                "labels": ["Label1", "Label2"],
                "datasets": [
                    {
                        "label": "Dataset Label",
                        "data": [10, 20]
                    }
                ]
            }
        }
        Do not wrap the JSON in markdown code blocks. Just return the raw JSON string.
        If the user just asks a question about the data without a chart, just answer normally.
        """
        
        agent = create_pandas_dataframe_agent(
            llm, 
            df, 
            verbose=True,
            prefix=prefix,
            agent_type="openai-tools",
            allow_dangerous_code=True
        )
        
        try:
            response_text = agent.run(request.message)
            
            # Try to parse JSON from the response
            try:
                # Sometimes the agent might wrap it in code blocks despite instructions
                cleaned_response = response_text.replace("```json", "").replace("```", "").strip()
                response_json = json.loads(cleaned_response)
                
                if "chart_data" in response_json:
                    return ChatResponse(
                        message=response_json.get("message", "Here is the chart."),
                        chart_data=response_json["chart_data"]
                    )
            except json.JSONDecodeError:
                # If not JSON, just return the text
                pass
                
            return ChatResponse(message=response_text)
            
        except Exception as e:
             return ChatResponse(message=f"Error analyzing data: {str(e)}")

    else:
        # Use RAG Chain
        retriever = get_retriever()
        qa_chain = RetrievalQA.from_chain_type(
            llm=llm,
            chain_type="stuff",
            retriever=retriever
        )
        
        try:
            response = qa_chain.run(request.message)
            return ChatResponse(message=response)
        except Exception as e:
            return ChatResponse(message=f"Error retrieving information: {str(e)}")
