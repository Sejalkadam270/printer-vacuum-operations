// Placeholder product illustrations. To use real photos, put printer.png /
// vacuum.png in src/assets/products/ and swap these for <img> tags.

export default function ProductImage({ type, size = 96 }) {
  if (type === 'printer') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-label="Printer" role="img">
        <rect x="18" y="6" width="28" height="16" rx="2" fill="#e8eef7" stroke="#3b5b8c" strokeWidth="2" />
        <rect x="6" y="20" width="52" height="24" rx="5" fill="#3b5b8c" />
        <circle cx="48" cy="28" r="2.5" fill="#9fe0a8" />
        <rect x="16" y="38" width="32" height="20" rx="2" fill="#fff" stroke="#3b5b8c" strokeWidth="2" />
        <line x1="22" y1="45" x2="42" y2="45" stroke="#9aa8bd" strokeWidth="2" />
        <line x1="22" y1="51" x2="36" y2="51" stroke="#9aa8bd" strokeWidth="2" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-label="Vacuum cleaner" role="img">
      <path d="M40 6 C40 6 44 6 44 10 L36 46" fill="none" stroke="#3b5b8c" strokeWidth="3" strokeLinecap="round" />
      <rect x="22" y="44" width="30" height="12" rx="6" fill="#3b5b8c" />
      <ellipse cx="16" cy="48" rx="12" ry="10" fill="#e8eef7" stroke="#3b5b8c" strokeWidth="2" />
      <circle cx="16" cy="48" r="4" fill="#3b5b8c" />
      <circle cx="28" cy="58" r="3" fill="#1f3354" />
      <circle cx="46" cy="58" r="3" fill="#1f3354" />
    </svg>
  );
}
