import type { Persona } from '../profile/persona'
import userData from '../data/users.json'

export const users = userData as Persona[]

// Legacy callers share the original demonstration data. The live feed uses
// discoverInput() and never queries the old single-dish catalog.
export { discover, dishes, restaurants } from '../discover/guide'
