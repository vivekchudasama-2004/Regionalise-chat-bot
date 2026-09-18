'use client';

import { AuthProvider } from "@/components/auth/model/auth-context";
import { ThemeProvider } from "@/layout/theme-context";

export function Providers({ children }: { children: React.ReactNode }) {
    return (
        <AuthProvider>
            <ThemeProvider>
                {children}
            </ThemeProvider>
        </AuthProvider>
    );
}
