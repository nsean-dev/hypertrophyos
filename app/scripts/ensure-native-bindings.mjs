#!/usr/bin/env node
// Self-heal for the recurring "Cannot find native binding …" preview/build crash.
//
// Root cause: this repo's app/node_modules is shared between Windows (needs the win32 native
// bindings, for `npm run dev`/preview) and WSL (needs the linux bindings, for the dispatcher's
// test + build gates). Any `npm install` from either OS reconciles each package's optional
// platform dependency to THAT platform and prunes the other OS's binding — so whichever side ran
// npm last leaves the other side broken. This has recurred more than once (see PROGRESS.md); an
// earlier narrower fix scoped to only `@rolldown/*` (commit 839e754) was lost when its branch was
// retired during a worktree consolidation and never reached master, so a later `npm install` from
// Windows pruned the linux `@rolldown`, `@oxlint`, and `lightningcss` bindings the dispatcher's
// WSL-side build gate needs.
//
// This script restores any MISSING platform binding for the packages below by downloading its
// exact-version tarball (`npm pack`) and extracting it in place. It never runs `npm install`, so
// it adds a binding without pruning the other platform's. Wired as `predev`, it heals before every
// preview. Safe to run anytime; a no-op when every binding already exists.

import { existsSync, readFileSync, readdirSync, rmSync, renameSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const APP = join(dirname(fileURLToPath(import.meta.url)), '..')

// Each entry: the platform-binding package's own directory, its parent dir (where `npm pack` runs
// and the extracted tarball's `package/` folder gets renamed into place), and the version to pull
// (read from the named host package's own installed package.json).
const BINDING_GROUPS = [
  {
    hostPackage: 'rolldown',
    parentDir: join(APP, 'node_modules', '@rolldown'),
    packages: ['@rolldown/binding-win32-x64-msvc', '@rolldown/binding-linux-x64-gnu'],
  },
  {
    hostPackage: 'lightningcss',
    parentDir: join(APP, 'node_modules'),
    packages: ['lightningcss-win32-x64-msvc', 'lightningcss-linux-x64-gnu'],
  },
  {
    hostPackage: 'oxlint',
    parentDir: join(APP, 'node_modules', '@oxlint'),
    packages: ['@oxlint/binding-win32-x64-msvc', '@oxlint/binding-linux-x64-gnu'],
  },
]

function packageDirName(pkgName) {
  // "@rolldown/binding-win32-x64-msvc" -> "binding-win32-x64-msvc"; "lightningcss-linux-x64-gnu" -> itself.
  const slash = pkgName.lastIndexOf('/')
  return slash === -1 ? pkgName : pkgName.slice(slash + 1)
}

function hostVersion(hostPackage) {
  const pkg = JSON.parse(readFileSync(join(APP, 'node_modules', hostPackage, 'package.json'), 'utf8'))
  return pkg.version
}

function hasNode(dir) {
  return existsSync(dir) && readdirSync(dir).some((f) => f.endsWith('.node'))
}

function restore(pkgName, dir, parentDir, version) {
  console.log(`[ensure-native-bindings] restoring ${pkgName}@${version} …`)
  // Prefer npm's JS CLI when this is running under an npm lifecycle. On Windows, execFileSync
  // cannot launch a .cmd shim directly (spawnSync EINVAL), so use cmd.exe only as a fallback.
  // Package names and versions come from this fixed table and installed package metadata.
  const npmArgs = ['pack', `${pkgName}@${version}`, '--silent']
  const npmExecPath = process.env.npm_execpath
  const npmCommand = npmExecPath
    ? { command: process.execPath, args: [npmExecPath, ...npmArgs] }
    : process.platform === 'win32'
      ? { command: process.env.ComSpec ?? 'cmd.exe', args: ['/d', '/c', 'npm.cmd', ...npmArgs] }
      : { command: 'npm', args: npmArgs }
  const out = execFileSync(npmCommand.command, npmCommand.args, {
    cwd: parentDir,
    encoding: 'utf8',
  }).trim()
  const tgz = out.split('\n').pop().trim()
  execFileSync('tar', ['-xzf', tgz], { cwd: parentDir })
  rmSync(dir, { recursive: true, force: true })
  renameSync(join(parentDir, 'package'), dir)
  rmSync(join(parentDir, tgz), { force: true })
  console.log(`[ensure-native-bindings] restored ${packageDirName(pkgName)}`)
}

let restored = 0
for (const { hostPackage, parentDir, packages } of BINDING_GROUPS) {
  let version = null
  for (const pkgName of packages) {
    const dir = join(parentDir, packageDirName(pkgName))
    if (hasNode(dir)) continue
    try {
      version ??= hostVersion(hostPackage)
      restore(pkgName, dir, parentDir, version)
      restored++
    } catch (err) {
      console.error(`[ensure-native-bindings] could not restore ${pkgName}: ${err.message}`)
      // Only fatal if the CURRENT platform's binding is the missing one — otherwise let it slide
      // (e.g. can't restore the linux binding from Windows offline; the dispatcher heals its own,
      // and oxlint's linux binding has long been an accepted gap: the dispatcher gate is
      // test+build only, lint is documented as environmentally unavailable there).
      const isCurrent =
        (process.platform === 'win32' && dir.includes('win32')) ||
        (process.platform === 'linux' && dir.includes('linux'))
      if (isCurrent && hostPackage !== 'oxlint') process.exit(1)
    }
  }
}
if (restored === 0) console.log('[ensure-native-bindings] every binding present — nothing to do')
