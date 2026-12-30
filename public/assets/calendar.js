import {$,$$,datePlus,dateText,count,icon,state} from './core.js'

const iso = date => date.toISOString().slice(0,10)
const monthOf = day => day.slice(0,7)+'-01'
function offsetMonth(day,n){
 const date=new Date(monthOf(day))
 date.setUTCMonth(date.getUTCMonth()+n)
 return iso(date)
}
const daysBetween=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000)
const firstOfWeek = isoDay => (new Date(isoDay).getUTCDay()+6)%7
const monthTitle = day => new Date(day).toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'})

// Keep tentative selections local until Apply. A nested dialog lets a guest adjust
// the dates from an existing reservation without dismissing its details.
export function calendar({arrival,departure,focus='arrival',onApply,stayLength=0}){
 const el=document.createElement('dialog')
 el.className='picker'
 el.setAttribute('aria-labelledby','picker-title')
 const mobile=matchMedia('(max-width: 710px)')
 const today=state.today, range=!!departure
 const lastArrival=datePlus(today,370)
 let start=arrival<today?today:arrival, end=departure,editing=range?focus:'arrival'
 let month=monthOf(editing==='arrival'?start:end)
 let hover=null
 const period=()=>range?daysBetween(start,end):stayLength
 const earliest=()=>editing==='arrival'?today:datePlus(start,1)
 const latest=()=>editing==='arrival'?lastArrival:datePlus(start,30)
 const title=range?'Select your stay':stayLength?'Choose check-in':'Choose a date'
 el.innerHTML=`<div class="picker-title"><h2 id="picker-title">${title}</h2><button class="round" aria-label="Close calendar" data-dismiss>${icon('x')}</button></div>
 <div class="chosen"></div><div class="months"></div><div class="picker-bottom">
 <button class="link" data-reset>Reset</button><span aria-live="polite"></span><button class="primary" data-apply>Apply dates ${icon('arrow-right',18)}</button></div>`
 document.body.append(el)
 const months=$('.months',el)
 function grid(first){
   const n=daysBetween(first,offsetMonth(first,1))
   const pad=firstOfWeek(first)
   let days='<div></div>'.repeat(pad)
   for(let i=0;i<n;i++){
     const date=datePlus(first,i)
     const disabled=date<earliest()||date>latest()
     const todayAttr=date===today?'aria-current="date"':''
     days+=`<div class="day"><button type="button" data-date="${date}" aria-label="${dateText(date)}" ${todayAttr} ${disabled?'disabled':''}>${i+1}</button></div>`
   }
   return `<section><h3>${monthTitle(first)}</h3><div class="days">${['Mo','Tu','We','Th','Fr','Sa','Su'].map(d=>`<small>${d}</small>`).join('')}${days}</div></section>`
 }
 function highlight(){
   const to=hover||end
   for(const btn of $$('[data-date]',el)){
     const date=btn.dataset.date
     const first=date===start,last=range&&date===to
     const within=range&&date>start&&date<to
     btn.parentNode.className='day'+(first?' first':'')+(last?' last':'')+(within?' inside':'')+(range&&to&&to>start?' spanning':'')
     btn.setAttribute('aria-pressed',String(first||last))
   }
 }
 function paint(){
   const summary=(caption,key,date)=>`<button data-edit="${key}" class="choice ${key===editing?'editing':''}">${icon('calendar-days',20)}<span><small>${caption}</small>${date?dateText(date):'Select date'}</span></button>`
   $('.chosen',el).innerHTML=summary(range||stayLength?'Check-in':'Date','arrival',start)+(range?icon('arrow-right',18)+summary('Check-out','departure',end):'')
   $('.picker-bottom span',el).textContent=range&&!end?'Select check-out':period()?count(period(),'night'):''
   $('[data-apply]',el).disabled=range&&!end
   const prevDisabled=month<=monthOf(earliest())
   const nextDisabled=offsetMonth(month,mobile.matches?0:1)>=monthOf(latest())
   months.innerHTML=`<button class="round" aria-label="Previous month" data-month="-1" ${prevDisabled?'disabled':''}>${icon('chevron-left')}</button>
   ${grid(month)}${mobile.matches?'':grid(offsetMonth(month,1))}
   <button class="round" aria-label="Next month" data-month="1" ${nextDisabled?'disabled':''}>${icon('chevron-right')}</button>`
   hover=null
   highlight()
 }
 function select(date){
   if(editing==='arrival'){
     start=date
     if(range){
       end=null
       editing='departure'
       if(datePlus(start,1)>=offsetMonth(month,mobile.matches?1:2))month=monthOf(datePlus(start,1))
     }
   }else{
     end=date
     editing='arrival'
   }
   paint()
   const target=editing==='departure'?$('[data-date]:not(:disabled)',el):$('[data-apply]',el)
   target?.focus({preventScroll:true})
 }
 el.onclick=e=>{
   const btn=e.target.closest('button')
   if(!btn){
     const r=el.getBoundingClientRect()
     if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)el.close()
     return
   }
   const data=btn.dataset
   if('dismiss' in data)el.close()
   if('apply' in data){
     el.close()
     onApply({arrival:start,...(range?{departure:end}:{})})
   }
   if('reset' in data){
     start=arrival;end=departure;month=monthOf(start);editing='arrival';paint()
   }
   if(data.edit){
     editing=data.edit
     month=monthOf(editing==='arrival'?start:end||datePlus(start,1))
     paint()
   }
   if(data.month){
     month=offsetMonth(month,Number(data.month));paint()
     $('[data-month="'+data.month+'"]',el)?.focus({preventScroll:true})
   }
   if(data.date)select(data.date)
 }
 months.onpointerover=e=>{
   if(editing==='departure'&&!end&&e.pointerType==='mouse'&&e.target.dataset.date&&!e.target.disabled){
     hover=e.target.dataset.date
     highlight()
   }
 }
 months.onpointerleave=()=>{hover=null;highlight()}
 el.onkeydown=e=>{
   if(!e.target.dataset.date)return
   const diff={ArrowUp:-7,ArrowDown:7,ArrowRight:1,ArrowLeft:-1}[e.key]
   if(!diff)return
   e.preventDefault()
   const date=datePlus(e.target.dataset.date,diff)
   if(date<earliest()||date>latest())return
   if(!$('[data-date="'+date+'"]',el)){month=monthOf(date);paint()}
   $('[data-date="'+date+'"]',el).focus({preventScroll:true})
 }
 mobile.addEventListener('change',paint)
 el.onclose=()=>{mobile.removeEventListener('change',paint);el.remove()}
 paint()
 el.showModal()
}
