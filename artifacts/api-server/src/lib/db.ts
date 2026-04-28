// Re-export the database client and table types from the workspace db package.
// This is just a thin convenience module so route files can import from
// "../lib/db" instead of repeating the workspace package name everywhere.
export * from "@workspace/db";
