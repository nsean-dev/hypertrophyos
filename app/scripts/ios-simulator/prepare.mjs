// Adds a disposable XCTest UI target and fixture to an already synced native project.
// cleanup restores the exact project/config bytes, so release archives use production assets.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { build } from 'vite'
import react from '@vitejs/plugin-react'

const app = fileURLToPath(new URL('../../', import.meta.url))
const ios = join(app, 'ios/App')
const project = join(ios, 'App.xcodeproj/project.pbxproj')
const config = join(ios, 'App/capacitor.config.json')
const state = join(ios, 'build/simulator-verification-originals.json')
const schemeDir = join(ios, 'App.xcodeproj/xcshareddata/xcschemes')
const scheme = join(schemeDir, 'SimulatorVerification.xcscheme')
if (process.argv.includes('--cleanup')) {
  if (existsSync(state)) {
    const originals = JSON.parse(readFileSync(state, 'utf8'))
    writeFileSync(project, originals.project)
    writeFileSync(config, originals.config)
    rmSync(scheme, { force: true })
    rmSync(join(ios, 'App/public/verification'), { recursive: true, force: true })
    rmSync(state)
  }
} else {
  if (existsSync(state)) throw new Error('Run prepare.mjs --cleanup before preparing again')
  const originals = { project: readFileSync(project, 'utf8'), config: readFileSync(config, 'utf8') }
  mkdirSync(join(ios, 'build'), { recursive: true })
  writeFileSync(state, JSON.stringify(originals))
  const csp = readFileSync(join(app, 'dist/index.html'), 'utf8').match(/<meta http-equiv="Content-Security-Policy"[^>]*>/)?.[0]
  if (!csp) throw new Error('Build production assets first; fixture must use production CSP')
  await build({
    configFile: false,
    root: fileURLToPath(new URL('./', import.meta.url)),
    base: './', publicDir: false,
    plugins: [react(), { name: 'production-csp', transformIndexHtml: html => html.replace('</head>', `${csp}</head>`) }],
    build: { target: 'esnext', outDir: join(ios, 'App/public/verification'), emptyOutDir: true },
  })
  const nativeConfig = JSON.parse(originals.config)
  nativeConfig.server = { ...nativeConfig.server, appStartPath: 'verification/index.html' }
  writeFileSync(config, JSON.stringify(nativeConfig, null, 2))

  // Fixed IDs live only in the disposable project; the app's existing targets are preserved.
  const id = n => `AABBCCDDEEFF0011223344${String(n).padStart(2, '0')}`
  const definitions = `
    ${id(1)} = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = ../../scripts/ios-simulator/SimulatorVerification.swift; sourceTree = SOURCE_ROOT; };
    ${id(2)} = {isa = PBXBuildFile; fileRef = ${id(1)}; };
    ${id(3)} = {isa = PBXSourcesBuildPhase; buildActionMask = 2147483647; files = (${id(2)},); runOnlyForDeploymentPostprocessing = 0; };
    ${id(4)} = {isa = PBXFrameworksBuildPhase; buildActionMask = 2147483647; files = (); runOnlyForDeploymentPostprocessing = 0; };
    ${id(5)} = {isa = PBXFileReference; explicitFileType = wrapper.cfbundle; path = SimulatorVerification.xctest; sourceTree = BUILT_PRODUCTS_DIR; };
    ${id(6)} = {isa = PBXContainerItemProxy; containerPortal = 504EC2FC1FED79650016851F; proxyType = 1; remoteGlobalIDString = 504EC3031FED79650016851F; remoteInfo = App; };
    ${id(7)} = {isa = PBXTargetDependency; target = 504EC3031FED79650016851F; targetProxy = ${id(6)}; };
    ${id(8)} = {isa = PBXNativeTarget; buildConfigurationList = ${id(9)}; buildPhases = (${id(3)}, ${id(4)},); buildRules = (); dependencies = (${id(7)},); name = SimulatorVerification; productName = SimulatorVerification; productReference = ${id(5)}; productType = "com.apple.product-type.bundle.ui-testing"; };
    ${id(9)} = {isa = XCConfigurationList; buildConfigurations = (${id(10)}, ${id(11)},); defaultConfigurationIsVisible = 0; defaultConfigurationName = Debug; };
    ${[10, 11].map((n, i) => `${id(n)} = {isa = XCBuildConfiguration; name = ${i ? 'Release' : 'Debug'}; buildSettings = {GENERATE_INFOPLIST_FILE = YES; PRODUCT_BUNDLE_IDENTIFIER = com.hypertrophyos.simulator-verification; PRODUCT_NAME = "$(TARGET_NAME)"; SWIFT_VERSION = 5.0; IPHONEOS_DEPLOYMENT_TARGET = 15.0; TARGETED_DEVICE_FAMILY = "1,2"; TEST_TARGET_NAME = App; SDKROOT = iphoneos; LD_RUNPATH_SEARCH_PATHS = ("$(inherited)", "@executable_path/Frameworks", "@loader_path/Frameworks",); }; };`).join('\n')}
  `
  let pbx = originals.project.replace('\t};\n\trootObject', `${definitions}\n\t};\n\trootObject`)
  pbx = pbx.replace('targets = (', `targets = (\n                ${id(8)},`)
  pbx = pbx.replace('TargetAttributes = {', `TargetAttributes = {\n                    ${id(8)} = {TestTargetID = 504EC3031FED79650016851F; };`)
  writeFileSync(project, pbx)
  mkdirSync(schemeDir, { recursive: true })
  const reference = `<BuildableReference BuildableIdentifier="primary" BlueprintIdentifier="${id(8)}" BuildableName="SimulatorVerification.xctest" BlueprintName="SimulatorVerification" ReferencedContainer="container:App.xcodeproj"/>`
  writeFileSync(scheme, `<?xml version="1.0" encoding="UTF-8"?><Scheme LastUpgradeVersion="1640" version="1.3"><BuildAction parallelizeBuildables="YES" buildImplicitDependencies="YES"><BuildActionEntries><BuildActionEntry buildForTesting="YES" buildForRunning="NO" buildForProfiling="NO" buildForArchiving="NO" buildForAnalyzing="NO">${reference}</BuildActionEntry></BuildActionEntries></BuildAction><TestAction buildConfiguration="Debug" shouldUseLaunchSchemeArgsEnv="YES"><Testables><TestableReference skipped="NO">${reference}</TestableReference></Testables></TestAction></Scheme>`)
  console.log('Prepared SimulatorVerification scheme with production CSP and real native plugins.')
}
