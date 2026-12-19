import type { SwordApi } from '../shared/ipc';

declare global {
  interface Window {
    sword: SwordApi;
  }
}

export {};
