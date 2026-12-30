export const $ = (selector, root = document) => root.querySelector(selector)
export const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector))
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const icon = (id,size=19) => `<svg class="ico" width="${size}" height="${size}" aria-hidden="true"><use href="/assets/icons.svg#${id}"/></svg>`
export const state = {user:null, offers:[], times:{}, filters:{}, bookings:[], route:'home'}
export const isStaff = () => state.user?.role === 'staff'
export const money = n => '₹'+Number(n).toLocaleString('en-IN')
export const datePlus = (day,n) => new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10)
export const dateText = (s,year=true) => new Date(s+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:year?'numeric':undefined})
export const prettyTime = s => new Date('2020-01-01T'+s).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})
export const count = (n,word) => `${n} ${word}${Number(n)===1?'':'s'}`
export const nights = d => (Date.parse(d.departure)-Date.parse(d.arrival))/86400000
export const total = (o,d) => o.rate*(o.kind==='rooms'?nights(d)*d.quantity:1)
export const image = code => '/assets/images/'+({dabolim:'car',mopa:'car',terrace:'coast'}[code]||code)+'.webp'
export const services = {
 rooms:['Rooms & Suites','bed-double','Choose a room for your dates. Rates include breakfast and taxes.','night'],
 dining:['Dining','utensils','Choose a table for a 90-minute sitting. Food and drinks are billed separately.','table'],
 events:['Events','party-popper','Reserve a six-hour venue hire. Contact the team for menus and décor.','event'],
 transfers:['Transfers','car-front','Book a private one-way transfer between the resort and either Goa airport.','trip']
}
export const details = {
 garden:['38 m²','King bed','Open the doors to a shaded garden terrace. Handwoven cane, warm teak and crisp cotton frame a quiet retreat.'],
 ocean:['62 m²','King bed','Wake to the Arabian Sea. Watch the coast from a private balcony, with a four-poster bed and room for an extra guest.'],
 villa:['110 m²','Private pool','A secluded courtyard, your own plunge pool and a generous living room tucked beneath the palms.'],
 family:['85 m²','Two doubles','A spacious hideaway for the whole family, with two double beds, a lounge and extra beds on request.'],
 tide:['Seafront','90 min','Take a terrace table overlooking the water for Goan seafood and local produce.'],
 grove:['Poolside','90 min','Gather under the palms for breakfast, light lunches and relaxed evening meals.'],
 pavilion:['Covered venue','6 hours','Host a wedding or banquet in an open-sided pavilion with a covered dance floor.'],
 terrace:['Open air','6 hours','A smaller gathering on a private terrace facing the Arabian Sea.'],
 dabolim:['GOI','Sedan','A private car to or from Dabolim Airport. Includes two large bags and a meet-and-greet.'],
 mopa:['GOX','Sedan','A private car to or from Manohar International Airport. Includes two large bags and a meet-and-greet.']
}
export const offer = code => state.offers.find(o=>o.code===code)
export const ordered = kind => Object.keys(details).map(offer).filter(o=>o?.kind===kind && Number(o.active))
export const bookingDates = b => b.kind==='rooms' ? dateText(b.arrival,false)+' – '+dateText(b.departure) : dateText(b.arrival)+' · '+prettyTime(b.slot)
export const statusBadge = b => `<span class="badge ${b.status==='Cancelled'?'cancelled':b.status==='Completed'?'closed':''}">${esc(b.status)}</span>`

