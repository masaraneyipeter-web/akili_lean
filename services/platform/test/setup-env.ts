import { inject } from 'vitest';

process.env.DATABASE_URL = inject('appUrl');
process.env.OWNER_DATABASE_URL = inject('ownerUrl');
process.env.AKILI_SECRET_KEY = Buffer.alloc(32, 7).toString('base64');
process.env.COOKIE_SECURE = 'false';
process.env.AKILI_LLM_PROVIDER = 'scripted';
