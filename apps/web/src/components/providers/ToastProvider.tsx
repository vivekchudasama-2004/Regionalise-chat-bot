'use client';

import { Toaster } from 'react-hot-toast';

export default function ToastProvider() {
    return (
        <Toaster
            position="bottom-right"
            toastOptions={{
                duration: 4000,
                style: {
                    background: 'var(--toast-bg, var(--md-sys-color-night-900))',
                    color: 'var(--toast-color, var(--md-sys-color-neutral-100))',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    borderRadius: '12px',
                    padding: '12px 16px',
                    fontSize: '14px',
                    boxShadow: '0 10px 40px rgba(0, 0, 0, 0.3)',
                    backdropFilter: 'blur(10px)',
                },
                success: {
                    iconTheme: {
                        primary: 'var(--md-sys-chart-1)',
                        secondary: 'var(--md-sys-color-on-surface)',
                    },
                    style: {
                        border: '1px solid rgba(20, 184, 166, 0.3)',
                    },
                },
                error: {
                    iconTheme: {
                        primary: 'var(--md-sys-chart-5)',
                        secondary: 'var(--md-sys-color-on-surface)',
                    },
                    style: {
                        border: '1px solid rgba(239, 68, 68, 0.3)',
                    },
                },
                loading: {
                    iconTheme: {
                        primary: 'var(--md-sys-chart-2)',
                        secondary: 'var(--md-sys-color-on-surface)',
                    },
                },
            }}
        />
    );
}
