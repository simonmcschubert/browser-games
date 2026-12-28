import { accessSync, constants } from 'node:fs';
const card = () => { try { accessSync('/dev/dri/renderD128', constants.R_OK | constants.W_OK); return true; } catch { return false; } };
/** Chromium draws on the graphics card. GitHub's machine has none, there the processor draws. CI=1 does the same here. */
export const graphics = ['--ignore-gpu-blocklist', ...(!process.env.CI && card() ? ['--use-angle=vulkan', '--enable-features=Vulkan'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])];
