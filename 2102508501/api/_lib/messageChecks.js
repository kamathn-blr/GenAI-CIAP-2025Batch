const BRANDS = ['paypal', 'microsoft', 'google', 'amazon', 'apple', 'netflix', 'facebook', 'instagram', 'sbi', 'hdfc', 'icici', 'income tax department', 'courier'];
const SHORTENERS = ['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'is.gd', 'cutt.ly'];

function registeredDomain(host) {
  return host.toLowerCase().split('.').slice(-2).join('.');
}

function checkMessage(text) {
  const findings = [];
  const add = (rule, severity, detail) => findings.push({ rule, severity, detail });
  try {
    const value = String(text || '');
    const match = (pattern) => value.match(pattern)?.[0];
    const urgency = match(/\b(urgent|immediately|act now|within 24 hours|account suspended|account will be closed|verify now|final notice|limited time)\b/i);
    const credential = match(/\b(password|PIN|OTP|CVV|card number|bank login|confirm your details)\b/i);
    const payment = match(/\b(money transfer|gift cards?|crypto|processing fee|claim your prize)\b/i);
    const greeting = match(/\b(dear customer|dear user|dear account holder|dear sir\/madam)\b/i);
    const attachment = match(/\b[\w.-]+\.(exe|zip|scr|html|docm)\b|\benable macros\b/i);

    if (urgency) add('urgency_language', 'medium', `Matched "${urgency}"`);
    if (credential) add('credential_request', 'high', `Matched "${credential}"`);
    if (payment) add('payment_request', 'high', `Matched "${payment}"`);
    if (greeting) add('generic_greeting', 'low', `Matched "${greeting}"`);
    if (attachment) add('suspicious_attachment', 'medium', `Matched "${attachment}"`);

    const links = value.match(/https?:\/\/[^\s<>"']+/gi) || [];
    const shortLink = links.find((link) => {
      try { return SHORTENERS.includes(new URL(link).hostname.toLowerCase().replace(/^www\./, '')); } catch (_) { return false; }
    });
    if (shortLink) add('shortened_link', 'medium', `Matched shortened link "${shortLink}"`);

    const sender = value.match(/^From:\s*.*?([\w.+-]+@[\w.-]+\.[a-z]{2,})/im)?.[1];
    if (sender && links.length) {
      const senderDomain = registeredDomain(sender.split('@')[1]);
      const differentLink = links.find((link) => {
        try { return registeredDomain(new URL(link).hostname) !== senderDomain; } catch (_) { return false; }
      });
      if (differentLink) add('sender_domain_mismatch', 'high', `From domain differs from link "${differentLink}"`);
    }

    // A brand mention is only suspicious when another message warning was found.
    const brand = BRANDS.find((name) => value.toLowerCase().includes(name));
    if (brand && findings.length) add('brand_impersonation', 'medium', `Matched brand name "${brand}"`);
  } catch (_) {
    // Return any checks already collected; a malformed message must not break analysis.
  }
  return findings;
}

module.exports = { checkMessage };
