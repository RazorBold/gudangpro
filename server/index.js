import { openDb } from './db.js';
import { createApp } from './app.js';

const db = await openDb();
const port = process.env.PORT || 3000;
createApp(db).listen(port, () => console.log(`GudangPro berjalan di port ${port}`));
