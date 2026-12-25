// Shared region registry for Repository Town's independently loadable regional worlds.
// Existing Dubbo/Repository Town and Narromine remain in the main scene. Geurie is the first
// region loaded as its own page; future games can add an entry here and their own region page.
export const REGIONS = Object.freeze([
  Object.freeze({ id: 'town', name: 'Repository Town · Dubbo', short: 'Repository Town', kind: 'town', href: 'index.html', available: true,
    description: 'The walkable Repository Town and the country drive west to Narromine.' }),
  Object.freeze({ id: 'narromine', name: 'Narromine', short: 'Narromine', kind: 'town', href: 'index.html?region=narromine', available: true,
    description: 'Real NSW town geography, streets, railway and buildings on the Mitchell Highway.' }),
  Object.freeze({ id: 'geurie', name: 'Geurie · Lantern Road', short: 'Geurie', kind: 'adventure', href: 'geurie.html', available: true,
    description: 'A 3D Lantern Road adventure through Geurie village and Bald Hill Reserve.' }),
]);
export const regionById = (id) => REGIONS.find((r) => r.id === id) || null;
