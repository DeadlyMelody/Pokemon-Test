import { migrate } from './db.js';
import { seedLocalSpecies } from './pokeapi.js';
await migrate();
console.log('migrations applied, seeded', await seedLocalSpecies(), 'species');
process.exit(0);
