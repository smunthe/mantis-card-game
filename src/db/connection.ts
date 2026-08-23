import pgPromise from "pg-promise";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not set in your .env file");
}

const pgp = pgPromise();
//const db = pgp(process.env.DATABASE_URL);
const connection = pgp({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : false,
});

export default connection;