export async function api(op,data={}) {
 const res=await fetch('/api/index.php',{method:'POST',headers:{'Content-Type':'application/json','X-Aurea':'1'},body:JSON.stringify({...data,op})})
 const result=await res.json().catch(()=>({error:'Service unavailable. Try again in a moment.'}))
 if(!res.ok || result.error) {
   if (res.status===401 && op!=='login') state.user=null
   throw new Error(result.error||'Please try again.')
 }
 return result
}
let toastTimer
export function toast(text) {
 const el=$('#toast')
 el.textContent=text
 el.classList.add('shown')
 clearTimeout(toastTimer)
 toastTimer=setTimeout(()=>el.classList.remove('shown'),3500)
}
export const close = () => $('#modal').close()
export function reschedule(b,refresh){
 const room=b.kind==='rooms'
 dialog(`<div class="pad"><span class="eyebrow">${b.ref}</span><h2 id="dialogTitle">Change dates</h2>
 <p>${esc(b.name)} · ${bookingDates(b)}</p>
 <p>Keep the same ${room?'room assignment and length of stay':'service and party size'} for ${money(b.amount)}. If the new dates are unavailable, your original booking stays in place.</p>
 <form><input name="arrival" type="hidden" value="${b.arrival}"><button data-rebook class="outline wide" type="button">${icon('calendar-days')} ${dateText(b.arrival)}</button>
 ${room?'<div class="summary" aria-live="polite"></div>':`<label class="field">New time<select name="slot">${state.times[b.kind].map(t=>`<option value="${t}" ${t===b.slot?'selected':''}>${prettyTime(t)}</option>`).join('')}</select></label>`}
 ${submit('Save new dates')}</form></div>`)
 const f=$('#modal form')
 $('[data-rebook]',f).onclick=async()=>{
   const {calendar}=await import('./calendar.js')
   calendar({arrival:f.arrival.value,stayLength:room?nights(b):0,onApply:dates=>{
     f.arrival.value=dates.arrival
     $('[data-rebook]',f).innerHTML=icon('calendar-days')+' '+dateText(dates.arrival)
     f.arrival.dispatchEvent(new Event('change'))
   }})
 }
 if(room){
   const update=()=>{$('.summary',f).textContent=f.arrival.value?'Check-out on '+dateText(datePlus(f.arrival.value,nights(b))):'Select a date'}
   f.arrival.onchange=update
   update()
 }
 formAction(f,async fields=>{
   await api('change',{...fields,action:'reschedule',ref:b.ref})
   close()
   toast('Reservation updated')
   await refresh()
 })
}
export function dialog(html,cls='') {
 const el=$('#modal')
 el.className=cls
 el.innerHTML=`<button class="round dismiss" aria-label="Close" data-close>${icon('x')}</button>${html}`
 if (!el.open) el.showModal()
 el.scrollTop=0
 $('[autofocus]',el)?.focus()
}
export const field = (title,name,type='text',value='',extra='') => `<label class="field">${title}<input type="${type}" name="${name}" value="${esc(value)}" required ${extra}></label>`
export const submit = (text,symbol='arrow-right') => `<p class="error" role="alert"></p><button class="primary wide" type="submit">${text} ${icon(symbol)}</button>`
export function formAction(form,callback) {
 form.onsubmit=async e=>{
   e.preventDefault()
   const button=$('[type="submit"]',form)
   const error=$('.error',form)
   if(button.disabled) return
   button.disabled=true
   error.textContent=''
   try { await callback(Object.fromEntries(new FormData(form))) }
   catch(err) {error.textContent=err.message}
   finally {button.disabled=false}
 }
}
export const empty = (title,body='',symbol='calendar-days')=>`<div class="empty">${icon(symbol,32)}<h3>${title}</h3>${body}</div>`
export const top = (small,title,copy='')=>`<div class="intro"><span class="eyebrow">${small}</span><h1>${title}</h1>${copy?`<p>${copy}</p>`:''}</div>`
export function showReceipt(b) {
 const title=b.name || offer(b.offer)?.name
 dialog(`<div class="pad receipt"><span class="eyebrow">Auréa · South Goa</span><h2 id="dialogTitle">${b.paid_at?'Payment receipt':'Reservation'}</h2>
 <p>${esc(b.ref)} · ${esc(b.status)}</p>
 <h3>${esc(title)}</h3><p>${esc(b.guest)}<br>${esc(b.email)}</p>
 <div class="line"><span>Dates</span><b>${bookingDates(b)}</b></div>
 <div class="line"><span>Guests</span><b>${b.guests}</b></div>
 <div class="line"><span>Assigned</span><b>${esc(b.units)}</b></div>
 <div class="line"><span>${b.paid_at?'Paid via '+esc(b.paid_by):'Booking total'}</span><b>${money(b.amount)}</b></div>
 ${b.paid_at?`<p>Payment recorded ${new Date(b.paid_at*1000).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</p>`:''}
 <button class="primary wide" data-print>${icon('printer')} Print or save PDF</button></div>`)
 $('[data-print]').onclick=()=>window.print()
}
