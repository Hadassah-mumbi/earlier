// REAL adapter: POST /api/predict (FastAPI, api/main.py). Returns the shape documented in README ("Model adapters").
export const isMock = false;

export async function predict({ origin, conflictIntensity, ipcPhase, signal }) {
  const unreachable = 'The model service is not reachable right now. Check that the API is running, then try again.';
  let response;
  try {
    response = await fetch('/api/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ origin, conflict_intensity: conflictIntensity, ipc_phase: ipcPhase }),
      signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error(unreachable);
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = Array.isArray(payload.detail) ? payload.detail.map((d) => d.msg).join('; ') : payload.detail;
    throw new Error(detail ?? (response.status >= 500 ? unreachable : `The model service answered with error ${response.status}.`));
  }
  return payload;
}
