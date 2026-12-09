import pg from 'pg';
import type { TestProject } from 'vitest/node';
import { migrate } from '../src/migrate';

/**
 * Creates a fresh database on a real Postgres 17 for this run and migrates it.
 * TEST_PG_URL points at a server where the user can create databases (see README: docker run ... pgvector/pgvector:pg17).
 */
export default async function setup(project: TestProject) {
  const base = process.env.TEST_PG_URL ?? 'postgres://akili_owner:ownerpw@localhost:55432/postgres';
  const name = `akili_test_${Date.now().toString(36)}`;
  const admin = new pg.Client({ connectionString: base });
  await admin.connect();
  await admin.query(`create database ${name}`);
  await admin.end();
  const url = new URL(base);
  url.pathname = `/${name}`;
  const ownerUrl = url.toString();
  await migrate(ownerUrl, 'test-app-pw', () => {});
  const appUrl = new URL(ownerUrl);
  appUrl.username = 'akili_app';
  appUrl.password = 'test-app-pw';
  project.provide('ownerUrl', ownerUrl);
  project.provide('appUrl', appUrl.toString());
  return async () => {
    const c = new pg.Client({ connectionString: base });
    await c.connect();
    await c.query(`drop database if exists ${name} with (force)`);
    await c.end();
  };
}

declare module 'vitest' {
  export interface ProvidedContext {
    ownerUrl: string;
    appUrl: string;
  }
}
