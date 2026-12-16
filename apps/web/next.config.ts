import type { NextConfig } from 'next';
import { loadEnvConfig } from '@next/env';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const rootDir = resolve(import.meta.dirname, '../../');
const globalEnvFile = resolve(
  rootDir,
  process.env.VERIDIT_ENV === 'test' ? '.env.global.test' : '.env.global.dev',
);

if (existsSync(globalEnvFile)) {
  process.loadEnvFile(globalEnvFile);
}
loadEnvConfig(rootDir);

const nextConfig: NextConfig = {/* config options here */};

export default nextConfig;
