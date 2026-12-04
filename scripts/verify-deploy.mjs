import {readFileSync,readdirSync,existsSync} from 'node:fs'
import {join} from 'node:path'

const base='/vocabulary-lab/'
const html=readFileSync('dist/index.html','utf8')
const manifest=JSON.parse(readFileSync('dist/manifest.webmanifest','utf8'))
const registration=existsSync('dist/registerSW.js')?readFileSync('dist/registerSW.js','utf8'):''
const worker=readFileSync('dist/sw.js','utf8')
const js=readdirSync('dist/assets').filter(name=>name.endsWith('.js')).map(name=>readFileSync(join('dist/assets',name),'utf8')).join('\n')
const iconDimensions=size=>{
  const png=readFileSync(`dist/icon-${size}.png`)
  return png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&png.readUInt32BE(16)===size&&png.readUInt32BE(20)===size
}
const checks={
  htmlAssets:html.includes(`${base}assets/`),
  htmlManifest:html.includes(`${base}manifest.webmanifest`),
  htmlIcon:html.includes(`${base}icon.svg`),
  htmlAppleIcon:html.includes(`${base}icon-192.png`),
  pwaStart:manifest.start_url===base,
  pwaScope:manifest.scope===base,
  pwaLanguage:manifest.lang==='zh-TW',
  pwaIcons:[192,512].every(size=>manifest.icons?.some(icon=>icon.src===`${base}icon-${size}.png`&&icon.sizes===`${size}x${size}`)&&iconDimensions(size)),
  pwaSvgIcon:manifest.icons?.some(icon=>icon.src===`${base}icon.svg`),
  serviceWorkerRegistration:registration.includes(`register('${base}sw.js', { scope: '${base}' })`)||js.includes(`"${base}sw.js",{scope:"${base}"`),
  offlineShell:['index.html','icon.svg','icon-192.png','icon-512.png','manifest.webmanifest'].every(name=>worker.includes(`url:"${name}"`)),
  offlineNavigation:worker.includes(`createHandlerBoundToURL("${base}index.html")`),
  noMockWords:!js.includes('mock:invoice')&&!js.includes('Mock article'),
  noEmbeddedAccessToken:!/ya29\.[A-Za-z0-9_-]{20,}/.test(js)&&!/"refresh_token"\s*:/.test(js),
  noEagerOAuthScript:!html.includes('accounts.google.com/gsi/client'),
}
const failed=Object.entries(checks).filter(([,ok])=>!ok).map(([name])=>name)
if(failed.length){console.error(`Deploy verification failed: ${failed.join(', ')}`);process.exitCode=1}else console.log(`Deploy verification passed (${Object.keys(checks).length} checks)`)
