const format = (options: Intl.DateTimeFormatOptions) => (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', ...options });

export const longDate = format({ day: 'numeric', month: 'long', year: 'numeric' });
export const monthYear = format({ month: 'long', year: 'numeric' });
