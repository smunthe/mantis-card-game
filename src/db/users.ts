import db from "./connection.js";

interface DbUser {
  id: number;
  email: string;
  password_hash: string;
  created_at: Date;
}

// Check whether a user with the given email already exists.
const existing = async (email: string): Promise<boolean> => {
  try {
    const user = await db.oneOrNone<{ id: number }>("SELECT id FROM users WHERE email = $1", [
      email,
    ]);
    return user !== null;
  } catch (error) {
    console.error("Error checking existing user:", error);
    return false;
  }
};

const create = async (email: string, passwordHash: string): Promise<DbUser> => {
  try {
    return await db.one<DbUser>(
      "INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING *",
      [email, passwordHash],
    );
  } catch (error) {
    console.error("Error creating user:", error);
    throw new Error("Could not create user");
  }
};

const findByEmail = async (email: string): Promise<DbUser> => {
  try {
    return await db.one<DbUser>("SELECT * FROM users WHERE email = $1", [email]);
  } catch (error) {
    console.error("Error finding user by email:", error);
    throw new Error("User not found");
  }
};

export default { existing, create, findByEmail };
