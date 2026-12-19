// App-wide state: signed-in user, lookup data (categories, fields, stages…), badge counts.
export const store = {
  user: null,
  meta: null,
  counts: { open_leads: 0, low_stock: 0, alerts: [] },
};

export const can = (perm) => !!store.user?.permissions?.includes(perm);
export const canAny = (...perms) => perms.some(can);

export const meta = {
  stage: (id) => store.meta?.stages.find(s => +s.id === +id),
  category: (id) => store.meta?.categories.find(c => +c.id === +id),
  collection: (id) => store.meta?.collections.find(c => +c.id === +id),
  fields: (section, collectionId) => (store.meta?.fields || []).filter(f =>
    f.section === section && +f.is_active && (!f.collection_id || +f.collection_id === +collectionId)),
  setting: (k, d = '') => store.meta?.settings?.[k] ?? d,
};
