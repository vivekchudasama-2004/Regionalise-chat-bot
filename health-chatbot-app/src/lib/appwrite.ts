import { Client, Account, Databases, Storage, Avatars } from 'appwrite';

export const client = new Client();

const endpoint = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT || 'https://nyc.cloud.appwrite.io/v1';
const projectId = process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID || '69370a87002fd794bb2c';

if (projectId === 'YOUR_PROJECT_ID') {
    console.error('Appwrite Project ID is missing. Please set NEXT_PUBLIC_APPWRITE_PROJECT_ID.');
}

client
    .setEndpoint(endpoint)
    .setProject(projectId);

export const account = new Account(client);
export const databases = new Databases(client);
export const storage = new Storage(client);
export const avatars = new Avatars(client);
