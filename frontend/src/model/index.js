import * as api from './apiPredict.js';
import * as mock from './mockPredict.js';

// One-line swap: set VITE_USE_MOCK=1 to run the map against the clearly-labelled fake adapter instead of the backend.
const adapter = import.meta.env.VITE_USE_MOCK === '1' ? mock : api;
export const predict = adapter.predict;
export const predictIsMock = adapter.isMock;
