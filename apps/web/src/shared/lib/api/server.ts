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
        const endpoint = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT;
        const projectId = process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
        if (!endpoint || !projectId) {
            // Fail fast naming the var (server log only — callers still see
            // an unauthenticated null, never the config detail).
            console.error(
                'Appwrite server misconfigured: missing ' +
                [!endpoint && 'NEXT_PUBLIC_APPWRITE_ENDPOINT', !projectId && 'NEXT_PUBLIC_APPWRITE_PROJECT_ID']
                    .filter(Boolean).join(' and '),
            );
            return null;
        }
        const client = new Client().setEndpoint(endpoint).setProject(projectId);
        client.setJWT(jwt);

        const account = new Account(client);
        const user = await account.get();
        return user.$id || null;
    } catch {
        return null;
    }
}
