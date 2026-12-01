import { useRef, useState } from 'react';
import { contactIsMock, submitContact } from '../contact/index.js';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const EMPTY = { name: '', email: '', subject: '', message: '' };

// Layout follows Attachment D: title + intro on the left, a form card on the right, footer band below (Footer.jsx).
export default function Contact() {
  const [values, setValues] = useState(EMPTY);
  const [website, setWebsite] = useState('');
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState('idle'); // idle | sending | success | error
  const [failure, setFailure] = useState('');
  const lastPayload = useRef(null);

  const set = (key) => (event) => setValues((v) => ({ ...v, [key]: event.target.value }));

  function validate() {
    const next = {};
    if (!values.name.trim()) next.name = 'Please enter your name.';
    if (!values.email.trim()) next.email = 'Please enter your email.';
    else if (!EMAIL.test(values.email.trim())) next.email = 'That email address does not look right.';
    if (!values.subject.trim()) next.subject = 'Please add a subject.';
    if (!values.message.trim()) next.message = 'Please write a message.';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function send(payload) {
    setStatus('sending'); setFailure('');
    try {
      await submitContact(payload);
      setStatus('success'); setValues(EMPTY);
    } catch (reason) {
      setFailure(reason.message || 'The message could not be sent.');
      setStatus('error');
    }
  }

  function onSubmit(event) {
    event.preventDefault();
    if (status === 'sending' || !validate()) return;
    lastPayload.current = {
      name: values.name.trim(),
      email: values.email.trim(),
      subject: values.subject.trim(),
      message: values.message.trim(),
      website: new FormData(event.currentTarget).get('website')?.toString() ?? website,
    };
    send(lastPayload.current);
  }

  const field = (key, label, props = {}) => (
    <label className={`contact__field${errors[key] ? ' has-error' : ''}`}>
      <span>{label}<b aria-hidden="true">*</b></span>
      {props.textarea
        ? <textarea rows="5" value={values[key]} onChange={set(key)} aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `${key}-err` : undefined} />
        : <input type={props.type ?? 'text'} value={values[key]} onChange={set(key)} autoComplete={props.autoComplete} aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `${key}-err` : undefined} />}
      {errors[key] && <em id={`${key}-err`} role="alert">{errors[key]}</em>}
    </label>
  );

  return (
    <section className="contact" id="contact" aria-labelledby="contact-title">
      <div className="contact__intro">
        <div className="contact__dots" aria-hidden="true" />
        <h2 id="contact-title">Contact us</h2>
        <p>Questions, ideas, or data we should know about? Send a note and we will get back to you.</p>
      </div>
      <form className="contact__card" onSubmit={onSubmit} noValidate>
        {status === 'success' ? (
          <div className="contact__result" role="status">
            <h3>Message sent</h3>
            <p>Thank you. Your message has been received.{contactIsMock ? ' (Demo mode: nothing was actually sent.)' : ''}</p>
            <button type="button" className="home-btn home-btn--solid" onClick={() => setStatus('idle')}>Send another</button>
          </div>
        ) : (
          <>
            <label className="sr-only" aria-hidden="true">
              Website
              <input
                type="text"
                name="website"
                value={website}
                onChange={(event) => setWebsite(event.target.value)}
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
              />
            </label>
            {field('name', 'Name', { autoComplete: 'name' })}
            {field('email', 'Email', { type: 'email', autoComplete: 'email' })}
            {field('subject', 'Subject')}
            {field('message', 'Message', { textarea: true })}
            {status === 'error' && (
              <div className="contact__error" role="alert">
                <p>{failure}</p>
                <button type="button" className="home-btn home-btn--ghost" onClick={() => send(lastPayload.current)}>Try again</button>
              </div>
            )}
            <button type="submit" className="home-btn home-btn--solid contact__submit" disabled={status === 'sending'}>
              {status === 'sending' ? 'Sending…' : 'Submit'}
            </button>
            {contactIsMock && <p className="contact__mock">Demo mode: the form is not connected to an inbox yet, so messages are not delivered.</p>}
          </>
        )}
      </form>
    </section>
  );
}
