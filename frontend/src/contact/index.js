import { submitContact as realSubmit } from './submitContact.js';
import { submitContactMock } from './mockSubmit.js';

export const contactIsMock = import.meta.env.VITE_CONTACT_MOCK === '1';
export const submitContact = contactIsMock ? submitContactMock : realSubmit;
