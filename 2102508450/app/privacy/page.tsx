import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy | IIN — Important Information Notifier",
  description: "How IIN handles reminders, notes, calendar data, and connected messaging services.",
};

export default function PrivacyPage() {
  return (
    <main style={{ maxWidth: 820, margin: "0 auto", padding: "48px 24px", lineHeight: 1.7 }}>
      <Link href="/">← Back to IIN</Link>
      <p style={{ marginTop: 32, letterSpacing: 1 }}>IIN — IMPORTANT INFORMATION NOTIFIER</p>
      <h1>Privacy Policy</h1>
      <p>Last updated: December 2, 2026</p>
      <p>This policy explains what information IIN processes when you use the reminder assistant and choose to connect an integration. IIN is a personal reminder and note-taking application.</p>

      <h2>Information you provide</h2>
      <p>IIN processes reminder titles, dates, times, priorities and delivery preferences, along with notes and messages you submit to the assistant. The app may also process your time zone so it can interpret dates and times correctly. Do not put passwords, payment details, or other highly sensitive information in reminders or notes.</p>

      <h2>Connected services</h2>
      <ul>
        <li><strong>Google Calendar:</strong> If you connect Google, IIN requests permission to view calendar events and create calendar events. Google account access and data use are also governed by Google’s terms and privacy policy.</li>
        <li><strong>Telegram:</strong> If you link a Telegram bot, IIN processes the Telegram chat identifier and messages needed to link your account and deliver reminders.</li>
        <li><strong>WhatsApp:</strong> If you configure WhatsApp delivery, IIN sends reminder text to the phone number you configure through Meta’s WhatsApp Cloud API.</li>
        <li><strong>AI processing:</strong> If an AI provider is configured, text you submit to the assistant may be sent to that provider to interpret your request. Otherwise, IIN uses its built-in parser.</li>
      </ul>

      <h2>Storage and sharing</h2>
      <p>Reminder and note records, integration settings, and Google authorization tokens are stored by the application on its configured persistence service. Some demo-mode data may remain only in your browser. Information is shared with a connected provider only when needed to provide the feature you chose. IIN does not sell personal information or use it for advertising.</p>

      <h2>Retention and deletion</h2>
      <p>Information is kept while it is needed to provide the app and its integrations. You can remove reminders and notes in the app and revoke Google access from your Google Account security settings. To request deletion of persisted integration or account data, contact the person who operates this app and include enough detail to identify the data; do not send passwords or access tokens.</p>

      <h2>Security and children</h2>
      <p>IIN uses HTTPS for its deployed website and stores connected-service credentials on the server. No online service can guarantee absolute security. The app is not intended for children under 13, and they should not submit personal information through it.</p>

      <h2>Changes and contact</h2>
      <p>This policy may be updated when the app’s features or data practices change. For privacy questions or deletion requests, contact the operator who provided you with this app.</p>
    </main>
  );
}
