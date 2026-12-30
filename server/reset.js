import { credentials, tx } from './db.js'
tx(() => credentials(true))
console.log('New owner and family credentials are in FIRST-ACCESS.txt in your data directory.')
