export function followUpMessage(customerName: string, orderId: number) {
  return {
    subject: `Rückfrage zu deiner Anfrage #${orderId}`,
    body: `Hallo ${customerName},

der Bestätigungslink für deine Anfrage #${orderId} bei Wolff’s Naturkosmetik ist abgelaufen. Möchtest du weiterhin bestellen?

Antworte mir gerne auf diese Nachricht. Dann können wir deine Anfrage erneut aufnehmen.

Viele Grüße
Nina`,
  };
}

export function followUpMailto(email: string, subject: string, body: string) {
  const recipient = encodeURIComponent(email).replace("%40", "@");
  const header = encodeURIComponent(subject.replace(/[\r\n]/g, " "));
  const message = encodeURIComponent(body.replace(/\r\n|\r|\n/g, "\r\n"));
  return `mailto:${recipient}?subject=${header}&body=${message}`;
}

export function instagramProfile(handle: string) {
  return /^[a-z0-9._]{1,30}$/i.test(handle) && /[a-z0-9_]/i.test(handle)
    ? `https://www.instagram.com/${handle}/`
    : undefined;
}
