import printerImg      from '../assets/products/printer.png';
import vacuumImg       from '../assets/products/vacuum.png';
import vacuumStarkImg  from '../assets/products/vacuum-stark.png';
import vacuumMustanggImg from '../assets/products/vacuum-mustangg.png';

function pickVacuumSrc(model) {
  if (!model) return vacuumImg;
  const m = model.toLowerCase();
  if (m.includes('stark'))    return vacuumStarkImg;
  if (m.includes('mustangg') || m.includes('mustang')) return vacuumMustanggImg;
  return vacuumImg;
}

export default function ProductImage({ type, model = '', size = 72 }) {
  const src   = type === 'printer' ? printerImg : pickVacuumSrc(model);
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
