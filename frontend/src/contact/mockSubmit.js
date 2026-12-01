// MOCK adapter (demo only): nothing is sent anywhere. Enable explicitly with VITE_CONTACT_MOCK=1.
// Add ?contactFail=1 to the page URL to preview the error state.
export async function submitContactMock(payload) {
  await new Promise((resolve) => setTimeout(resolve, 700));
  if (new URLSearchParams(window.location.search).get('contactFail') === '1') {
    throw new Error('Demo error: the message could not be sent.');
  }
  return { ok: true, mock: true, received: Object.keys(payload) };
}
