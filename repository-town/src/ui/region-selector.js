// Region selector shared by the main Repository Town page and independently loaded regions.
import { REGIONS } from '../world/regions.js';

export function mountRegionSelector(select, { current = 'town', onSelect = null, navigate = true } = {}) {
  if (!select) return null;
  select.innerHTML = REGIONS.map((r) => `<option value="${r.id}">${r.name}</option>`).join('');
  select.value = current;
  select.setAttribute('aria-label', 'Choose a region or game world');
  if (select.dataset.regionMounted === 'true') return { current, regions: REGIONS };
  select.dataset.regionMounted = 'true';
  select.addEventListener('change', () => {
    const id = select.value, region = REGIONS.find((r) => r.id === id);
    if (!region) { select.value = current; return; }
    if (onSelect) {
      const handled = onSelect(id, region);
      if (handled === false) { select.value = current; return; }
      if (handled === true) return;
    }
    if (navigate && region.href) window.location.href = region.href;
  });
  return { current, regions: REGIONS };
}
