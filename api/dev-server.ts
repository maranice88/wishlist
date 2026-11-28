// Local backend for development: in-memory DynamoDB + the real Lambda handler on http://localhost:8787.
// Login codes are printed to this console instead of emailed. Photo uploads need a real S3 bucket, so they won't work locally.
// Run: npm run dev   (then in ../web: VITE_BACKEND=http://localhost:8787 npm run dev)
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { DynamoDBClient, CreateTableCommand } from '@aws-sdk/client-dynamodb';

const require = createRequire(import.meta.url);
const dynalite = require('dynalite');
const DB_PORT = 4567;
const PORT = Number(process.env.PORT || 8787);

await new Promise<void>((r) => dynalite({ createTableMs: 0 }).listen(DB_PORT, r));
Object.assign(process.env, {
  DYNAMODB_ENDPOINT: `http://localhost:${DB_PORT}`, TABLE_NAME: 'wishlist', PHOTOS_BUCKET: 'local-photos',
  JWT_SECRET: 'local-dev-secret', DEV_LOG_CODES: '1', APP_URL: 'http://localhost:5173',
  ADMIN_EMAILS: process.env.ADMIN_EMAILS || 'admin@example.com',
});
await new DynamoDBClient({ endpoint: process.env.DYNAMODB_ENDPOINT, region: 'local', credentials: { accessKeyId: 'x', secretAccessKey: 'x' } }).send(new CreateTableCommand({
  TableName: 'wishlist', BillingMode: 'PAY_PER_REQUEST',
  AttributeDefinitions: [{ AttributeName: 'pk', AttributeType: 'S' }, { AttributeName: 'sk', AttributeType: 'S' }],
  KeySchema: [{ AttributeName: 'pk', KeyType: 'HASH' }, { AttributeName: 'sk', KeyType: 'RANGE' }],
}));
const { handler } = await import('./src/handler.ts');

createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const url = new URL(req.url || '/', 'http://localhost');
  const r: any = await handler({
    rawPath: url.pathname, requestContext: { http: { method: req.method || 'GET' } } as any,
    headers: req.headers as Record<string, string>, body: chunks.length ? Buffer.concat(chunks).toString() : undefined,
    queryStringParameters: Object.fromEntries(url.searchParams),
  } as any);
  res.writeHead(r.statusCode, r.headers);
  res.end(r.body);
}).listen(PORT, () => console.log(`API on http://localhost:${PORT} — admin: ${process.env.ADMIN_EMAILS}`));
