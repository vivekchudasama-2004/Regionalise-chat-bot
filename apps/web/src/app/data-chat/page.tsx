import { redirect } from 'next/navigation';

// DS-02: /data-chat removed from IA — consolidated into the canonical /chat.
// Previous implementation preserved in git history.
export default function DataChatRedirect() {
    redirect('/chat');
}
