import pandas as pd
import os
from dotenv import load_dotenv

load_dotenv("backend_fastapi/.env")

def test_sanitization():
    csv_path = "backend_fastapi/data/hospital_data.csv"
    if not os.path.exists(csv_path):
        print(f"File not found: {csv_path}")
        return

    df = pd.read_csv(csv_path)
    print("Original Columns:", df.columns.tolist())

    # Current Logic
    df.columns = df.columns.str.replace(r'[^\w\s]', '', regex=True).str.replace(' ', '_')
    print("Sanitized Columns (Current):", df.columns.tolist())
    
    # Try to instantiate the agent to see if it fails
    from langchain_google_genai import ChatGoogleGenerativeAI
    from langchain_experimental.agents import create_pandas_dataframe_agent
    
    try:
        # System Prompt for Chart Generation
        prefix = """
        You are a data analysis agent. 
        
        IMPORTANT:
        1. If the user asks for a list or table, ensure there are NO DUPLICATE entries.
        2. Format the output cleanly.
        3. If the user asks for a chart, graph, or plot, you MUST return a JSON object in the following format:
        {{
            "message": "Here is the chart...",
            "chart_data": {{
                "type": "bar", # or line, pie, etc.
                "labels": ["Label1", "Label2"],
                "datasets": [
                    {{
                        "label": "Dataset Label",
                        "data": [10, 20]
                    }}
                ]
            }}
        }}
        Do not wrap the JSON in markdown code blocks. Just return the raw JSON string.
        If the user just asks a question about the data without a chart, just answer normally.
        """

        llm = ChatGoogleGenerativeAI(model="gemini-flash-latest", temperature=0)
        agent = create_pandas_dataframe_agent(
            llm, 
            df, 
            verbose=True,
            prefix=prefix,
            agent_type="zero-shot-react-description",
            allow_dangerous_code=True,
            handle_parsing_errors=True
        )
        print("Agent created successfully.")
        
        # Inspect tools
        if hasattr(agent, 'tools'):
            print("Tools:", [t.name for t in agent.tools])
        
        # Run a simple query
        response = agent.run("Show me the first 5 rows")
        print("Response:", response)
        
    except Exception as e:
        import traceback
        traceback.print_exc()
        print(f"Error running agent: {repr(e)}")

if __name__ == "__main__":
    test_sanitization()
