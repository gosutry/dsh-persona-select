import { acquireCore } from 'dsh-persona-select/core/owner';

export const inject = [];

export function apply(ctx) {
  acquireCore(ctx);
}
