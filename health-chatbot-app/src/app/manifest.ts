import { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
    return {
        name: 'Health Assistant',
        short_name: 'HealthBot',
        description: 'AI-powered Health Assistant',
        start_url: '/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#0ea5e9',
        icons: [
            {
                src: '/file.svg',
                sizes: '192x192',
                type: 'image/svg+xml',
            },
            {
                src: '/file.svg',
                sizes: '512x512',
                type: 'image/svg+xml',
            },
        ],
    }
}
