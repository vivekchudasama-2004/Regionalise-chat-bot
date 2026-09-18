import { redirect } from 'next/navigation';

// DS-02: /regional-chat removed from IA — consolidated into the canonical /chat.
// Previous implementation preserved in git history.
export default function RegionalChatRedirect() {
    redirect('/chat');
}
