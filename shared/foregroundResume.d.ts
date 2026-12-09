export function bindForegroundResume(callback: (state: {hiddenFor: number; reason: string; persisted: boolean}) => void, options?: {immediate?: boolean}): () => void;
