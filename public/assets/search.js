import {$,$$,icon,state,services,datePlus,dateText,count,prettyTime,nights,total,image,details,api,money,esc,ordered,offer,dialog,close,formAction,submit,field,isStaff,empty} from './core.js'

import {calendar} from './calendar.js'
export function filters(kind){
 if(!state.filters[kind]) {
  state.filters[kind]={kind,arrival:kind==='rooms'?state.today:datePlus(state.today,1),departure:datePlus(state.today,2),quantity:1,
    guests:kind==='events'?40:2,slot:({dining:'18:30',events:'17:00',transfers:'09:00'})[kind]||'night'}
 }
 return state.filters[kind]
}
const maxGuests={rooms:6,dining:8,events:150,transfers:3}
const guestText = d=> count(d.guests,'Guest')+(d.kind==='rooms'?' · '+count(d.quantity,'Room'):'')
function control(title,symbol,display,input){
 return `<label class="control">${icon(symbol,23)}<span><small>${title}</small><b>${display}</b></span>${icon('chevron-down',16)}${input}</label>`
}
export function finder(kind){
 const d=filters(kind), room=kind==='rooms'
 const dateControl=(title,key)=>`<button class="control date-choice" type="button" aria-haspopup="dialog" data-date-field="${key}">${icon('calendar-days',23)}<span><small>${title}</small><b>${dateText(d[key])}</b></span>${icon('chevron-down',16)}</button>`
 const stepper=(title,key)=>`<div class="step"><b>${title}</b><button type="button" data-step="-1" data-key="${key}" aria-label="Fewer ${title}">${icon('minus',15)}</button><output data-value="${key}">${d[key]}</output><button type="button" data-step="1" data-key="${key}" aria-label="More ${title}">${icon('plus',15)}</button></div>`
 return `<form class="finder">
 ${dateControl(room?'Check-in':'Date','arrival',state.today)}
 ${room?dateControl('Check-out','departure',datePlus(d.arrival,1)):control('Time','clock',prettyTime(d.slot),`<select aria-label="Time" name="slot">${state.times[kind].map(t=>`<option value="${t}" ${d.slot===t?'selected':''}>${prettyTime(t)}</option>`).join('')}</select>`)}
 <div class="party"><button type="button" class="control guests" aria-expanded="false">${icon('users-round',24)}<span><small>${room?'Guests & Rooms':'Guests'}</small><b>${guestText(d)}</b></span>${icon('chevron-down',16)}</button>
 <div class="popover" hidden>${stepper('Guests','guests')}${room?stepper('Rooms','quantity'):''}<button class="link done" type="button">Done ${icon('check',16)}</button></div></div>
 <button type="submit" class="primary find">${icon('search',20)} Check availability</button></form>`
}
export function wireFinder(kind,run) {
 const f=$('.finder'), d=filters(kind)
 const pop=$('.popover',f), guests=$('.guests',f)
 function toggle(open){
   pop.hidden=!open
   guests.setAttribute('aria-expanded',String(open))
   if(open)pop.scrollIntoView({block:'nearest',behavior:'smooth'})
 }
 function update(){
   for(const el of $$('[data-value]',f)) el.value=d[el.dataset.value]
   for(const el of $$('[data-step]',f)){
    const key=el.dataset.key
    el.disabled=Number(el.dataset.step)<0 ? d[key]<=(key==='guests'?d.quantity:1) : d[key]>=(key==='guests'?maxGuests[kind]*d.quantity:4)
   }
   $('b',guests).textContent=guestText(d)
   for(const el of $$('input,select',f)){
     el.value=d[el.name]
     $('b',el.parentNode).textContent=el.type==='date'?dateText(el.value):prettyTime(el.value)
   }
   for(const el of $$('[data-date-field]',f)) $('b',el).textContent=dateText(d[el.dataset.dateField])
 }
 function dirty(){
   if(state.route==='home') return
   const results=$('#results')
   if(results)results.innerHTML=empty('Your search has changed','<p>Check availability to see updated options.</p>')
 }
 for(const btn of $$('[data-date-field]',f)) btn.onclick=()=>{
   toggle(false)
   calendar({arrival:d.arrival,departure:kind==='rooms'?d.departure:null,focus:btn.dataset.dateField,onApply:dates=>{
     Object.assign(d,dates)
     update()
     if(state.route!=='home')run()
   }})
 }
 f.addEventListener('change',e=>{
   const el=e.target
   if(el.value && el.validity.valid){
     d[el.name]=el.value
     if(kind==='rooms' && (nights(d)<=0||nights(d)>30)) d.departure=datePlus(d.arrival,1)
     dirty()
   }
   update()
 })
 guests.onclick=()=>toggle(pop.hidden)
 $('.done',f).onclick=()=>{toggle(false);guests.focus()}
 f.onkeydown=e=>{if(e.key==='Escape') toggle(false)}
 f.onfocusout=e=>{if(e.relatedTarget&&!$('.party',f).contains(e.relatedTarget))toggle(false)}
 for(const btn of $$('[data-step]',f))btn.onclick=()=>{
   d[btn.dataset.key]+=Number(btn.dataset.step)
   d.guests=Math.max(d.quantity,Math.min(d.guests,maxGuests[kind]*d.quantity))
   update();dirty()
 }
 f.onsubmit=e=>{e.preventDefault();toggle(false);run()}
 update()
}
const amenities = o=>`<div class="amenities"><span>${icon('users-round',17)} ${o.capacity} guests</span><span>${icon(o.kind==='rooms'?'maximize-2':services[o.kind][1],16)} ${details[o.code][0]}</span><span>${icon(o.kind==='rooms'?'bed-double':'clock',17)} ${details[o.code][1]}</span></div>`
export function card(o,remaining){
 const rate=o.rate?`<strong>${money(o.rate)}</strong> / ${services[o.kind][3]}`:'<strong>No booking fee</strong>'
 return `<article class="card">
 <button class="photo" data-details="${o.code}" aria-label="View ${esc(o.name)}"><img src="${image(o.code)}" alt="${esc(o.name)}" loading="lazy"></button>
 <button class="round save" data-save="${o.code}" aria-label="Save ${esc(o.name)}" aria-pressed="${saved().includes(o.code)}">${icon('heart',18)}</button>
 <div class="description"><h3><button data-details="${o.code}">${esc(o.name)}</button></h3>${amenities(o)}
 <div class="card-end"><span>${rate}</span><button class="link" data-details="${o.code}">View details ${icon('arrow-up-right',17)}</button></div>
 ${remaining?`<small class="stock">${remaining} available${o.kind==='rooms'?' · '+money(total(o,filters(o.kind)))+' total for your stay':''}</small>`:''}</div></article>`
}
export function saved(){
 try{return JSON.parse(localStorage.getItem('aurea.saved')||'[]')}catch{return []}
}
export async function results(kind) {
 const el=$('#results'),d={...filters(kind)}
 const view=document.createElement('div')
 el.replaceChildren(view)
 view.innerHTML='<div class="loading" role="status">Checking availability…</div>'
 try{
  const {available}=await api('availability',d)
  const list=ordered(kind).filter(o=>available[o.code])
  view.innerHTML=list.length?`<div class="result-summary"><b>${count(list.length,'option')} available</b><span>${kind==='rooms'?count(nights(d),'night')+' · ':''}${guestText(d)}</span>
  <select aria-label="Sort options"><option value="default">Recommended</option><option value="low">Lowest price first</option><option value="high">Highest price first</option><option value="max">Most guests first</option></select></div>
  <div class="cards ${list.length===2?'two':''}">${list.map(o=>card(o,available[o.code])).join('')}</div>`:empty('No matches for this search','<p>Try another date, time or party size.</p>')
  if(list.length)$('select',view).onchange=e=>{
   const key=e.target.value
   const options=[...list]
   if(key!=='default')options.sort((a,b)=>key==='low'?a.rate-b.rate:key==='high'?b.rate-a.rate:b.capacity-a.capacity)
   $('.cards',view).innerHTML=options.map(o=>card(o,available[o.code])).join('')
  }
 }catch(e){view.innerHTML=empty('Unable to check availability',`<p>${esc(e.message)}</p>`,'info')}
}
export async function openOffer(code,auth){
 const o=offer(code),d={...filters(o.kind)},rooms=o.kind==='rooms'
 const capacity=()=>d.guests<=o.capacity*d.quantity
 const change=`<a href="#${o.kind}" class="link" data-search="${o.kind}">Change ${rooms?'dates or guests':'date or time'} ${icon('arrow-right',16)}</a>`
 const line=rooms?`${count(d.quantity,'room')} · ${count(nights(d),'night')}`:prettyTime(d.slot)
 dialog(`<img class="dialog-image" src="${image(code)}" alt=""><div class="pad">
 <span class="eyebrow">${services[o.kind][0]}</span><h2 id="dialogTitle">${esc(o.name)}</h2>
 ${amenities(o)}<p>${details[code][2]}</p>
 ${rooms?`<div class="amenities"><span>${icon('coffee')} Breakfast</span><span>${icon('wifi')} Wi-Fi</span><span>${icon('waves-ladder')} Pool access</span></div>`:''}
 <div class="summary"><b>${dateText(d.arrival)} ${rooms?' – '+dateText(d.departure):''}</b>
 <p>${line} · ${count(d.guests,'guest')}</p>${change}</div>
 <div id="booking-info" role="status">Checking availability…</div></div>`,'detail')
 const panel=$('#booking-info')
 try {
  const {available}=await api('availability',d)
  if(!available[code]) {panel.innerHTML=`<p>${capacity()?'Unavailable for this selection.':'Please choose more rooms or a smaller party.'}</p>`;return}
  const price=total(o,d)
  const transfer=o.kind==='transfers'
  panel.innerHTML=`<form><div class="line"><b>Booking total</b><strong>${money(price)}</strong></div>
  <p class="fine">${price?'Includes taxes. Pay at the resort.':'No reservation fee. Pay for food and drinks at the restaurant.'}${rooms?' Check-in from 2 pm, check-out by 11 am.':''}</p>
  ${isStaff()?field('Guest name','guest','text','','maxlength="100"')+field('Guest email','email','email','','maxlength="190"'):''}
  ${state.user?`<label class="field">${transfer?'Pickup point, direction and flight number':'Special requests (optional)'}<textarea name="notes" maxlength="500" rows="2" ${transfer?'required':''}></textarea></label>`:''}
  ${submit(state.user?'Confirm reservation':'Sign in to reserve')}</form>`
  formAction($('form',panel),async values=>{
    if(!state.user) return auth(false,()=>openOffer(code,auth))
    const {booking}=await api('reserve',{...d,...values,offer:code,amount:price})
    state.bookings.unshift({...booking,kind:o.kind,name:o.name})
    dialog(`<div class="pad success">${icon('circle-check-big',46)}<h2 id="dialogTitle">Reservation confirmed</h2><p>${esc(o.name)} · ${esc(booking.guest)}</p><div class="summary"><span>Booking reference</span><h3>${booking.ref}</h3>${dateText(d.arrival)} · ${line}</div><a class="primary wide" href="#${isStaff()?'desk':'bookings'}" data-close>View bookings ${icon('arrow-right')}</a></div>`)
    if($('#results'))results(o.kind)
  })
 }catch(e){panel.innerHTML=`<p class="error">${esc(e.message)}</p>`}
}
