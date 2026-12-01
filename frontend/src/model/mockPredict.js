// MOCK adapter. The numbers below are FAKE and exist only so the map can be demoed without the backend.
// Same interface as apiPredict.js. Switch to the mock with VITE_USE_MOCK=1.
export const isMock = true;

export async function predict({ origin, conflictIntensity, ipcPhase }) {
  await new Promise((resolve) => setTimeout(resolve, 250));
  const base = 400000 + 90000 * conflictIntensity;
  const prob = Math.min(0.9, 0.05 + 0.07 * conflictIntensity);
  const hosts = ['Uganda', 'Kenya', 'Ethiopia'];
  const shares = [0.5, 0.3, 0.2];
  return {
    origin, year: 2026, mock: true,
    surge_tier: prob > 0.5 ? 'High' : prob > 0.25 ? 'Medium' : 'Low',
    surge_prob: prob, surge_prob_low: Math.max(0, prob - 0.1), surge_prob_high: Math.min(1, prob + 0.1),
    arrivals_low: Math.round(base * 0.75), arrivals_mid: base, arrivals_high: Math.round(base * 1.3),
    last_observed_total: base, today_intensity: 5, baseline: { arrivals_mid: base, surge_tier: 'Low', surge_prob: 0.05 },
    host_split: hosts.map((asylum, i) => ({ asylum, share: shares[i], low: Math.round(base * shares[i] * 0.75), mid: Math.round(base * shares[i]),
      high: Math.round(base * shares[i] * 1.3), last_observed: Math.round(base * shares[i]), tier: null })),
    inputs_used: { conflict_intensity: true, ipc_phase: ipcPhase > 0 },
    semantics: { 'arrivals_*': 'FAKE demo numbers', surge_prob: 'FAKE demo numbers' },
  };
}
