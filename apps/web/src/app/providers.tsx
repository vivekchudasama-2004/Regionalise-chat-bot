'use client';

import { AuthProvider } from "@/features/auth/model/auth-context";
import { ThemeProvider } from "@/components/providers/theme-context";

export function Providers({ children }: { children: React.ReactNode }) {
    return (
        <AuthProvider>
            <ThemeProvider>
                {children}
            </ThemeProvider>
        </AuthProvider>
    );
}
