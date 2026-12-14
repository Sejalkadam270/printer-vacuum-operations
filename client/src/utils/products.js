// Product-model matching, same rule as the server (server/src/config/constants.js):
// case, extra spaces and the kind of dash (– — -) don't matter.

const modelKey = (name) => String(name || '').toLowerCase().replace(/[‐-―−-]/g, '-').replace(/\s*-\s*/g, ' - ').replace(/\s+/g, ' ').trim();

// The official model name if `name` is one of the section's products, else null.
export function matchModel(models, type, name) {
  const key = modelKey(name);
  return (models?.[type] || []).find((m) => modelKey(m) === key) || null;
}

// Which section a product name belongs to, or null.
export function sectionOf(models, name) {
  return Object.keys(models || {}).find((type) => matchModel(models, type, name)) || null;
}
