import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { previewCatalogEnv } from './demo.mjs'

describe('guest preview catalog configuration', () => {
  let root: string
  beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'guest-catalog-')) })
  afterEach(() => { rmSync(root, { recursive: true, force: true }) })

  it('keeps unconfigured checkouts usable and accepts a local database setting', () => {
    expect(previewCatalogEnv(root, {})).toBeUndefined()
    writeFileSync(join(root, '.env.local'), 'SUPABASE_DB_URL=\n')
    expect(previewCatalogEnv(root, {})).toBeUndefined()
    expect(previewCatalogEnv(root, { SUPABASE_DB_URL: 'test-server' })?.SUPABASE_DB_URL).toBe('test-server')
  })

  it('resolves a shared CA beside its connection file and forwards only database settings', () => {
    mkdirSync(join(root, 'shared'))
    writeFileSync(join(root, '.env.local'), 'CANACROSS_CATALOG_ENV_FILE=shared/.env.local\n')
    writeFileSync(join(root, 'shared/.env.local'),
      'SUPABASE_DB_URL=test-server\nSUPABASE_DB_CA_FILE=ca.crt\nLOCAL_MENU_ENABLED=1\n')
    expect(previewCatalogEnv(root, {})).toEqual({
      SUPABASE_DB_URL: 'test-server', SUPABASE_DB_CA_FILE: join(root, 'shared/ca.crt'),
    })
  })

  it('does not silently switch to bundled menus on a missing or invalid shared file', () => {
    const env = { CANACROSS_CATALOG_ENV_FILE: 'catalog.env' }
    expect(() => previewCatalogEnv(root, env)).toThrow()
    writeFileSync(join(root, 'catalog.env'), 'SUPABASE_DB_URL=\n')
    expect(() => previewCatalogEnv(root, env)).toThrow(/SUPABASE_DB_URL/)
  })
})
