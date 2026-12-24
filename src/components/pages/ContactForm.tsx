'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { TextArea, TextField } from '@/components/ui/Field';
import { Heading } from '@/components/ui/Typography';
import { EMAIL } from '@/lib/site';

export type ContactFormLabels = Record<'title' | 'name' | 'message' | 'submit' | 'note' | 'copy' | 'copied', string>;

type Control = HTMLInputElement | HTMLTextAreaElement;

const COPIED_MS = 4000;

/**
 * No backend: submit opens the visitor's mail app with a mailto, and the button says so. On a computer with no
 * mail app nothing happens at all and no script can tell, so the address stays in sight under the button, with a
 * button that copies it. No email field: the visitor's own mail app puts their address on the message.
 * There is deliberately no action="mailto:" fallback: Chrome reports it as mixed content on HTTPS (Best
 * Practices 77). Without JS the form is hidden and the email and social links beside it remain. Strings come
 * from the server parent.
 */
export function ContactForm({ labels, siteName }: { labels: ContactFormLabels; siteName: string }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);
  const address = useRef<HTMLElement>(null);

  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const name = String(data.get('name') ?? '').trim();
    const message = String(data.get('message') ?? '').trim();
    const subject = `${siteName} · ${name}`;
    const body = `${message}\n\n${name}`;
    location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  // Invalid state (DESIGN.md §5): the browser's validationMessage under the field until
  // contact.form.errors.* exist (PLAN.md §6). Cancelling 'invalid' drops the native bubble and the
  // browser's focus, so the first invalid field takes focus itself.
  function invalid(e: FormEvent<HTMLFormElement>) {
    const el = e.target as Control;
    e.preventDefault();
    setErrors((prev) => ({ ...prev, [el.name]: el.validationMessage }));
    if (el.form?.querySelector(':invalid') === el) el.focus();
  }

  // After a failed submit, the message follows the field as it is corrected.
  function change(e: FormEvent<HTMLFormElement>) {
    const el = e.target as Control;
    if (errors[el.name]) setErrors((prev) => ({ ...prev, [el.name]: el.validationMessage }));
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(EMAIL);
      setCopied(true);
    } catch {
      // The browser refused (an in-app browser, an old one): select the address, ready to copy by hand.
      if (address.current) getSelection()?.selectAllChildren(address.current);
    }
  }
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(id);
  }, [copied]);

  return (
    <form id="contact-form" aria-labelledby="contact-form-title" onSubmit={send} onInvalid={invalid} onChange={change}>
      <noscript>
        <style>{'#contact-form{display:none}'}</style>
      </noscript>
      <Heading level="h3" as="h2" id="contact-form-title" italic>
        {labels.title}
      </Heading>
      <div className="mt-6 flex flex-col gap-6">
        <TextField name="name" label={labels.name} autoComplete="name" required error={errors.name} />
        <TextArea name="message" label={labels.message} required error={errors.message} />
      </div>
      <Button type="submit" variant="primary" className="mt-8">
        {labels.submit}
      </Button>
      <p className="mt-6 text-body text-fg-body">{labels.note}</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-3">
        <strong ref={address} className="text-body font-medium [overflow-wrap:anywhere] text-fg-strong">
          {EMAIL}
        </strong>
        <Button variant="secondary" onClick={copy}>
          {copied ? labels.copied : labels.copy}
        </Button>
        <span role="status" className="sr-only">
          {copied ? labels.copied : ''}
        </span>
      </div>
    </form>
  );
}
