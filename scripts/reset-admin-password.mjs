import bcrypt from "bcryptjs";

const password = "admin123";
const hash = bcrypt.hashSync(password, 10);
console.log("New bcrypt hash for 'admin123':", hash);

// Verify it works
const match = bcrypt.compareSync(password, hash);
console.log("Verification (should be true):", match);

// Also verify the existing hash from the database
const existingHash = "$2a$10$7.B0uo8GTJxRemdaw22U/ObOnzax/UoQZM8KT1h43IMYfbRMGJ0QO";
const existingMatch = bcrypt.compareSync(password, existingHash);
console.log("Existing hash matches 'admin123' (should be true):", existingMatch);
