import { migrate } from './db.js';
import { seedLocalSpecies, syncAllSpecies } from './pokeapi.js';
await migrate();
await seedLocalSpecies();
await syncAllSpecies();
process.exit(0);
