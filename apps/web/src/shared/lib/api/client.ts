const API_BASE_URL =
    (process.env.NEXT_PUBLIC_API_URL as string | undefined) || 'http://127.0.0.1:8001/api';

interface RequestOptions extends RequestInit {
    token?: string;
}

class ApiClient {
    private async request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
        const { token, ...fetchOptions } = options;

        const headers = new Headers(fetchOptions.headers);

        if (!headers.has('Content-Type')) {
            headers.set('Content-Type', 'application/json');
        }

        if (token) {
            headers.set('Authorization', `Bearer ${token}`);
        }

        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            ...fetchOptions,
            headers,
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error?.message || 'API request failed');
        }

        return data;
    }

    // Chat endpoints
    async sendMessage(message: string, sessionId: string, token: string) {
        return this.request('/chat/message', {
            method: 'POST',
            body: JSON.stringify({ message, sessionId }),
            token
        });
    }



    async getSessions(token: string) {
        return this.request('/chat/sessions', {
            method: 'GET',
            token
        });
    }

    // Translation endpoint (typed; replaces raw fetch in chat screens)
    async translateTexts(texts: string[], targetLang: string): Promise<string[]> {
        const response = await fetch(`${API_BASE_URL}/translate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ texts, target_lang: targetLang }),
        });
        if (!response.ok) {
            const err = new Error('Translation failed') as Error & { status?: number };
            err.status = response.status;
            throw err;
        }
        const data = await response.json();
        return (data.translated_texts || []) as string[];
    }

    // Speech-to-text endpoint (typed; replaces raw fetch in chat screens)
    async speechToText(file: Blob, language: string): Promise<string> {
        const formData = new FormData();
        formData.append('file', file, 'recording.webm');
        formData.append('language', language);
        const response = await fetch(`${API_BASE_URL}/speech/stt`, {
            method: 'POST',
            body: formData,
        });
        if (!response.ok) {
            const err = new Error('Speech to text failed') as Error & { status?: number };
            err.status = response.status;
            throw err;
        }
        const data = await response.json();
        return (data.text || '') as string;
    }

    // Text-to-speech endpoint (typed blob; replaces raw fetch in useTts).
    // Signal stays caller-owned so a new tap can abort an in-flight request.
    async textToSpeechBlob(text: string, language: string, signal: AbortSignal): Promise<Blob> {
        const response = await fetch(`${API_BASE_URL}/speech/tts`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text, language }),
            signal,
        });
        if (!response.ok) {
            const err = new Error('Text to speech failed') as Error & { status?: number };
            err.status = response.status;
            throw err;
        }
        return response.blob();
    }

    // Report endpoints — authenticated: the backend requires a valid Appwrite
    // JWT (paid LLM spend must never be anonymously reachable). The real JWT
    // is minted here via getAuthHeaders(); callers pass no token.
    async analyzeReport(data: { file?: File, text?: string }) {
        const formData = new FormData();

        if (data.file) {
            formData.append('file', data.file);
        }

        if (data.text) {
            formData.append('text', data.text);
        }

        const { getAuthHeaders } = await import('./auth');
        const response = await fetch(`${API_BASE_URL}/reports/analyze`, {
            method: 'POST',
            headers: {
                ...(await getAuthHeaders()),
                // Content-Type is likely automatically set with boundary for FormData
            },
            body: formData
        });

        const responseData = await response.json();

        if (!response.ok) {
            throw new Error(responseData.detail || 'Failed to analyze report');
        }

        return responseData;
    }

    // Hospital endpoints
    async searchHospitals(location: { lat: number, lng: number }, query?: string, token?: string) {
        const params = new URLSearchParams({
            lat: location.lat.toString(),
            lng: location.lng.toString()
        });

        if (query) {
            params.append('query', query);
        }

        return this.request(`/hospitals/search?${params.toString()}`, {
            method: 'GET',
            token
        });
    }

    // Notification endpoints
    async sendLoginNotification(userData: { userId: string, email: string, name: string, timestamp: string }, token?: string) {
        // This is a fire-and-forget call usually, but we await it to ensure it sends
        try {
            return await this.request('/notifications/login', {
                method: 'POST',
                body: JSON.stringify(userData),
                token
            });
        } catch (error) {
            console.error("Failed to send login notification:", error);
            // We suppress error so it doesn't block login
            return { success: false };
        }
    }
    // OTP Endpoints
    async sendOtp(email: string, name: string) {
        return this.request('/auth/send-otp', {
            method: 'POST',
            body: JSON.stringify({ email, name })
        });
    }

    async verifyOtp(email: string, otp: string) {
        return this.request('/auth/verify-otp', {
            method: 'POST',
            body: JSON.stringify({ email, otp })
        });
    }
}

export const apiClient = new ApiClient();
