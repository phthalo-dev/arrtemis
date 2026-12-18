import { Text } from '@var-ui/react';
import { page, pageTitle } from '../styles/app.js';

/** Foundation placeholder: a section is its title and a quiet note until it is built. */
export function SectionPlaceholder({ label }: { label: string }) {
  return (
    <div className={page}>
      <h1 className={pageTitle}>{label}</h1>
      <Text size="sm" tone="secondary">
        Coming soon
      </Text>
    </div>
  );
}
