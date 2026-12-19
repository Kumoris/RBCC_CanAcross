import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
const { connectionOptions } = createRequire(import.meta.url)('./connection.cjs')
const uri = 'postgresql://postgres.example:p%40ss%23word@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres'

describe('Server database configuration', () => {
  it('decodes credentials and keeps TLS verification on even with sslmode parameters', () => {
    const options=connectionOptions({SUPABASE_DB_URL:uri+'?sslmode=disable'})
    expect(options).toMatchObject({ssl:{rejectUnauthorized:true}, password:'p@ss#word', port:5432})
    expect(options.connectionString).toBeUndefined()
  })
  it('allows an explicit loopback Postgres test without a certificate', () => {
    const options=connectionOptions({SUPABASE_DB_URL:'postgres://test:example@127.0.0.1:5435/test'})
    expect(options).toMatchObject({ssl:false,host:'127.0.0.1',port:5435})
  })
  it('uses a multiline Railway CA in preference to a developer file', () => {
    for (const value of ['one\ntwo','one\\ntwo']) {
      expect(connectionOptions({SUPABASE_DB_URL:uri, SUPABASE_DB_CA_FILE:'/missing', SUPABASE_DB_CA_PEM:value}).ssl)
        .toEqual({rejectUnauthorized:true,ca:'one\ntwo'})
    }
  })
  it.each(['',uri.replace('5432','6543'),uri.replace('.com:', '.com.other.net:'),
    uri.replace('p%40ss%23word','[YOUR-PASSWORD]'),uri.replace('p%40ss%23word','secret%xx')])(
    'rejects invalid targets without echoing credentials (case %#)', value => {
      expect(()=>connectionOptions({SUPABASE_DB_URL:value})).toThrow(/^(Set |Expected |Use |Invalid )/)
    })
})
