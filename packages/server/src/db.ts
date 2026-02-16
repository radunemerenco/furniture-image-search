import { MongoClient } from 'mongodb';
import type { Db, Collection } from 'mongodb';
import type { Product } from './types.js';
import { AppError } from './errors.js';

let client: MongoClient | null = null;
let db: Db | null = null;

/**
 * Connect to MongoDB. Called once at server startup.
 * The connection string is read from the MONGODB_URI environment variable.
 */
export async function connectToDatabase(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI environment variable is not set.');
  }

  client = new MongoClient(uri);
  await client.connect();
  db = client.db();  // Uses the database name from the connection string
  console.log('[DB] Connected to MongoDB');
}

/**
 * Returns the products collection.
 * Throws CATALOG_UNAVAILABLE if the connection is not established.
 */
export function getProductsCollection(): Collection<Product> {
  if (!db) {
    throw new AppError('CATALOG_UNAVAILABLE', 'Catalog temporarily unavailable. Database not connected.');
  }
  return db.collection<Product>('products');
}

/**
 * Gracefully close the MongoDB connection.
 * Called on server shutdown.
 */
export async function disconnectFromDatabase(): Promise<void> {
  if (client) {
    await client.close();
    client = null;
    db = null;
    console.log('[DB] Disconnected from MongoDB');
  }
}
