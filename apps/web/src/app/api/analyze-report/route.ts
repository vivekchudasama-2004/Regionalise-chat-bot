import { GoogleGenerativeAI } from "@google/generative-ai";
import { NextResponse } from "next/server";

// Initialize Gemini API
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || process.env.NEXT_PUBLIC_GEMINI_API_KEY || "");

export async function POST(req: Request) {
    try {
        const { text, fileUrl } = await req.json();

        if (!text && !fileUrl) {
            return NextResponse.json(
                { success: false, error: "No text or file provided" },
                { status: 400 }
            );
        }

        const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

        let prompt = `
    Analyze this medical report and extract key information in JSON format.
    
    INSTRUCTIONS:
    Return ONLY a JSON object with this exact structure:
    {
        "patientName": "Name or 'Unknown'",
        "patientId": "ID or 'Unknown'",
        "date": "Date or 'Unknown'",
        "type": "Type of report (e.g. Blood Test, MRI)",
        "summary": "Brief medical summary of findings (2-3 sentences)",
        "biomarkers": [
            { "name": "Test Name", "result": "Value", "range": "Reference Range", "status": "normal/high/low" }
        ],
        "recommendations": [
            "Recommendation 1",
            "Recommendation 2"
        ]
    }
    `;

        let result;

        if (text) {
            prompt += `\n\nREPORT TEXT:\n${text}`;
            result = await model.generateContent(prompt);
        } else if (fileUrl) {
            // For file URLs, we would ideally fetch the file content.
            // Gemini 1.5 Flash supports multimodal input, but we need to pass the file data.
            // For now, if it's a URL, we might need to fetch it first or pass it if it's a supported URI scheme.
            // Given the complexity of fetching and passing file data securely, and the user's likely use case of text or simple file upload,
            // we will focus on text. If fileUrl is provided, we'll try to fetch the text content if possible, or ask for text.

            // NOTE: For this implementation, we will assume the frontend extracts text from the file or sends text.
            // If the user uploads a file, the frontend should ideally convert it to text or base64.
            // However, since we are in a rush, let's try to fetch the text content if it's a text file.

            try {
                const response = await fetch(fileUrl);
                const fileText = await response.text();
                prompt += `\n\nREPORT TEXT:\n${fileText.substring(0, 10000)}`; // Limit text length
                result = await model.generateContent(prompt);
            } catch (e) {
                return NextResponse.json({ success: false, error: "Failed to fetch file content. Please paste text instead." }, { status: 400 });
            }
        }

        const response = await result?.response;
        const textResponse = response?.text();

        // Clean JSON
        const jsonStr = textResponse?.replace(/```json/g, "").replace(/```/g, "").trim();
        const analysis = JSON.parse(jsonStr || "{}");

        return NextResponse.json({ success: true, analysis });

    } catch (error: any) {
        console.error("Gemini Analysis Error:", error);
        return NextResponse.json(
            { success: false, error: error.message || "Failed to analyze report" },
            { status: 500 }
        );
    }
}
