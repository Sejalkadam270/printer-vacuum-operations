import { Link } from 'react-router-dom';
import ProductImage from '../components/ProductImage.jsx';
import { PRODUCT_LABELS } from '../utils/format.js';

export default function ProductSelect() {
  return (
    <>
      <h1>Select product</h1>
      <section className="product-grid">
        {Object.entries(PRODUCT_LABELS).map(([type, label]) => (
          <div className="card product-pick" key={type}>
            <ProductImage type={type} size={120} />
            <h2>{label}</h2>
            <div className="actions">
              <Link className="btn ghost" to={`/products/${type}`}>Issue history</Link>
              <Link className="btn primary" to={`/products/${type}/new`}>Create report</Link>
            </div>
          </div>
        ))}
      </section>
    </>
  );
}
