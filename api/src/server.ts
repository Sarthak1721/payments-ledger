import { createApp } from './app.ts';
import { createPool } from './db/pool.ts';

const port = Number(process.env.PORT ?? 4100);
const app = createApp(createPool(process.env.DATABASE_URL));

app.listen(port, (error) => {
  if (error) {
    console.error(`Could not start on port ${port}: ${error.message}`);
    process.exit(1);
  }
  console.log(`API running at http://localhost:${port}`);
});
