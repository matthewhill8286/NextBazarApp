export function formatPrice(price: number | null, currency: string): string {
  if (price === null) return 'Contact';
  const sym = currency === 'EUR' ? '€' : currency;
  return `${sym}${price.toLocaleString()}`;
}

export function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

const conditionLabels: Record<string, string> = {
  new: 'New',
  like_new: 'Like New',
  good: 'Good',
  fair: 'Fair',
  for_parts: 'For Parts',
};

export function conditionLabel(c: string | null): string {
  if (!c) return '—';
  return conditionLabels[c] ?? c.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}
