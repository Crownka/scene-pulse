import { describe, expect, it } from 'vitest';
import { buildPoolConfig, resolveSslConfig } from '../src/db/index.js';

describe('database SSL configuration (local Postgres vs Neon)', () => {
  it('disables SSL automatically for local Docker PostgreSQL URLs', () => {
    const ssl = resolveSslConfig(
      'postgresql://scene_pulse:scene_pulse@localhost:5432/scene_pulse',
      { sslMode: 'auto' },
    );
    expect(ssl).toBe(false);
  });

  it('enables SSL automatically for Neon hostnames and sslmode=require URLs', () => {
    const neonSsl = resolveSslConfig(
      'postgresql://user:pass@ep-cool-rain-123456.us-east-2.aws.neon.tech/neondb',
      { sslMode: 'auto' },
    );
    expect(neonSsl).toEqual({ rejectUnauthorized: true });

    const requireSsl = resolveSslConfig(
      'postgresql://user:pass@db.example.com:5432/app?sslmode=require',
      { sslMode: 'auto' },
    );
    expect(requireSsl).toEqual({ rejectUnauthorized: true });
  });

  it('respects explicit sslMode and rejectUnauthorized overrides', () => {
    const forcedOn = resolveSslConfig(
      'postgresql://scene_pulse:scene_pulse@localhost:5432/scene_pulse',
      { sslMode: 'true', rejectUnauthorized: false },
    );
    expect(forcedOn).toEqual({ rejectUnauthorized: false });

    const forcedOff = resolveSslConfig(
      'postgresql://user:pass@ep-cool-rain-123456.us-east-2.aws.neon.tech/neondb?sslmode=require',
      { sslMode: 'false' },
    );
    expect(forcedOff).toBe(false);
  });

  it('builds PoolConfig cleanly and fails fast when DATABASE_URL is missing', () => {
    const cfg = buildPoolConfig({
      connectionString:
        'postgresql://user:pass@ep-demo.us-east-2.aws.neon.tech/neondb?sslmode=require',
      sslMode: 'auto',
      maxConnections: 5,
    });
    expect(cfg.max).toBe(5);
    expect(cfg.ssl).toEqual({ rejectUnauthorized: true });

    expect(() => buildPoolConfig({ connectionString: '' })).toThrow(/DATABASE_URL/);
  });
});
