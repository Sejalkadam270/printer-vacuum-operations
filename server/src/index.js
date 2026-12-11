import { config } from './config/env.js';
import { createApp } from './app.js';

createApp().listen(config.port, () => {
  console.log(`API running on http://localhost:${config.port} (data source: ${config.dataSource})`);
});
