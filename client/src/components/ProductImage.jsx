import printerImg from '../assets/products/printer.png';
import vacuumImg  from '../assets/products/vacuum.png';

export default function ProductImage({ type, size = 72 }) {
  const src   = type === 'printer' ? printerImg : vacuumImg;
  const label = type === 'printer' ? 'Printer'  : 'Vacuum cleaner';
  const bg    = type === 'printer' ? '#EBF0FB'  : '#FDF0E6';

  return (
    <div style={{
      width: size, height: size, borderRadius: size * 0.22,
      background: bg,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      overflow: 'hidden', flexShrink: 0,
    }}>
      <img
        src={src}
        alt={label}
        style={{ width: '88%', height: '88%', objectFit: 'contain' }}
      />
    </div>
  );
}
