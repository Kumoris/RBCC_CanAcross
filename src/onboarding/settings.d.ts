export type Settings = Record<string, unknown>
export function openSettings(root: HTMLElement, initial: Settings, onFinish: (answers: Settings) => boolean, onCancel?: () => void): void
