// Posts contact messages to this application's API. Throws on any failure so the form can offer a retry.
export async function submitContact(payload) {
  let response;
  try {
    response = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error('The message could not be sent. Check that the API is running, then try again.');
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = Array.isArray(result.detail) ? result.detail.map((item) => item.msg).join('; ') : result.detail;
    throw new Error(detail ?? `The message could not be sent (error ${response.status}).`);
  }
  return { ok: true };
}
