export interface Preferences {
  certifications: string[]
  restrictions: string[]
  allergens: {name: string; status: string}[]
  vegetarian: string
  vegAvoid: string[]
  porkDetails: string[]
  seaDetails: string[]
  taste: {flavors: string[]; familiar: string[]}
}
export function openSettings(root: HTMLElement, onFinish: (answers: Preferences) => void): void
