/// <reference types="vite/client" />

interface Window {
  electronAPI?: {
    selectDirectory: () => Promise<string | null>;
  };
}
