import { GoogleGenerativeAI } from "@google/generative-ai";
import { NextResponse } from "next/server";
import { requireUserId } from "@/shared/lib/api/server";
import { isUrlAllowed, fetchWithLimits } from "@/shared/lib/security/ssrf";

// Server-only key. NEXT_PUBLIC_GEMINI_API_KEY is deliberately NOT read here:
// NEXT_PUBLIC_* vars ship to the client bundle and would leak the key.
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

const UNAUTHORIZED = NextResponse.json({ error: "Unauthorized" }, { status: 401 });

export async function POST(req: Request) {
    // Auth gate: paid Gemini calls must never be anonymously reachable.
    const userId = await requireUserId(req);
    if (!userId) return UNAUTHORIZED;

    if (!process.env.GEMINI_API_KEY) {
        return NextResponse.json(
            { success: false, error: "Analysis service unavailable" },
            { status: 503 }
        );
    }

    try {
        const { text, fileUrl } = await req.json();

        if (!text && !fileUrl) {
            return NextResponse.json(
                { success: false, error: "No text or file provided" },
                { status: 400 }
            );
        }

        if (typeof text === "string" && text.length > 20000) {
            return NextResponse.json(
                { success: false, error: "Text too long (max 20000 chars)" },
                { status: 413 }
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
            // SSRF gate: https-only allowlist (Appwrite storage + same-origin
            // file previews). No private IPs, no metadata endpoints, no
            // file://, no redirect hops off-allowlist.
            if (typeof fileUrl !== "string" || !isUrlAllowed(fileUrl)) {
                return NextResponse.json(
                    { success: false, error: "File URL not allowed" },
                    { status: 400 }
                );
            }

            try {
                // 5 MB / 5 s caps so a hostile URL can't exhaust memory/time.
                const fileText = await fetchWithLimits(fileUrl, {
                    maxBytes: 5 * 1024 * 1024,
                    timeoutMs: 5000,
                });
                prompt += `\n\nREPORT TEXT:\n${fileText.substring(0, 10000)}`; // Limit text length
                result = await model.generateContent(prompt);
            } catch {
                return NextResponse.json({ success: false, error: "Failed to fetch file content. Please paste text instead." }, { status: 400 });
            }
        }

        const response = await result?.response;
        const textResponse = response?.text();

        // Clean JSON
        const jsonStr = textResponse?.replace(/```json/g, "").replace(/```/g, "").trim();
        const analysis = JSON.parse(jsonStr || "{}");

        return NextResponse.json({ success: true, analysis });

    } catch (error: unknown) {
        console.error("Gemini Analysis Error:", error);
        const message = error instanceof Error && error.message ? error.message : "Failed to analyze report";
        return NextResponse.json(
            { success: false, error: message },
            { status: 500 }
        );
    }
}
