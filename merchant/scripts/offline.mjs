// Package Vite's production output. Do not package any browser data.
import { readdirSync,readFileSync,writeFileSync } from 'node:fs'
import { extname } from 'node:path'
import assert from 'node:assert/strict'
const mime={'.webp':'image/webp','.svg':'image/svg+xml','.jpg':'image/jpeg','.wav':'audio/wav','.woff2':'font/woff2'}
const read=name=>readFileSync('dist'+name,'utf8')
function url(name){
  const type=mime[extname(name)]
  assert.ok(type,name)
  return 'data:'+type+';base64,'+readFileSync('dist'+name).toString('base64')
}
const assets={'/canacross-map.svg':url('/canacross-map.svg')}
for(const dir of ['/audio/','/images/']){
  for(const name of readdirSync('dist'+dir)){
    if(name!=='canton-tower-dining.jpg'&&!name.startsWith('.')&&mime[extname(name)])assets[dir+name]=url(dir+name)
  }
}
const page=read('/index.html')
const icon=assets['/canacross-map.svg']
const built=page.replace('/canacross-map.svg',icon)
  .replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g,(_,file)=>{
    const css=read(file).replace(/url\(["']?(\/[^)"']+)["']?\)/g,(_,file)=>'url("'+url(file)+'")')
    return '<style>'+css+'</style>'
  })
  .replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g,(_,file)=>{
    return '<script type="module">window.merchantAssets='+JSON.stringify(assets)+';\n'+read(file).replaceAll('</script','<\\/script')+'</script>'
  })
assert.ok(built.includes('window.merchantAssets=') && built.includes('<style>'))
writeFileSync('CanAcross-Merchant.html',built)
console.log('Built CanAcross-Merchant.html ('+(Buffer.byteLength(built)/1048576).toFixed(1)+' MiB)')
