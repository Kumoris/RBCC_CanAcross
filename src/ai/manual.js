// @ts-check
// Exact, whole-name fallback shared by the two catalogs and the staff card.
// More complicated clauses are left intact for a human to resolve.
/** @param {string} raw */
export function manualFragment(raw) {
  const value = raw.trim().toLowerCase().replace(/[。.!！]$/, '').trim()
  const allergy = /^(?:i(?:['’]m| am) )?allergic to |过敏$| allergy$/.test(value) &&
    !/(?:并不|不|没|没有|无)过敏$|^no .* allergy$/.test(value)
  if (!allergy && /过敏$| allergy$/.test(value)) return { name: '', allergy }
  const name = value
    .replace(/^(?:i(?:['’]m| am) )?allergic to |^(?:i don['’]t eat |no |avoid |(?:我)?(?:不吃|不要|避免|避开|不含|不能使用))/, '')
    .replace(/^(?:我)?对(?=.+过敏$)/, '').replace(/(?:过敏| allergy)$/, '').trim()
  return { name, allergy }
}
