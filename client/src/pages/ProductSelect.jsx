import { Link } from 'react-router-dom';
import ProductImage from '../components/ProductImage.jsx';
import { PRODUCT_LABELS } from '../utils/format.js';

export default function ProductSelect() {
  return (
    <>
      <h1>Select product</h1>
      <section style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
        gap: '1.25rem',
        maxWidth: 700,
      }}>
        {Object.entries(PRODUCT_LABELS).map(([type, label]) => (
          <div
            key={type}
            style={{
              background: 'var(--card)',
              border: '1px solid var(--line)',
              borderRadius: 'var(--radius-lg)',
              boxShadow: 'var(--shadow-sm)',
              padding: '2rem 1.5rem 1.5rem',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '1.1rem',
              transition: 'box-shadow .18s, transform .18s',
              cursor: 'default',
            }}
            onMouseEnter={e => { e.currentTarget.style.boxShadow = 'var(--shadow)'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
            onMouseLeave={e => { e.currentTarget.style.boxShadow = 'var(--shadow-sm)'; e.currentTarget.style.transform = ''; }}
          >
            {/* Product image tile */}
            <ProductImage type={type} size={140} />

            {/* Label */}
            <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--text)' }}>
              {label}
            </h2>

            {/* Buttons */}
            <div style={{ display: 'flex', gap: '0.6rem', width: '100%', justifyContent: 'center' }}>
              <Link
                className="btn ghost"
                to={`/products/${type}`}
                style={{ flex: 1, justifyContent: 'center' }}
              >
                Issue history
              </Link>
              <Link
                className="btn primary"
                to={`/products/${type}/new`}
                style={{ flex: 1, justifyContent: 'center' }}
              >
                Create report
              </Link>
            </div>
          </div>
        ))}
      </section>
    </>
  );
}
