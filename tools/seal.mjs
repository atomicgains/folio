// Set the documented Electron production switches before signing the bundle.
import { createPackage, getRawHeader } from '@electron/asar'
import { flipFuses, FuseVersion, FuseV1Options as V } from '@electron/fuses'
import { createHash } from 'node:crypto'
import path from 'node:path'
const [app] = process.argv.slice(2)
const archive = path.join(app, 'Contents', 'Resources', 'app.asar')
await createPackage('build/MacApp', archive)
const hash = createHash('sha256').update(getRawHeader(archive).headerString).digest('hex')
const binary = path.join(
  app,
  'Contents',
  'Frameworks',
  'Electron Framework.framework',
  'Versions',
  'A',
  'Electron Framework'
)
const count = await flipFuses(binary, {
  version: FuseVersion.V1,
  [V.RunAsNode]: false,
  [V.EnableNodeOptionsEnvironmentVariable]: false,
  [V.EnableNodeCliInspectArguments]: false,
  [V.EnableEmbeddedAsarIntegrityValidation]: true,
  [V.OnlyLoadAppFromAsar]: true,
  [V.GrantFileProtocolExtraPrivileges]: false,
})
if (count !== 1) throw Error('Unexpected number of Electron runtime configurations')
console.log(hash)
