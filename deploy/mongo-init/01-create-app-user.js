// Runs once, when the MongoDB volume is first created.
// The application gets its OWN user with readWrite on its database only (not root).
const dbName = process.env.MONGO_INITDB_DATABASE || 'campusconnect';
const user = process.env.MONGO_APP_USERNAME || 'campusconnect';
const pwd = process.env.MONGO_APP_PASSWORD;
if (!pwd) throw new Error('MONGO_APP_PASSWORD is required');
db.getSiblingDB(dbName).createUser({ user, pwd, roles: [{ role: 'readWrite', db: dbName }] });
print(`[init] created application user "${user}" with readWrite on "${dbName}"`);
