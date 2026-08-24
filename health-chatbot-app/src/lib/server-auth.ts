import { Client, Account } from 'appwrite';

/**
 * Verify an Appwrite JWT from the Authorization header and return the
 * authenticated user's ID, or null. Server-side identity — never trust a
 * client-supplied userId.
 */
export async function requireUserId(req: Request): Promise<string | null> {
    const auth = req.headers.get('authorization') || '';
    if (!auth.toLowerCase().startsWith('bearer ')) return null;

    const jwt = auth.slice(7).trim();
    if (!jwt) return null;

    try {
        const client = new Client()
            .setEndpoint(process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT || '')
            .setProject(process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID || '');
        client.setJWT(jwt);

        const account = new Account(client);
        const user = await account.get();
        return user.$id || null;
    } catch {
        return null;
    }
}
