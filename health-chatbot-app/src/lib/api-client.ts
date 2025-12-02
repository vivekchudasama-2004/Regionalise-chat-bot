const API_BASE_URL = (process.env as any).NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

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

    // Report endpoints
    async analyzeReport(data: { reportId?: string, fileUrl?: string, text?: string }, token: string) {
        // Call the Next.js API route directly, not the external backend
        const response = await fetch('/api/analyze-report', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(data)
        });
        return response.json();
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
}

export const apiClient = new ApiClient();
