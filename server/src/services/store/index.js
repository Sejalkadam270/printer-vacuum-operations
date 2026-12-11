import { config } from '../../config/env.js';
import { mockStore } from './mockStore.js';
import { zohoSheetStore } from './zohoSheetStore.js';

// Pick the data store from DATA_SOURCE (mock | zoho).
export const store = config.dataSource === 'zoho' ? zohoSheetStore : mockStore;
