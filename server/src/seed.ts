import { migrate } from './db.js';
import { seedLocalSpecies } from './pokeapi.js';
await migrate();
console.log('seeded', await seedLocalSpecies(), 'species (local fallback set)');
process.exit(0);
