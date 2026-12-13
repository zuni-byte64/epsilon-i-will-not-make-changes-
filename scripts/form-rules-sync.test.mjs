import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// The browser validates with src/config/form-rules.json; the database validates
// with the copy embedded in the newest migration. They must be identical.
describe('frontend and database form rules', () => {
  it('the JSON embedded in the newest migration equals src/config/form-rules.json', () => {
    const rules = JSON.parse(readFileSync('src/config/form-rules.json', 'utf8'))
    const dir = 'supabase/migrations'
    const withRules = readdirSync(dir)
      .filter((f) => f.endsWith('.sql'))
      .sort()
      .map((f) => readFileSync(join(dir, f), 'utf8'))
      .filter((sql) => sql.includes('$form_rules$'))
    expect(withRules.length).toBeGreaterThan(0)
    const embedded = withRules.at(-1).split('$form_rules$')[1]
    expect(JSON.parse(embedded)).toEqual(rules)
  })
})
