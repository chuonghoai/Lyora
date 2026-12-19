import { registerAs } from '@nestjs/config';

function resolveSynchronizeFlag(): boolean {
  const raw = process.env.DB_SYNCHRONIZE?.trim().toLowerCase();
  if (raw === 'true' || raw === '1') {
    return true;
  }
  if (raw === 'false' || raw === '0') {
    return false;
  }
  return (
    process.env.NODE_ENV === 'dev' || process.env.NODE_ENV === 'development'
  );
}

export default registerAs('database', () => ({
  url:
    process.env.DATABASE_URL ??
    'postgresql://postgres:postgres@localhost:5432/lyora_db',
  synchronize: resolveSynchronizeFlag(),
}));
