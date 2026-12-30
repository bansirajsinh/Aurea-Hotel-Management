import {$,$$,esc,api,state,money,dialog,close,formAction,field,submit,toast,icon,top,empty,statusBadge,bookingDates,showReceipt,services,dateText} from './core.js'
let tab='Reservations',find='',filter='All'
import {datePlus,reschedule} from './core.js'
const tabs=['Reservations','Room calendar','Housekeeping','Rates & inventory','Inbox','Reports']
let week
export async function desk(){
 const data=await api('desk')
 if(!['desk','bookings'].includes(state.route))return
 const {bookings,units,offers,messages}=data
 state.offers=offers
 const today=state.today, rooms=units.filter(u=>u.kind==='rooms')
 const occupied=bookings.filter(b=>b.status==='Checked in').flatMap(b=>b.units.split(', '))
 const arrivals=bookings.filter(b=>b.status==='Confirmed' && b.arrival===today&&b.kind==='rooms')
 const departures=bookings.filter(b=>b.status==='Checked in'&&b.departure<=today)
 const paidDay=b=>new Date(b.paid_at*1000+19800000).toISOString().slice(0,10)
 const payments=bookings.filter(b=>b.paid_at)
 const sum=list=>list.reduce((a,b)=>a+Number(b.amount),0)
 const metrics=[['Rooms occupied',occupied.length+' / '+rooms.length,'bed-double'],['Arrivals today',arrivals.length,'calendar-check'],['Due out',departures.length,'clock'],['Collected today',money(sum(payments.filter(b=>paidDay(b)===today))),'wallet']]
 $('main').innerHTML=`<section class="wrap page desk"><div class="section-head">${top('Auréa · '+dateText(today),'Front desk')}<div class="actions"><button class="round outline" aria-label="Refresh" data-refresh>${icon('rotate-cw')}</button><button class="primary" data-new>${icon('plus')} New booking</button></div></div>
 <div class="metrics">${metrics.map(([label,n,i])=>`<div><span>${icon(i)}${label}</span><strong>${n}</strong></div>`).join('')}</div>
 <div class="tabs">${tabs.map(t=>`<button data-tab="${t}" class="${t===tab?'selected':''}">${t}${t==='Inbox'?' ('+messages.filter(m=>!m.resolved).length+')':''}</button>`).join('')}</div>
 <div id="work"></div></section>`
 const work=$('#work')
 $('[data-refresh]').onclick=refresh
 $('[data-new]').onclick=()=>dialog(`<div class="pad"><h2 id="dialogTitle">New booking</h2><p>Select a service and enter the guest’s details at confirmation.</p><div class="account-links">${Object.entries(services).map(([k,v])=>`<a href="#${k}" data-close>${v[0]}${icon(v[1])}</a>`).join('')}</div></div>`)
 $$('[data-tab]').forEach(btn=>btn.onclick=()=>{
   tab=btn.dataset.tab
   $$('.tabs button').forEach(b=>b.classList.toggle('selected',b===btn))
   paint()
 })
 async function refresh(){
   try{await desk()}catch(e){toast(e.message)}
 }
 function confirm(title,description,op,values,fields=''){
   dialog(`<div class="pad"><h2 id="dialogTitle">${title}</h2><p>${description}</p><form>${fields}${submit('Confirm','check')}</form></div>`)
   formAction($('#modal form'),async form=>{
     await api(op,{...values,...form})
     close()
     toast('Changes saved')
     await refresh()
   })
 }
 function manage(b){
   const room=b.kind==='rooms'
   const active=b.status==='Confirmed',stay=b.status==='Checked in'
   const button=(action,label,style='outline')=>`<button class="${style}" data-change="${action}">${label}</button>`
   dialog(`<div class="pad"><span class="eyebrow">${b.ref}</span><h2 id="dialogTitle">${esc(b.guest)}</h2><p>${esc(b.email)}</p>
   ${statusBadge(b)}<div class="summary"><b>${esc(b.name)}</b><p>${bookingDates(b)} · ${b.guests} guest(s)</p>Assigned to ${esc(b.units)}${b.notes?`<p>${esc(b.notes)}</p>`:''}</div>
   <div class="line"><strong>${money(b.amount)}</strong>${b.paid_at?'Paid · '+esc(b.paid_by):b.amount?'Unpaid':'Free'}</div>
   <div class="actions">
   ${room&&active?button('checkin','Check in','primary'):''}
   ${(stay||!room&&active)?button('complete',room?'Check out':'Complete','primary'):''}
   ${(active||stay)&&b.amount&&!b.paid_at?button('pay','Record payment'):''}
   <button class="outline" data-slip>${icon('printer')} Print</button>
   ${active&&!b.paid_at?button('reschedule','Change dates')+button('cancel','Cancel booking','link danger'):''}
   </div></div>`)
   $('[data-slip]').onclick=()=>showReceipt(b)
   $$('[data-change]').forEach(btn=>btn.onclick=()=>{
     const action=btn.dataset.change
     if(action==='reschedule')return reschedule(b,refresh)
     const payment=action==='pay'
     confirm(btn.textContent+'?',esc(b.guest)+' · '+esc(b.ref)+' · '+money(b.amount)+(payment?'. Only record funds already received. This does not charge a card.':''),
     'change',{ref:b.ref,action},payment?'<label class="field">Payment method<select name="method"><option>Cash</option><option>UPI</option><option>Card</option></select></label>':'')
   })
 }
 function reservations(){
   const list=bookings.filter(b=>(filter==='All'||filter===b.status||filter==='Arrivals'&&arrivals.includes(b)||filter==='Due out'&&departures.includes(b))&&
     [b.guest,b.email,b.ref,b.name,b.units].join(' ').toLowerCase().includes(find.toLowerCase()))
   $('#records').innerHTML=list.length?`<div class="table"><table><thead><tr><th>Guest</th><th>Reservation</th><th>Date</th><th>Status</th><th>Total</th><th></th></tr></thead><tbody>
   ${list.map((b,i)=>`<tr><td>${esc(b.guest)}<small>${b.ref}</small></td><td>${esc(b.name)}<small>${esc(b.units)}</small></td><td>${bookingDates(b)}</td><td>${statusBadge(b)}</td><td>${money(b.amount)}<small>${b.paid_at?'Paid':b.amount&&b.status!=='Cancelled'?'Due':'—'}</small></td><td><button data-manage="${i}" class="link">Manage ${icon('arrow-up-right',16)}</button></td></tr>`).join('')}
   </tbody></table></div>`:empty('No matching reservations','<p>New reservations will appear here.</p>')
   $$('[data-manage]').forEach(btn=>btn.onclick=()=>manage(list[btn.dataset.manage]))
 }
 function calendar(){
   week ||= today
   const dates=Array.from({length:7},(_,i)=>datePlus(week,i))
   const stays=bookings.filter(b=>b.kind==='rooms' && ['Confirmed','Checked in'].includes(b.status))
   const cell=(room,date)=>{
     const stay=stays.findIndex(b=>b.units.split(', ').includes(room.label)&&b.arrival<=date&&date<b.departure)
     if(stay<0)return `<td class="${date===today?'current-day':''}">${room.upkeep==='Maintenance'?'<span class="offline">Service</span>':'<span class="free" title="No reservation">·</span>'}</td>`
     const b=stays[stay]
     return `<td><button class="block ${b.status==='Checked in'?'in-house':''}" data-stay="${stay}">${esc(b.guest)}<small>${b.ref}</small></button></td>`
   }
   work.innerHTML=`<div class="toolbar week"><button data-week="-7" class="round outline" aria-label="Previous week">${icon('chevron-left')}</button><b>${dateText(week,false)} – ${dateText(dates[6])}</b><button class="round outline" aria-label="Next week" data-week="7">${icon('chevron-right')}</button><button class="link" data-week="0">Today</button></div>
   <div class="table"><table class="calendar"><thead><tr><th>Room</th>${dates.map(date=>`<th class="${date===today?'current-day':''}"><small>${new Date(date+'T12:00:00').toLocaleDateString('en-GB',{weekday:'short'})}</small>${dateText(date,false)}</th>`).join('')}</tr></thead>
   <tbody>${rooms.map(u=>`<tr><th>${esc(u.label)}<small>${esc(u.name)}</small></th>${dates.map(d=>cell(u,d)).join('')}</tr>`).join('')}</tbody></table></div>
   <p class="legend"><span class="block">Confirmed</span><span class="block in-house">Checked in</span> Active reservations only</p>`
   $$('[data-week]').forEach(btn=>btn.onclick=()=>{
     const diff=Number(btn.dataset.week)
     week=diff?datePlus(week,diff):today
     calendar()
   })
   $$('[data-stay]').forEach(btn=>btn.onclick=()=>manage(stays[btn.dataset.stay]))
 }
 function paint(){
   if(tab==='Reservations'){
     work.innerHTML=`<div class="toolbar"><input aria-label="Search reservations" placeholder="Guest, room or reference" value="${esc(find)}"><select aria-label="Filter reservations">${['All','Arrivals','Due out','Confirmed','Checked in','Completed','Cancelled'].map(s=>`<option ${s===filter?'selected':''}>${s}</option>`).join('')}</select></div><div id="records"></div>`
     $('.toolbar input').oninput=e=>{find=e.target.value;reservations()}
     $('.toolbar select').onchange=e=>{filter=e.target.value;reservations()}
     reservations()
   }else if(tab==='Room calendar'){
     calendar()
   }else if(tab==='Housekeeping'){
     work.innerHTML=`<div class="tiles">${rooms.map((u,i)=>`<article><h3>Room ${esc(u.label)}</h3><p>${esc(u.name)}</p>${occupied.includes(u.label)?'<span class="badge">Occupied</span>':`<select aria-label="Room ${esc(u.label)} status" data-unit="${i}">${['Ready','Cleaning','Maintenance'].map(v=>`<option ${u.upkeep===v?'selected':''}>${v}</option>`).join('')}</select>`}</article>`).join('')}</div>`
     $$('[data-unit]').forEach(el=>el.onchange=async()=>{
       const u=rooms[el.dataset.unit]
       try{await api('upkeep',{label:u.label,upkeep:el.value});u.upkeep=el.value;toast('Room status saved')}catch(e){el.value=u.upkeep;toast(e.message)}
     })
   }else if(tab==='Rates & inventory'){
     work.innerHTML=`<div class="tiles">${offers.map((o,i)=>`<article><small>${services[o.kind][0]} · ${o.active?'Active':'Paused'}</small><h3>${esc(o.name)}</h3><p>${units.filter(u=>u.offer===o.code).length} units · ${o.capacity} guests each</p><div class="line">${money(o.rate)} / ${services[o.kind][3]}<button data-edit="${i}" class="link">Edit ${icon('square-pen',17)}</button></div></article>`).join('')}</div>`
     $$('[data-edit]').forEach(btn=>btn.onclick=()=>{
       const o=offers[btn.dataset.edit]
       confirm('Edit listing',esc(o.name)+'. Existing reservations retain their original price.','offer',{offer:o.code},
         field('Rate in INR','rate','number',o.rate,`min="${o.kind==='dining'?0:1}" max="10000000"`)+`<label class="field">Availability<select name="active"><option value="1">Active</option><option value="0" ${o.active?'':'selected'}>Paused</option></select></label>`)
     })
   }else if(tab==='Inbox'){
     work.innerHTML=messages.map((m,i)=>`<article class="message"><div class="line"><b>${esc(m.name)} · ${esc(m.email)}</b><small>${new Date(m.created_at*1000).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</small></div><p>${esc(m.message)}</p><button data-resolve="${i}" class="link">${m.resolved?'Reopen':'Mark resolved'} ${icon('check')}</button></article>`).join('')||empty('No enquiries yet','','mail')
     $$('[data-resolve]').forEach(btn=>btn.onclick=async()=>{
       const m=messages[btn.dataset.resolve]
       try{await api('resolve',{id:m.id,resolved:m.resolved?0:1});await refresh()}catch(e){toast(e.message)}
     })
   }else{
     work.innerHTML=`<div class="toolbar"><h3>Collections</h3><input aria-label="Report month" type="month" value="${today.slice(0,7)}"></div><div id="report"></div>`
     const month=$('[type=month]')
     function report(){
       const list=payments.filter(b=>paidDay(b).startsWith(month.value))
       $('#report').innerHTML=`<article class="message"><h2>${money(sum(list))}</h2><p>${list.length} payments recorded · IST</p>${Object.entries(services).map(([k,v])=>`<div class="line"><span>${v[0]}</span><strong>${money(sum(list.filter(b=>b.kind===k)))}</strong></div>`).join('')}<button class="outline" data-export>Download CSV</button></article>`
       $('[data-export]').onclick=()=>{
         const csv=['Reference,Date,Service,Method,Amount (INR)',...list.map(b=>[b.ref,paidDay(b),b.kind,b.paid_by,b.amount].join(','))].join('\r\n')
         const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'}))
         const link=document.createElement('a')
         link.href=url;link.download='aurea-'+month.value+'.csv';link.click()
         setTimeout(()=>URL.revokeObjectURL(url),1000)
       }
     }
     month.onchange=report
     report()
   }
 }
 paint()
}
