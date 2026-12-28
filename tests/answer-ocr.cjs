// Raster-only answer tables. Pass actual recognition output to the production parser.
const fs=require('node:fs'),assert=require('node:assert/strict')
const {createWorker}=require('tesseract.js')
const {createCanvas,GlobalFonts}=require('@napi-rs/canvas')
const fonts=require('node:path').dirname(require.resolve('pdfjs-dist/package.json'))+'/standard_fonts/'
for(const style of ['Regular','Bold'])assert(GlobalFonts.registerFromPath(fonts+'LiberationSans-'+style+'.ttf','Exam'+style))
const html=fs.readFileSync('index.html','utf8')
const {parse,readKeyGrid}=Function('document',html.slice(html.indexOf('const nums=s=>'),html.indexOf('async function recognize('))+';return {parse:parseAnswer,readKeyGrid}')({createElement:()=>createCanvas(1,1)})
async function main(){
 const worker=await createWorker('eng',1,{langPath:process.cwd(),cacheMethod:'none'})
 try{
  await worker.setParameters({tessedit_char_whitelist:'0123456789 ,.',tessedit_pageseg_mode:'6',preserve_interword_spaces:'1'})
  let count=0,retries=0
  for(const n of [20,25,30,45])for(const style of ['Regular','Bold']){
   const answers=Array.from({length:n},(_,i)=>String(n===30&&i>=21?10+7*i:1+(7*i+n+count)%5))
   const c=createCanvas(1220,80+72*n/5),g=c.getContext('2d')
   g.fillStyle='white';g.fillRect(0,0,c.width,c.height)
   g.font='38px Exam'+style
   answers.forEach((v,i)=>{
    const x=50+i%5*235,y=80+72*Math.floor(i/5)
    g.fillStyle='#383838';g.fillText(String(i+1),x,y)
    g.fillStyle='black';g.fillText(v,x+90,y)
   })
   const {data}=await worker.recognize(c.toBuffer('image/png'))
   const retry=await readKeyGrid({recognize:canvas=>worker.recognize(canvas.toBuffer('image/png'))},c,data.text,n,()=>false)
   if(retry)retries++
   assert.notEqual(retry,null)
   const [result]=parse(retry||data.text,n,{ocr:true})
   assert.deepEqual(result,answers,n+' '+style+'\n'+data.text)
   count+=n
   console.log('PASS',n,style)
  }
  const bad='1 4 2 2 3 1 4 5 5 2 6 3 7 4 7 3'
  for(const text of [bad,bad.slice(0,-3)+'8 1']){
   const mock={recognize:async()=>({data:{text}})}
   assert.equal(await readKeyGrid(mock,createCanvas(100,100),bad,8,()=>false),null)
  }
  console.log('OCR answers',count,'retries',retries)
 }finally{await worker.terminate()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
