// Creates a staff account and prints its one-time password (to be changed at first login).
//   DATABASE_URL=postgres://… npm run admin:create -- admin@example.org "Ime Prezime" admin
import pg from "pg";
import { createStaff, type Role } from "../src/server/auth.ts";

const [email, name, role = "admin"] = process.argv.slice(2);
if (!email || !name || !["editor", "reviewer", "admin"].includes(role)) {
  console.error('Usage: npm run admin:create -- <email> "<name>" [editor|reviewer|admin]');
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("Set DATABASE_URL.");
  process.exit(1);
}
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
try {
  const { password } = await createStaff(pool, null, { email, name, role: role as Role });
  console.log(`Created ${role} ${email.toLowerCase()}.\nOne-time password: ${password}\nIt must be changed at first login.`);
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
