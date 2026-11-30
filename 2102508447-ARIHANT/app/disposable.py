"""Throwaway-mailbox domains, refused at sign-up to discourage fake accounts."""
DISPOSABLE = frozenset("""
mailinator.com guerrillamail.com guerrillamail.net guerrillamail.org guerrillamail.biz sharklasers.com grr.la
10minutemail.com 10minutemail.net 20minutemail.com yopmail.com yopmail.net yopmail.fr tempmail.com temp-mail.org
temp-mail.io tempmail.net tempmailo.com tempr.email throwawaymail.com trashmail.com trashmail.net trashmail.de
getnada.com nada.email dispostable.com maildrop.cc mailnesia.com mintemail.com mohmal.com emailondeck.com
fakeinbox.com fakemail.net spambox.us spam4.me mytemp.email burnermail.io discard.email discardmail.com
moakt.com mailcatch.com mailsac.com inboxkitten.com harakirimail.com tmail.ws tmpmail.org tmpmail.net
minuteinbox.com emailfake.com fake-mail.net generator.email cs.email owlymail.com luxusmail.org
33mail.com anonbox.net deadaddress.com jetable.org jetable.net mail-temp.com tempinbox.com tempail.com
""".split())


def is_disposable(email: str) -> bool:
    domain = email.rsplit("@", 1)[-1].lower().strip(".")
    parts = domain.split(".")
    return any(".".join(parts[i:]) in DISPOSABLE for i in range(len(parts) - 1))
