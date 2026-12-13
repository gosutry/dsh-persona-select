import * as core from './index.js';

/**
 * 核心实例只挂一份，由 picker / settings 两个组件共同持有。
 * 卸载立即开始（不等“空闲期”），但下一次挂载会排在卸载完成之后——
 * 这样不会出现两份核心同时往存活 agent 的 scoped 层里注册同名段。
 */
let handle = null;
let disposing = null;
const owners = new Set();

function rootOf(ctx) {
  // cordis 4 起，子上下文上读取未注入的 `ctx.root` 会抛
  // "cannot get property \"root\" without inject"；`ctx.parent` 也早已不是上下文属性。
  // 稳定的上溯路径是 fiber.parent（根 fiber 的 parent 就是根上下文本身），
  // 这样无论插件行挂在哪一层，核心都只挂到根上。
  let current = ctx;
  try {
    let guard = 0;
    while (current !== null && current !== undefined && guard < 64) {
      const fiber = current.fiber;
      if (!fiber || !fiber.parent || fiber.parent.fiber === fiber) break;
      current = fiber.parent;
      guard += 1;
    }
  } catch {
    return ctx;
  }
  return current === undefined ? ctx : current;
}

function beginDispose() {
  if (disposing !== null || handle === null) return;
  const current = handle;
  handle = null;
  let pending;
  try {
    pending = current.dispose();
  } catch {
    disposing = null;
    return;
  }
  const running = Promise.resolve(pending).catch(() => {});
  disposing = running;
  running.then(() => {
    if (disposing === running) disposing = null;
  });
}

function mount(root) {
  if (handle !== null || owners.size === 0) return;
  handle = root.plugin(core);
}

export function acquireCore(ctx) {
  owners.add(ctx);
  try {
    ctx.effect(() => () => {
      owners.delete(ctx);
      if (owners.size === 0) beginDispose();
    }, 'persona-select: core owner');
  } catch {
  }
  if (handle !== null) return;
  const root = rootOf(ctx);
  if (disposing === null) {
    mount(root);
    return;
  }
  // 上一次卸载还没结束：等它收完再挂。
  disposing.then(() => mount(root));
}
